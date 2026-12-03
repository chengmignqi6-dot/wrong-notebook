"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle, Eye, Loader2, SkipForward, XCircle } from "lucide-react";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { QuestionFigure } from "@/components/question-figure";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { apiClient } from "@/lib/api-client";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants/pagination";
import { toast } from "@/lib/feedback";
import { frontendLogger } from "@/lib/frontend-logger";
import { REVIEW_INTERVALS } from "@/lib/review-schedule";
import type { DueReviewItem, PaginatedResponse, PracticeResult } from "@/types/api";

/** 每轮微回合题数：把长队列拆成每次 5 题的小挑战，降低低龄孩子的畏难感 */
const MINI_ROUND_SIZE = 5;

type RoundSlotOutcome = "correct" | "wrong" | "skipped";

/** 面向小学低年级孩子的快捷错因标签：在 iPad 上点一下即可保存，不再强迫打字 */
const QUICK_WRONG_REASONS = {
    zh: [
        "算错数了",
        "忘进位或退位",
        "看错题目条件",
        "一时没想到方法",
    ],
    en: [
        "Calculation slip",
        "Missed carry / borrow",
        "Misread question",
        "Not sure how to solve",
    ],
} as const;

/** 根据现有 REVIEW_INTERVALS 推算点「做对了」后的下次复习预告（不改动任何排期规则） */
function formatNextIntervalHint(reviewStage: number, language: "zh" | "en"): string {
    const nextStage = reviewStage + 1;
    if (nextStage >= REVIEW_INTERVALS.length) {
        return language === "zh" ? "完成全部轮次" : "Final round done";
    }
    const days = REVIEW_INTERVALS[nextStage];
    return language === "zh" ? `${days} 天后再见` : `Again in ${days}d`;
}

interface ReviewSessionProps {
    /** 结束顺序复习并回到列表 */
    onClose: () => void;
}

/**
 * 按顺序复习：逐题显示到期错题，用户对照答案后标记做对或做错。
 * 做对直接标记为已掌握；做错要求填写错因，随作答记录保存。
 */
