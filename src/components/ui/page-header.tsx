import { BackButton } from "@/components/ui/back-button";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
    title: React.ReactNode;
    description?: React.ReactNode;
    /** 子页面的逻辑父页面；顶级页面由全局导航负责跳转，不传 */
    backHref?: string;
    /** 标题右侧的操作按钮 */
    actions?: React.ReactNode;
    /** 紧跟标题的附加元素，如重命名按钮 */
    titleAddon?: React.ReactNode;
    className?: string;
}

/** 统一的页面标题区：返回按钮 + 标题/副标题 + 右侧操作 */
export function PageHeader({ title, description, backHref, actions, titleAddon, className }: PageHeaderProps) {
    return (
        <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-start", className)}>
            {backHref && <BackButton fallbackUrl={backHref} className="-ml-2 shrink-0" />}
            <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5">
                    <h1 className="truncate text-[26px] font-bold leading-tight tracking-[-0.025em] text-foreground sm:text-[28px]">{title}</h1>
                    {titleAddon}
                </div>
                {description && (
                    <p className="text-[14px] leading-relaxed text-muted-foreground">{description}</p>
                )}
            </div>
            {actions && <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto sm:justify-end">{actions}</div>}
        </div>
    );
}
