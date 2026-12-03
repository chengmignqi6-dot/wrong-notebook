"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, Keyboard, Loader2, PenTool, RotateCcw, Send, XCircle } from "lucide-react";
import { HandwritingCanvas } from "@/components/handwriting-canvas";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { QuestionFigure } from "@/components/question-figure";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { apiClient } from "@/lib/api-client";
import { getApiErrorMessage } from "@/lib/error-message";
import { toast } from "@/lib/feedback";
import type { ExamQuestionDetail } from "@/types/api";

interface GradeFeedback {
    correct: boolean;
    reason: string;
}

interface ExamOnlineSolverProps {
    paperId: string;
    questions: ExamQuestionDetail[];
    onGraded: () => void;
}

/**
 * 学习机级专注一题一屏在线作答台：
 * 顶部进度条 + 题号快速跳转 + 计时；横屏左题右画板，支持拟真纸纹手写与键盘双模式 + AI 实时判题。
 */
export function ExamOnlineSolver({ paperId, questions, onGraded }: ExamOnlineSolverProps) {
    const { t, language } = useLanguage();
    const readyQuestions = questions.filter((q) => q.status === "ready");
    const [currentIndex, setCurrentIndex] = useState(0);
    const [inputMode, setInputMode] = useState<"handwriting" | "text">("handwriting");
    const [textAnswers, setTextAnswers] = useState<Record<string, string>>({});
    const [handwritingMap, setHandwritingMap] = useState<Record<string, string | null>>({});
    const [canvasResetNonce, setCanvasResetNonce] = useState<Record<string, number>>({});
    const [feedbackMap, setFeedbackMap] = useState<Record<string, GradeFeedback>>({});
    const [gradingId, setGradingId] = useState<string | null>(null);
    const [elapsedSeconds, setElapsedSeconds] = useState(0);

    useEffect(() => {
        const timer = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
        return () => clearInterval(timer);
    }, []);

    if (readyQuestions.length === 0) return null;
    const safeIndex = Math.min(currentIndex, readyQuestions.length - 1);
    const question = readyQuestions[safeIndex];
    const feedback = feedbackMap[question.id] ?? null;
    const textAnswer = textAnswers[question.id] ?? "";
    const handwritingDataUrl = handwritingMap[question.id] ?? null;
    const grading = gradingId === question.id;

    const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
    const secs = String(elapsedSeconds % 60).padStart(2, "0");

    const handleSubmit = async () => {
        const hasText = textAnswer.trim().length > 0;
        const hasHandwriting = Boolean(handwritingDataUrl);
        if ((inputMode === "text" && !hasText) || (inputMode === "handwriting" && !hasHandwriting && !hasText)) {
            toast.warning(t.exam.onlineMode.emptyAnswer);
            return;
        }
        setGradingId(question.id);
        try {
            const result = await apiClient.post<GradeFeedback>(
                `/api/exams/${paperId}/questions/${question.id}/grade`,
                {
                    userAnswer: textAnswer.trim(),
                    ...(inputMode === "handwriting" && handwritingDataUrl ? { userAnswerImageBase64: handwritingDataUrl } : {}),
                    language,
                },
            );
            setFeedbackMap((prev) => ({ ...prev, [question.id]: result }));
            onGraded();
        } catch (error) {
            toast.error(getApiErrorMessage(error) || t.common.error);
        } finally {
            setGradingId(null);
        }
    };

    const hasFigure = Boolean(question.figureSvg || question.figureImage);
    const hasNextQuestion = safeIndex < readyQuestions.length - 1;
    const isZh = language !== "en";

    const handleRetryCurrent = () => {
        setFeedbackMap((prev) => {
            const next = { ...prev };
            delete next[question.id];
            return next;
        });
        setHandwritingMap((prev) => ({ ...prev, [question.id]: null }));
        setTextAnswers((prev) => ({ ...prev, [question.id]: "" }));
        setCanvasResetNonce((prev) => ({ ...prev, [question.id]: (prev[question.id] ?? 0) + 1 }));
    };

    return (
        <div className="space-y-4">
            {/* 顶部专注进度条 + 题号状态胶囊 + 计时器 */}
            <Card className="shadow-xs">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold">
                            {t.workbench.focusProgress
                                .replace("{current}", String(safeIndex + 1))
                                .replace("{total}", String(readyQuestions.length))}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                            {readyQuestions.map((q, idx) => {
                                const fb = feedbackMap[q.id];
                                const active = idx === safeIndex;
                                return (
                                    <button
                                        key={q.id}
                                        type="button"
                                        onClick={() => setCurrentIndex(idx)}
                                        className={`flex h-9 w-9 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums transition-all active:scale-95 md:h-10 md:w-10 ${
                                            active
                                                ? "bg-foreground text-background shadow-sm ring-2 ring-primary/40"
                                                : fb
                                                    ? fb.correct
                                                        ? "bg-[#2E9E76] text-white"
                                                        : "bg-[#EF6038] text-white"
                                                    : "border border-border/80 bg-background text-muted-foreground hover:border-primary"
                                        }`}
                                    >
                                        {idx + 1}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs font-medium text-muted-foreground">
                        <Clock className="h-3.5 w-3.5 text-primary" />
                        <span className="tabular-nums">{mins}:{secs}</span>
                    </div>
                </CardContent>
            </Card>

            {/* iPad / 平板横竖屏自 768px 起启用左题右画板分屏，手机端上下分布 */}
            <div className="grid gap-4 md:grid-cols-12">
                {/* 左侧：大字号护眼题目卡片 + 判题反馈 */}
                <Card className="border-border/80 shadow-apple md:col-span-5">
                    <CardContent className="space-y-4 p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                                    {safeIndex + 1}
                                </span>
                                {question.questionType && (
                                    <Badge variant="secondary" className="rounded-full">
                                        {(t.questionType.names as Record<string, string>)?.[question.questionType] || question.questionType}
                                    </Badge>
                                )}
                            </div>
                            {feedback && (
                                <Badge variant={feedback.correct ? "default" : "destructive"} className="gap-1 rounded-full px-3 py-1">
                                    {feedback.correct ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                                    {feedback.correct ? t.exam.onlineMode.correct : t.exam.onlineMode.wrong}
                                </Badge>
                            )}
                        </div>

                        <div className="prose prose-base max-w-none leading-relaxed dark:prose-invert">
                            <MarkdownRenderer content={question.questionText || ""} />
                        </div>

                        {hasFigure && (
                            <QuestionFigure
                                svg={question.figureSvg}
                                image={question.figureImage}
                                source={question.figureSource}
                                scale={question.figureScale}
                                align={question.figureAlign}
                            />
                        )}

                        {feedback && (
                            <div className={`space-y-2.5 rounded-2xl border p-4 text-sm ${
                                feedback.correct
                                    ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30"
                                    : "border-rose-200 bg-rose-50/70 dark:border-rose-900 dark:bg-rose-950/30"
                            }`}>
                                <p className="font-semibold">{feedback.reason}</p>
                                {question.answerText && (
                                    <div className="border-t pt-2">
                                        <p className="mb-1 text-xs font-medium text-muted-foreground">{t.detail.correctAnswer}</p>
                                        <MarkdownRenderer content={question.answerText} />
                                    </div>
                                )}
                                {question.analysis && (
                                    <div className="border-t pt-2">
                                        <p className="mb-1 text-xs font-medium text-muted-foreground">{t.detail.analysis}</p>
                                        <MarkdownRenderer content={question.analysis} />
                                    </div>
                                )}
                                {/* iPad 批改后单手闭环：大按钮直达下一题，答错可一键清空画板订正 */}
                                <div className="flex flex-wrap items-center gap-2 pt-2" data-testid="exam-feedback-actions">
                                    {hasNextQuestion ? (
                                        <Button
                                            type="button"
                                            onClick={() => setCurrentIndex((idx) => Math.min(readyQuestions.length - 1, idx + 1))}
                                            className="min-h-[48px] flex-1 rounded-full px-5 text-[15px] font-semibold"
                                            data-testid="exam-feedback-next"
                                        >
                                            <span>{t.workbench.focusNext}</span>
                                            <ChevronRight className="h-4 w-4" />
                                        </Button>
                                    ) : (
                                        <span className="inline-flex min-h-[40px] items-center rounded-full bg-card/85 px-3.5 text-xs font-semibold text-[#237A5B] dark:text-[#4CC496]">
                                            {isZh ? "已是最后一题" : "Last question reached"}
                                        </span>
                                    )}
                                    {!feedback.correct && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={handleRetryCurrent}
                                            className="min-h-[48px] rounded-full bg-card px-4 text-[14px] font-medium"
                                            data-testid="exam-feedback-retry"
                                        >
                                            <RotateCcw className="h-4 w-4" />
                                            <span>{isZh ? "清空再写" : "Clear & retry"}</span>
                                        </Button>
                                    )}
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* 右侧：拟真手写草稿纸 / 键盘输入 + 提交与翻题 */}
                <Card className="border-border/80 shadow-apple md:col-span-7">
                    <CardContent className="space-y-4 p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex rounded-full bg-muted p-1">
                                <button
                                    type="button"
                                    onClick={() => setInputMode("handwriting")}
                                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                                        inputMode === "handwriting" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground"
                                    }`}
                                >
                                    <PenTool className="h-3.5 w-3.5" />
                                    {t.exam.onlineMode.handwritingInput}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setInputMode("text")}
                                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                                        inputMode === "text" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground"
                                    }`}
                                >
                                    <Keyboard className="h-3.5 w-3.5" />
                                    {t.exam.onlineMode.textInput}
                                </button>
                            </div>

                            <Button
                                onClick={handleSubmit}
                                disabled={grading}
                                className="min-h-[42px] rounded-full px-5 font-semibold"
                            >
                                {grading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                {grading ? t.exam.onlineMode.grading : t.exam.onlineMode.submitAnswer}
                            </Button>
                        </div>

                        {inputMode === "handwriting" ? (
                            <HandwritingCanvas
                                key={`${question.id}-${canvasResetNonce[question.id] ?? 0}`}
                                height={380}
                                onChange={(url) => setHandwritingMap((prev) => ({ ...prev, [question.id]: url }))}
                                disabled={grading}
                            />
                        ) : (
                            <Textarea
                                value={textAnswer}
                                onChange={(e) => setTextAnswers((prev) => ({ ...prev, [question.id]: e.target.value }))}
                                placeholder={t.exam.onlineMode.textPlaceholder}
                                rows={10}
                                className="rounded-2xl text-base"
                                disabled={grading}
                            />
                        )}

                        <div className="flex items-center justify-between border-t pt-3">
                            <Button
                                type="button"
                                variant="outline"
                                className="min-h-[42px] rounded-full px-4"
                                onClick={() => setCurrentIndex((idx) => Math.max(0, idx - 1))}
                                disabled={safeIndex === 0}
                            >
                                <ChevronLeft className="h-4 w-4" />
                                {t.workbench.focusPrev}
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                className="min-h-[42px] rounded-full px-4"
                                onClick={() => setCurrentIndex((idx) => Math.min(readyQuestions.length - 1, idx + 1))}
                                disabled={safeIndex >= readyQuestions.length - 1}
                            >
                                {t.workbench.focusNext}
                                <ChevronRight className="h-4 w-4" />
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