export function ReviewSession({ onClose }: ReviewSessionProps) {
    const { t, language } = useLanguage();
    const [items, setItems] = useState<DueReviewItem[] | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [index, setIndex] = useState(0);
    const [revealed, setRevealed] = useState(false);
    const [wrongMode, setWrongMode] = useState(false);
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [completed, setCompleted] = useState(false);
    // 仅用于完成态与 5 题小关汇总本轮战果，做题过程本身不附加任何动效
    const [answeredCount, setAnsweredCount] = useState(0);
    const [correctCount, setCorrectCount] = useState(0);
    const [roundStartIndex, setRoundStartIndex] = useState(0);
    const [roundOutcomes, setRoundOutcomes] = useState<RoundSlotOutcome[]>([]);
    const [roundPause, setRoundPause] = useState<{ done: number; correct: number; remaining: number } | null>(null);

    // 顺序模式读取全部到期错题，跨分页保持最早到期的在前
    const load = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const all: DueReviewItem[] = [];
            for (let page = 1; ; page += 1) {
                const response = await apiClient.get<PaginatedResponse<DueReviewItem>>(
                    `/api/review/due?page=${page}&pageSize=${DEFAULT_PAGE_SIZE}`,
                );
                all.push(...response.items);
                if (response.items.length === 0 || page >= response.totalPages) break;
            }
            setItems(all);
            setIndex(0);
            setAnsweredCount(0);
            setCorrectCount(0);
            setRoundStartIndex(0);
            setRoundOutcomes([]);
            setRoundPause(null);
            setCompleted(all.length === 0);
        } catch (error) {
            frontendLogger.error('[ReviewSession]', 'Failed to load due reviews', { error });
            setLoadError(t.review.sessionLoadFailed);
        } finally {
            setLoading(false);
        }
    }, [t.review.sessionLoadFailed]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- 数据请求：进入顺序模式时加载全部到期错题
        void load();
    }, [load]);

    const resetQuestion = () => {
        setRevealed(false);
        setWrongMode(false);
        setReason("");
        setSaveError(null);
    };

    const goNext = (currentIndex: number, outcome: RoundSlotOutcome) => {
        resetQuestion();
        const nextOutcomes = [...roundOutcomes, outcome];
        if (!items || currentIndex + 1 >= items.length) {
            setRoundOutcomes(nextOutcomes);
            setCompleted(true);
            return;
        }
        const nextIndex = currentIndex + 1;
        const remaining = items.length - nextIndex;
        // 每完成 5 题且后面仍有待复习题时，停下来展示小关结算卡，让孩子自主选「再来 5 题」或「今天先休息」
        if (nextOutcomes.length >= MINI_ROUND_SIZE) {
            const roundCorrect = nextOutcomes.filter((o) => o === "correct").length;
            setRoundOutcomes(nextOutcomes);
            setIndex(nextIndex);
            setRoundPause({ done: nextOutcomes.length, correct: roundCorrect, remaining });
            return;
        }
        setRoundOutcomes(nextOutcomes);
        setIndex(nextIndex);
    };

    const startNextMiniRound = () => {
        setRoundStartIndex(index);
        setRoundOutcomes([]);
        setRoundPause(null);
    };

    const record = async (result: PracticeResult, mistakeAnalysis?: string) => {
        const item = items?.[index];
        if (!item) return;
        setSaving(true);
        setSaveError(null);
        try {
            await apiClient.post("/api/practice/record", {
                errorItemId: item.id,
                result,
                source: "review",
                ...(mistakeAnalysis ? { mistakeAnalysis } : {}),
            });
            setAnsweredCount((c) => c + 1);
            if (result === "correct") {
                setCorrectCount((c) => c + 1);
            }
            toast.success(result === "correct" ? t.review.sessionCorrectSaved : t.review.sessionWrongSaved);
            goNext(index, result === "correct" ? "correct" : "wrong");
        } catch (error) {
            frontendLogger.error('[ReviewSession]', 'Failed to save review result', { error });
            setSaveError(t.review.sessionSaveFailed);
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
            </div>
        );
    }

    if (loadError) {
        return (
            <Card className="border-destructive/30">
                <CardContent className="pt-6 space-y-3 text-center">
                    <p className="text-sm text-destructive">{loadError}</p>
                    <Button variant="outline" onClick={() => void load()}>{t.review.sessionRetry}</Button>
                </CardContent>
            </Card>
        );
    }

    if (!items || completed) {
        const isZh = language !== "en";
        const celebrationSubtitle = answeredCount > 0
            ? (isZh
                ? `本轮完成 ${answeredCount} 道，做对 ${correctCount} 道。今天的复习全部清空，记忆又稳了一格。`
                : `Completed ${answeredCount} item(s), ${correctCount} right. Today's review queue is clear.`)
            : t.review.sessionCompletedHint;

        return (
            <Card
                className="aha-settle border-emerald-500/35 bg-card shadow-apple"
                data-testid="aha-review-completed"
            >
                <CardContent className="space-y-4 py-8 text-center">
                    <div className="aha-badge-pop aha-glow-once mx-auto flex h-13 w-13 items-center justify-center rounded-2xl bg-[#2E9E76]/12 text-[#2E9E76]">
                        <CheckCircle className="h-7 w-7" />
                    </div>
                    <div className="space-y-1.5">
                        <p className="text-xs font-semibold tracking-wide text-[#237A5B] dark:text-[#4CC496]">
                            {isZh ? "今日复习清空" : "Daily Review Cleared"}
                        </p>
                        <h2 className="text-xl font-bold tracking-tight text-foreground">
                            {t.review.sessionCompleted}
                        </h2>
                        <p className="mx-auto max-w-md text-[14.5px] leading-relaxed text-muted-foreground">
                            {celebrationSubtitle}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                        <Button onClick={onClose}>{t.review.sessionBack}</Button>
                        <Button asChild variant="outline">
                            <Link href="/stats">
                                {isZh ? "查看学情小结" : "View Study Summary"}
                            </Link>
                        </Button>
                    </div>
                </CardContent>
            </Card>
        );
    }

    if (roundPause && items) {
        const isZh = language !== "en";
        const nextBatchCount = Math.min(MINI_ROUND_SIZE, roundPause.remaining);
        return (
            <Card className="border-border/80 bg-card shadow-apple" data-testid="review-round-checkpoint">
                <CardContent className="space-y-4 py-8 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2E9E76]/12 text-[#2E9E76]">
                        <CheckCircle className="h-6 w-6" />
                    </div>
                    <div className="space-y-1.5">
                        <p className="text-xs font-semibold tracking-wide text-[#237A5B] dark:text-[#4CC496]">
                            {isZh ? `刚完成一小关 · ${roundPause.done} 题` : `Mini-round done · ${roundPause.done} items`}
                        </p>
                        <h2 className="text-xl font-bold tracking-tight text-foreground">
                            {isZh
                                ? `本关做对 ${roundPause.correct} / ${roundPause.done} 题`
                                : `${roundPause.correct} / ${roundPause.done} right in this round`}
                        </h2>
                        <p className="mx-auto max-w-md text-[14.5px] leading-relaxed text-muted-foreground">
                            {isZh
                                ? `${roundPause.correct > 0 ? `${roundPause.correct} 道题已经升档拉长复习间隔；` : ""}今天还剩 ${roundPause.remaining} 道，可以继续下一关，或者先休息一下。`
                                : `${roundPause.remaining} item(s) left today. Keep going or take a break.`}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                        <Button
                            onClick={startNextMiniRound}
                            className="min-h-[48px] rounded-full px-6 text-[15px] font-semibold"
                            data-testid="review-next-round-btn"
                        >
                            {isZh ? `再来 ${nextBatchCount} 题` : `Next ${nextBatchCount} items`}
                        </Button>
                        <Button
                            variant="outline"
                            onClick={onClose}
                            className="min-h-[48px] rounded-full px-6 text-[15px]"
                        >
                            {isZh ? "今天先休息" : "Take a break"}
                        </Button>
                    </div>
                </CardContent>
            </Card>
        );
    }

    const item = items[index];
    const isZh = language !== "en";
    const progress = t.review.sessionProgress
        .replace("{current}", String(index + 1))
        .replace("{total}", String(items.length));
    const currentStage = Math.max(0, Math.min(item.reviewStage ?? 0, REVIEW_INTERVALS.length));
    const correctIntervalHint = formatNextIntervalHint(currentStage, isZh ? "zh" : "en");
    const wrongIntervalHint = isZh ? `${REVIEW_INTERVALS[0]} 天后重来` : `Retry in ${REVIEW_INTERVALS[0]}d`;
    const quickReasons = isZh ? QUICK_WRONG_REASONS.zh : QUICK_WRONG_REASONS.en;
    const roundTotalSlots = Math.min(MINI_ROUND_SIZE, items.length - roundStartIndex);
    const slotInRound = index - roundStartIndex;

    return (
        <Card className="border-border/80 bg-card shadow-apple">
            <CardHeader className="space-y-3 pb-3">
                <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <span>{t.review.sessionTitle}</span>
                        {/* 6 格记忆阶梯条（对应 REVIEW_INTERVALS = [1, 2, 4, 7, 15, 30]） */}
                        <div
                            className="inline-flex items-center gap-1 rounded-full bg-secondary/75 px-2.5 py-1"
                            title={isZh ? `当前记忆第 ${currentStage + 1} / ${REVIEW_INTERVALS.length} 档` : `Memory stage ${currentStage + 1}/${REVIEW_INTERVALS.length}`}
                            data-testid="review-memory-ladder"
                        >
                            {REVIEW_INTERVALS.map((days, idx) => (
                                <span
                                    key={days}
                                    className={`h-1.5 w-3.5 rounded-full transition-colors ${
                                        idx < currentStage
                                            ? "bg-[#2E9E76]"
                                            : idx === currentStage
                                                ? "bg-primary"
                                                : "bg-border"
                                    }`}
                                />
                            ))}
                            <span className="ml-1 text-[11px] font-medium text-muted-foreground tabular-nums">
                                {currentStage + 1}/{REVIEW_INTERVALS.length}
                            </span>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {items.length > MINI_ROUND_SIZE && (
                            <span className="text-xs font-medium text-muted-foreground tabular-nums">
                                {isZh ? `本关 ${slotInRound + 1}/${roundTotalSlots}` : `Round ${slotInRound + 1}/${roundTotalSlots}`}
                            </span>
                        )}
                        <span className="rounded-full bg-secondary px-3 py-0.5 text-xs font-semibold text-foreground tabular-nums">{progress}</span>
                    </div>
                </CardTitle>
                {/* 每轮 5 题分段圆角进度条（Duolingo 式微回合进度感） */}
                <div
                    className="grid gap-1.5"
                    style={{ gridTemplateColumns: `repeat(${Math.max(roundTotalSlots, 1)}, minmax(0, 1fr))` }}
                    data-testid="review-mini-round-bar"
                >
                    {Array.from({ length: roundTotalSlots }, (_, slotIdx) => {
                        const outcome = roundOutcomes[slotIdx];
                        const isCurrent = slotIdx === slotInRound;
                        const slotClass =
                            outcome === "correct"
                                ? "bg-[#2E9E76]"
                                : outcome === "wrong"
                                    ? "bg-[#F2B23C]"
                                    : outcome === "skipped"
                                        ? "bg-muted-foreground/35"
                                        : isCurrent
                                            ? "bg-foreground/85"
                                            : "bg-secondary";
                        return <span key={slotIdx} className={`h-2 rounded-full transition-colors ${slotClass}`} />;
                    })}
                </div>
            </CardHeader>
            <CardContent className="space-y-5">
                <div className="space-y-3 rounded-2xl bg-secondary/35 px-5 py-4">
                    <MarkdownRenderer content={item.questionText} className="text-[17px] font-medium leading-[1.95]" />
                    <QuestionFigure svg={item.figureSvg} scale={item.figureScale} align={item.figureAlign} />
                    {!item.questionText && item.originalImageUrl && (
                        <img
                            src={item.originalImageUrl}
                            alt={t.detail.originalProblem || "Original Problem"}
                            className="mx-auto max-h-96 max-w-full rounded-xl bg-white object-contain"
                        />
                    )}
                    {!item.questionText && !item.originalImageUrl && (
                        <p className="text-sm text-muted-foreground">{t.review.sessionNoQuestion}</p>
                    )}
                </div>

                {!revealed ? (
                    <div className="flex flex-col items-center gap-2 pt-1">
                        <Button
                            onClick={() => setRevealed(true)}
                            className="min-h-[50px] w-full max-w-sm rounded-full px-8 text-[15px] font-semibold sm:w-auto"
                        >
                            <Eye className="h-4.5 w-4.5" />
                            {t.review.sessionReveal}
                        </Button>
                        <p className="text-xs text-muted-foreground">
                            {isZh ? "先在草稿纸上算一遍，再点开核对答案" : "Try solving on scratch paper first, then reveal"}
                        </p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="rounded-2xl bg-emerald-500/[0.07] px-5 py-4">
                            <h4 className="mb-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">{t.practice.correctAnswer}</h4>
                            <MarkdownRenderer content={item.answerText} className="font-semibold" />
                        </div>
                        {item.analysis && (
                            <div className="rounded-2xl bg-secondary/45 px-5 py-4">
                                <h4 className="mb-2 text-sm font-semibold text-foreground">{t.practice.detailedAnalysis}</h4>
                                <MarkdownRenderer content={item.analysis} />
                            </div>
                        )}
                        {/* iPad 友好大触控双按钮 + 下次复习间隔预告 */}
                        <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                            <Button
                                onClick={() => void record("correct")}
                                disabled={saving}
                                className="h-auto min-h-[56px] flex-col gap-0.5 rounded-2xl bg-[#2E9E76] px-5 py-2.5 text-white hover:bg-[#258563]"
                                data-testid="review-btn-correct"
                            >
                                <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold">
                                    <CheckCircle className="h-4.5 w-4.5" />
                                    {t.review.sessionCorrect}
                                </span>
                                <span className="text-[11.5px] font-normal opacity-90">{correctIntervalHint}</span>
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => setWrongMode(true)}
                                disabled={saving}
                                className="h-auto min-h-[56px] flex-col gap-0.5 rounded-2xl border-destructive/35 px-5 py-2.5 text-destructive hover:bg-destructive/8"
                                data-testid="review-btn-wrong"
                            >
                                <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold">
                                    <XCircle className="h-4.5 w-4.5" />
                                    {t.review.sessionWrong}
                                </span>
                                <span className="text-[11.5px] font-normal text-destructive/80">{wrongIntervalHint}</span>
                            </Button>
                        </div>
                        {wrongMode && (
                            <div className="space-y-3 rounded-2xl bg-secondary/50 p-4" data-testid="review-wrong-panel">
                                <div className="space-y-2">
                                    <p className="text-sm font-semibold text-foreground">
                                        {isZh ? "这次错在哪里？（点一下即可，不必打字）" : "What caused the slip? (Tap one)"}
                                    </p>
                                    <div className="grid grid-cols-2 gap-2">
                                        {quickReasons.map((preset) => {
                                            const active = reason.trim() === preset;
                                            return (
                                                <button
                                                    key={preset}
                                                    type="button"
                                                    disabled={saving}
                                                    aria-pressed={active}
                                                    onClick={() => setReason(preset)}
                                                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-left text-[13.5px] font-medium transition-colors ${
                                                        active
                                                            ? "border-foreground bg-foreground text-background"
                                                            : "border-border/80 bg-card text-foreground hover:bg-secondary/70"
                                                    }`}
                                                >
                                                    {preset}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                                <Textarea
                                    id="review-wrong-reason"
                                    value={reason}
                                    onChange={(event) => setReason(event.target.value)}
                                    placeholder={t.review.sessionReasonPlaceholder}
                                    rows={2}
                                    disabled={saving}
                                    className="rounded-xl bg-card"
                                />
                                <Button
                                    onClick={() => void record("wrong", reason.trim())}
                                    disabled={saving || !reason.trim()}
                                    className="min-h-[44px] w-full sm:w-auto sm:px-6"
                                >
                                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                                    {t.review.sessionSaveWrong}
                                </Button>
                            </div>
                        )}
                    </div>
                )}

                {saveError && <p className="text-sm text-destructive">{saveError}</p>}

                <div className="flex justify-end">
                    <Button variant="ghost" size="sm" onClick={() => goNext(index, "skipped")} disabled={saving}>
                        <SkipForward className="h-3.5 w-3.5" />
                        {t.review.sessionSkip}
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}
