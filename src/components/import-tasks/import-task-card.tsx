"use client";

import { AlertCircle, CheckCircle2, Clock3, Loader2, PencilLine } from "lucide-react";
import { QuestionSummary } from "@/components/error-list/question-summary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useLanguage } from "@/contexts/LanguageContext";
import { useQuestionNo } from "@/contexts/QuestionNumberingContext";
import { useTimeZone } from "@/contexts/TimeZoneContext";
import { parseErrorCode } from "@/lib/ai/error-classification";
import { formatDateTime } from "@/lib/date-time";
import { estimateSingleTaskEta, formatEtaText } from "@/lib/import/import-eta";
import { formatDuration, listTimingStages } from "@/lib/import/import-task-format";
import type { ImportTaskSummary } from "@/lib/import/import-task-types";
import { cn } from "@/lib/utils";

interface ImportTaskCardProps {
    task: ImportTaskSummary;
    /** 执行中任务的实时用时基准（毫秒时间戳） */
    now?: number;
    onReview?: () => void;
    onViewItem?: () => void;
    onRetry?: () => void;
    onDiscard?: () => void;
}

const STATUS_ICON = {
    analyzing: Loader2,
    saving: Loader2,
    review: PencilLine,
    saved: CheckCircle2,
    failed: AlertCircle,
} as const;

/** 识别任务卡片：状态文字、题干摘要、各阶段用时、预计剩余时间与可用操作 */
export function ImportTaskCard({ task, now, onReview, onViewItem, onRetry, onDiscard }: ImportTaskCardProps) {
    const { t, language } = useLanguage();
    const questionNo = useQuestionNo()({ shortId: task.errorItemShortId, seqNo: task.errorItemSeqNo });
    const { timeZone } = useTimeZone();
    const Icon = STATUS_ICON[task.status];
    const active = task.status === "analyzing" || task.status === "saving";
    const errors = t.errors as Record<string, unknown>;
    // 任务里可能保存了服务商原文（如 401 Authentication Fails…），先归类再按错误码翻译
    const errorCode = task.error ? parseErrorCode(task.error) : null;
    const errorText = errorCode ? (typeof errors[errorCode] === "string" ? errors[errorCode] as string : task.error) : null;
    const stages = listTimingStages(task.timings);
    const elapsed = active && now ? Math.max(0, now - Date.parse(task.createdAt)) : null;
    const activeEta = active
        ? estimateSingleTaskEta(task.status as "analyzing" | "saving", Math.floor((elapsed ?? 0) / 1000))
        : null;
    const etaLabel = activeEta ? formatEtaText(activeEta.remainingSeconds, language === "en" ? "en" : "zh") : null;
    const failedHint = language === "en"
        ? "Check photo clarity or network connection, then retry."
        : "可点右侧重新识别，或确认照片清晰、网络顺畅后再试。";

    const hasActions =
        (task.status === "review" && Boolean(onReview)) ||
        (task.status === "saved" && Boolean(task.errorItemId && onViewItem)) ||
        (task.status === "failed" && Boolean(onRetry)) ||
        (task.status !== "saving" && task.status !== "saved" && Boolean(onDiscard));

    return (
        <div
            className={cn(
                "flex flex-col gap-3 rounded-[16px] border border-border/80 bg-card px-4 py-3 text-sm shadow-apple transition-colors sm:flex-row sm:items-center sm:justify-between",
                task.unread && "border-primary/45 bg-primary/[0.04]",
                task.status === "failed" && "border-destructive/35 bg-destructive/[0.02]",
            )}
            data-testid="import-task-card"
            data-status={task.status}
        >
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <Icon className={cn("mt-0.5 h-4 w-4 shrink-0",
                    active && "animate-spin text-primary",
                    task.status === "saved" && "text-emerald-600",
                    task.status === "failed" && "text-destructive",
                    task.status === "review" && "text-primary")} />
                <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-semibold text-foreground">{t.importTasks.status[task.status]}</span>
                        <span className="text-xs text-muted-foreground">{t.importTasks.mode[task.mode]}</span>
                        {etaLabel && (
                            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary" data-testid="import-task-eta">
                                {etaLabel}
                            </span>
                        )}
                        {task.unread && <Badge variant="secondary" className="h-5 px-2 text-[11px]">{t.importTasks.unread}</Badge>}
                    </div>
                    {active && activeEta && (
                        <Progress
                            value={activeEta.percent}
                            aria-label={t.importTasks.stageEstimate}
                            aria-valuetext={t.common.progress.estimated.replace("{percent}", String(activeEta.percent))}
                            className="h-1.5 max-w-sm"
                        />
                    )}
                    {task.excerpt && (
                        <QuestionSummary
                            text={task.excerpt}
                            maxLength={110}
                            className="line-clamp-2 text-[14px] leading-[1.6] text-foreground/85"
                        />
                    )}
                    {task.status === "saved" && !task.errorItemId && (
                        <p className="text-xs text-muted-foreground">{t.importTasks.itemDeleted}</p>
                    )}
                    {task.status === "saved" && task.errorItemId && (
                        <p className="text-xs text-emerald-700 dark:text-emerald-300">
                            {task.duplicate
                                ? t.importTasks.duplicateSaved
                                : t.importTasks.savedTo.replace("{notebook}", task.notebookName || "-").replace("{id}", questionNo || "-")}
                        </p>
                    )}
                    {task.status === "failed" && (
                        <div className="space-y-0.5 rounded-xl bg-destructive/[0.06] px-3 py-2 text-xs leading-relaxed">
                            {errorText && <p className="font-medium text-destructive">{errorText}</p>}
                            <p className="text-muted-foreground">{failedHint}</p>
                        </div>
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
                        <span className="inline-flex items-center gap-1">
                            <Clock3 className="h-3 w-3 shrink-0" />
                            {t.importTasks.createdAt.replace("{time}", formatDateTime(task.createdAt, "MM-dd HH:mm", timeZone))}
                        </span>
                        {elapsed !== null && <span>{t.importTasks.elapsed.replace("{time}", formatDuration(elapsed))}</span>}
                        {task.attempts > 1 && <span>{t.importTasks.attempts.replace("{count}", String(task.attempts))}</span>}
                        {stages.length > 0 && (
                            <ul className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-0.5" aria-label="timings">
                                {stages.map(({ stage, ms }) => (
                                    <li key={stage}>{t.importTasks.timings[stage]} {formatDuration(ms)}</li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            </div>
            {hasActions && (
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 sm:pl-3">
                    {task.status === "review" && onReview && <Button size="sm" onClick={onReview}>{t.importTasks.continueReview}</Button>}
                    {task.status === "saved" && task.errorItemId && onViewItem && (
                        <Button size="sm" variant="outline" onClick={onViewItem}>{t.importTasks.viewItem}</Button>
                    )}
                    {task.status === "failed" && onRetry && <Button size="sm" onClick={onRetry}>{t.importTasks.retry}</Button>}
                    {task.status !== "saving" && task.status !== "saved" && onDiscard && (
                        <Button size="sm" variant="ghost" onClick={onDiscard}>{t.importTasks.discard}</Button>
                    )}
                </div>
            )}
        </div>
    );
}
