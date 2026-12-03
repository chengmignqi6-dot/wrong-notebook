"use client";

import Link from "next/link";
import { AlertCircle, CheckCircle2, Layers, Loader2, PencilLine } from "lucide-react";
import { QuestionSummary } from "@/components/error-list/question-summary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTimeZone } from "@/contexts/TimeZoneContext";
import { formatDateTime } from "@/lib/date-time";
import { estimateBatchRemainingSeconds, formatEtaText } from "@/lib/import/import-eta";
import type { ImportBatchSummary } from "@/lib/import/import-batch-types";
import { cn } from "@/lib/utils";

interface ImportBatchCardProps {
    batch: ImportBatchSummary;
}

const PHASE_ICON = {
    splitting: Loader2,
    processing: Loader2,
    draft: PencilLine,
    attention: AlertCircle,
    failed: AlertCircle,
    done: CheckCircle2,
} as const;

/** 识别任务列表中的一批多题：题数、阶段、预计耗时与各题汇总，点开进入批次页 */
export function ImportBatchCard({ batch }: ImportBatchCardProps) {
    const { t, language } = useLanguage();
    const { timeZone } = useTimeZone();
    const Icon = PHASE_ICON[batch.phase];
    const active = batch.phase === "splitting" || batch.phase === "processing";
    const count = batch.status === "started" ? batch.counts.total : batch.itemCount;
    const { counts } = batch;
    const parts = batch.status === "started" ? [
        counts.saved > 0 && t.importBatch.counts.saved.replace("{count}", String(counts.saved - counts.duplicate)),
        counts.duplicate > 0 && t.importBatch.counts.duplicate.replace("{count}", String(counts.duplicate)),
        counts.review > 0 && t.importBatch.counts.review.replace("{count}", String(counts.review)),
        counts.failed > 0 && t.importBatch.counts.failed.replace("{count}", String(counts.failed)),
        counts.active > 0 && t.importBatch.counts.active.replace("{count}", String(counts.active)),
    ].filter(Boolean) : [];
    const etaLabel = active
        ? formatEtaText(
            batch.phase === "splitting"
                ? 15
                : estimateBatchRemainingSeconds(counts.active, counts.total - counts.active, 0),
            language === "en" ? "en" : "zh",
        )
        : null;

    return (
        <div
            className={cn(
                "flex flex-col gap-3 rounded-[16px] border border-border/80 bg-card px-4 py-3 text-sm shadow-apple transition-colors sm:flex-row sm:items-center sm:justify-between",
                batch.unread && "border-primary/45 bg-primary/[0.04]",
                batch.phase === "failed" && "border-destructive/35 bg-destructive/[0.02]",
            )}
            data-testid="import-batch-card"
            data-phase={batch.phase}
        >
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", active && "animate-spin text-primary", batch.phase === "done" && "text-emerald-600", (batch.phase === "failed" || batch.phase === "attention") && "text-destructive")} />
                <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Layers className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="font-semibold text-foreground">{count > 0 ? t.importBatch.batchOf.replace("{count}", String(count)) : t.importBatch.title}</span>
                        <span className="text-xs text-muted-foreground">{t.importBatch.source[batch.source]} · {t.importBatch.phase[batch.phase]}</span>
                        {etaLabel && (
                            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                                {etaLabel}
                            </span>
                        )}
                        {batch.unread && <Badge variant="secondary" className="h-5 px-2 text-[11px]">{t.importTasks.unread}</Badge>}
                    </div>
                    {batch.excerpt && (
                        <QuestionSummary
                            text={batch.excerpt}
                            maxLength={110}
                            className="line-clamp-2 text-[14px] leading-[1.6] text-foreground/85"
                        />
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
                        {parts.length > 0 && <span className="text-foreground/80">{parts.join(" · ")}</span>}
                        <span>{t.importTasks.createdAt.replace("{time}", formatDateTime(batch.createdAt, "MM-dd HH:mm", timeZone))}</span>
                    </div>
                </div>
            </div>
            <div className="flex shrink-0 justify-end sm:pl-3">
                <Button asChild size="sm" variant={batch.phase === "draft" || batch.phase === "attention" ? "default" : "outline"}>
                    <Link href={`/import-batches/${batch.id}`}>{t.importBatch.open}</Link>
                </Button>
            </div>
        </div>
    );
}
