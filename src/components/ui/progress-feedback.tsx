"use client";

import { useState, useEffect } from "react";
import { Check, Loader2 } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { useLanguage } from "@/contexts/LanguageContext";
import { estimateSingleTaskEta, formatEtaText } from "@/lib/import/import-eta";
import { cn } from "@/lib/utils";
import { useIsClient } from "@/lib/hooks/use-is-client";

export type ProgressStatus = 'reading' | 'converting' | 'compressing' | 'uploading' | 'analyzing' | 'processing' | 'saving' | 'idle';

/** 已完成阶段的实际用时 */
export interface CompletedStage {
    label: string;
    ms: number;
}

interface ProgressFeedbackProps {
    status: ProgressStatus;
    message?: string;
    className?: string;
    /** 本次处理中已完成的阶段及用时 */
    completed?: CompletedStage[];
}

type ActiveProgressStatus = Exclude<ProgressStatus, 'idle'>;
type ActiveProgressFeedbackProps = Omit<ProgressFeedbackProps, 'status'> & { status: ActiveProgressStatus };

function formatElapsedTime(seconds: number): string {
    const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
    if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600));
    return parts.map((part) => String(part).padStart(2, '0')).join(':');
}

export function ProgressFeedback({ status, message, className, completed }: ProgressFeedbackProps) {
    // 确保只在客户端挂载完成后才渲染遮罩层，防止 SSR/Hydration 问题
    const isMounted = useIsClient();

    // 只有在客户端挂载完成且 status 不为 idle 时才渲染
    if (!isMounted || status === 'idle') return null;

    // 进入 idle 后卸载计时器，新任务重新挂载；切换阶段时保留本次任务的起点。
    return <ActiveProgressFeedback status={status} message={message} className={className} completed={completed} />;
}

function formatStageDuration(ms: number): string {
    return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
}

function ActiveProgressFeedback({ status, message, className, completed }: ActiveProgressFeedbackProps) {
    const { t, language } = useLanguage();
    const [startedAt] = useState(() => Date.now());
    const [elapsedSeconds, setElapsedSeconds] = useState(0);

    useEffect(() => {
        const timer = setInterval(() => {
            setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
        }, 1000);
        return () => clearInterval(timer);
    }, [startedAt]);

    const eta = estimateSingleTaskEta(status, elapsedSeconds);
    const estimateLabel = t.common.progress.estimated.replace('{percent}', String(eta.percent));
    const etaText = formatEtaText(eta.remainingSeconds, language === "en" ? "en" : "zh");
    const steps = language === "en"
        ? ["Prepare photo", "AI analysis", "Save"]
        : ["准备照片", "AI 识题解析", "整理保存"];

    return (
        <div className={cn(
            "fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm",
            className
        )}>
            <div className="mx-4 w-full max-w-md space-y-5 rounded-[20px] border border-border/80 bg-card p-6 shadow-apple-lg">
                <div className="flex flex-col items-center justify-center space-y-4 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                        <Loader2 className="h-6 w-6 animate-spin" />
                    </div>

                    <div className="w-full space-y-2">
                        <h3 className="text-[17px] font-semibold tracking-tight text-foreground" aria-live="polite">
                            {message || t.common.progress[status]}
                        </h3>
                        <p className="text-[13.5px] font-medium text-primary" data-testid="progress-eta">
                            {etaText}
                        </p>
                        <Progress value={eta.percent} aria-label={estimateLabel} aria-valuetext={estimateLabel} className="h-2 w-full" />
                    </div>

                    {/* 面向孩子和家长的三步进度可视化 */}
                    <ol className="grid w-full grid-cols-3 gap-2 text-xs">
                        {steps.map((label, idx) => {
                            const done = idx < eta.stepIndex;
                            const current = idx === eta.stepIndex;
                            return (
                                <li
                                    key={label}
                                    className={cn(
                                        "flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 font-medium transition-colors",
                                        done && "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                                        current && "bg-primary/10 text-primary",
                                        !done && !current && "bg-secondary/50 text-muted-foreground",
                                    )}
                                >
                                    {done ? <Check className="h-3.5 w-3.5 shrink-0" /> : <span className="tabular-nums">{idx + 1}.</span>}
                                    <span className="truncate">{label}</span>
                                </li>
                            );
                        })}
                    </ol>

                    <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                        <span>{estimateLabel}</span>
                        <span role="timer" aria-live="off">{t.common.progress.elapsed.replace('{time}', formatElapsedTime(elapsedSeconds))}</span>
                    </div>
                    {completed && completed.length > 0 && (
                        <ul className="flex w-full flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums" data-testid="progress-stages">
                            {completed.map((stage) => (
                                <li key={stage.label}>{stage.label} {formatStageDuration(stage.ms)}</li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
}

