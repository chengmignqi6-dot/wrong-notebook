"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";

interface StatsEmptyProps {
    icon: LucideIcon;
    title: string;
    description?: string;
    /** 可选的操作按钮或链接 */
    action?: ReactNode;
    className?: string;
}

/** 统计中心空状态：紧凑横排暖卡（图标 + 标题与引导说明 + 下一步行动） */
export function StatsEmpty({ icon: Icon, title, description, action, className }: StatsEmptyProps) {
    return (
        <div className={cn("flex flex-col gap-3 rounded-[20px] border border-dashed border-border/85 bg-card/80 px-5 py-5 sm:flex-row sm:items-center sm:justify-between", className)}>
            <div className="flex min-w-0 items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                    <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 space-y-0.5">
                    <p className="text-[15px] font-semibold tracking-tight text-foreground">{title}</p>
                    {description && <p className="max-w-lg text-[13.5px] leading-relaxed text-muted-foreground">{description}</p>}
                </div>
            </div>
            {action && <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pl-3">{action}</div>}
        </div>
    );
}

interface StatsErrorProps {
    className?: string;
    onRetry: () => void;
}

/** 统计中心加载失败提示：紧凑横排错误卡 + 重试按钮 */
export function StatsError({ className, onRetry }: StatsErrorProps) {
    const { t } = useLanguage();
    return (
        <div className={cn("flex flex-col gap-3 rounded-[20px] border border-destructive/30 bg-destructive/[0.04] px-5 py-5 sm:flex-row sm:items-center sm:justify-between", className)}>
            <div className="flex min-w-0 items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
                    <AlertCircle className="h-5 w-5" />
                </div>
                <div className="min-w-0 space-y-0.5">
                    <p className="text-[15px] font-semibold tracking-tight text-foreground">{t.statsState?.errorTitle || "Failed to load statistics"}</p>
                    <p className="text-[13.5px] leading-relaxed text-muted-foreground">
                        {t.statsState?.errorDesc || "Please check your network and try again."}
                    </p>
                </div>
            </div>
            <div className="shrink-0">
                <Button variant="outline" size="sm" onClick={onRetry}>
                    <RotateCcw className="h-4 w-4" />
                    {t.statsState?.retry || "Retry"}
                </Button>
            </div>
        </div>
    );
}
