import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
    icon: LucideIcon;
    title: React.ReactNode;
    description?: React.ReactNode;
    action?: React.ReactNode;
    /** 紧凑横排模式：适用于侧栏、弹窗或卡片内空状态，高度收紧不留白 */
    compact?: boolean;
    className?: string;
}

/** 列表为空时的占位：图标 + 说明 + 引导操作（优雅且高度收紧） */
export function EmptyState({ icon: Icon, title, description, action, compact = false, className }: EmptyStateProps) {
    if (compact) {
        return (
            <div className={cn("flex flex-col gap-3 rounded-[18px] border border-dashed border-border/85 bg-card/75 px-5 py-4 sm:flex-row sm:items-center sm:justify-between", className)}>
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                        <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                        <p className="text-[14px] font-semibold tracking-tight text-foreground">{title}</p>
                        {description && <p className="text-[13px] leading-relaxed text-muted-foreground">{description}</p>}
                    </div>
                </div>
                {action && <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pl-3">{action}</div>}
            </div>
        );
    }

    return (
        <div className={cn("flex flex-col items-center justify-center rounded-[20px] border border-dashed border-border/85 bg-card/70 px-6 py-7 text-center", className)}>
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                <Icon className="h-5 w-5" />
            </div>
            <p className="text-[15px] font-semibold tracking-tight text-foreground">{title}</p>
            {description && <p className="mt-1 max-w-md text-[13.5px] leading-relaxed text-muted-foreground">{description}</p>}
            {action && <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{action}</div>}
        </div>
    );
}
