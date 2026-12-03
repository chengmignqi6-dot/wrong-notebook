"use client";

import { AlertCircle, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useLanguage } from "@/contexts/LanguageContext";
import { useNow } from "@/lib/hooks/use-now";
import { estimateSingleTaskEta, formatEtaText } from "@/lib/import/import-eta";
import type { ImportBatchDetail } from "@/lib/import/import-batch-types";

interface BatchPhasePanelProps {
    batch: ImportBatchDetail;
    busy: boolean;
    onRetry: () => void;
    onDiscard: () => void;
}

/** 分题中与分题失败时的状态卡：分题中展示平滑进度与预计耗时；失败时给出可读原因与重试引导 */
export function BatchPhasePanel({ batch, busy, onRetry, onDiscard }: BatchPhasePanelProps) {
    const { t, language } = useLanguage();
    const now = useNow(batch.phase === "splitting");
    const errors = t.errors as Record<string, unknown>;
    const error = batch.error ? (typeof errors[batch.error] === "string" ? errors[batch.error] as string : batch.error) : null;

    if (batch.phase === "splitting") {
        const elapsedSec = Math.max(0, Math.floor((now - Date.parse(batch.createdAt)) / 1000));
        const eta = estimateSingleTaskEta("splitting", elapsedSec);
        const etaText = formatEtaText(eta.remainingSeconds, language === "en" ? "en" : "zh");
        return (
            <section className="flex items-start gap-3.5 rounded-[20px] border border-border/80 bg-card p-5 shadow-apple" role="status" data-testid="batch-splitting">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <Loader2 className="h-5 w-5 animate-spin" />
                </div>
                <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[15px] font-semibold text-foreground">{t.importBatch.phase.splitting}</p>
                        <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">{etaText}</span>
                    </div>
                    <Progress value={eta.percent} className="h-2 max-w-md" />
                    <p className="text-sm leading-relaxed text-muted-foreground">{t.importBatch.splittingHint}</p>
                    <Button type="button" size="sm" variant="ghost" onClick={onDiscard}>{t.importBatch.discard}</Button>
                </div>
            </section>
        );
    }
    return (
        <section className="flex items-start gap-3.5 rounded-[20px] border border-destructive/35 bg-destructive/[0.03] p-5" data-testid="batch-failed">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
                <AlertCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1 space-y-2.5">
                <p className="text-[15px] font-semibold text-foreground">{t.importBatch.phase.failed}</p>
                {error && (
                    <p className="rounded-xl bg-destructive/[0.07] px-3 py-2 text-sm leading-relaxed text-destructive">
                        {error}
                    </p>
                )}
                {batch.source === "image" && <p className="text-sm leading-relaxed text-muted-foreground">{t.importBatch.manualFallback}</p>}
                <div className="flex flex-wrap gap-2 pt-0.5">
                    <Button type="button" size="sm" onClick={onRetry} disabled={busy}>
                        <RotateCcw className="h-4 w-4" />
                        {t.importBatch.retrySplit}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={onDiscard}>{t.importBatch.discard}</Button>
                </div>
            </div>
        </section>
    );
}
