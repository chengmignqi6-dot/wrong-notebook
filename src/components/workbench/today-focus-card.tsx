"use client";

import Link from "next/link";
import { ArrowUpRight, ChevronRight, Target } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";
import type { WorkbenchSummaryData } from "@/contexts/WorkbenchContext";

interface TodayFocusCardProps {
    summary: WorkbenchSummaryData;
    selectedSubjectId: string;
}

/**
 * 问题 ②「今天先练哪个知识点？」：
 * - #1 优先突破知识点置顶高亮，直达筛选后的错题列表
 * - 第 2~5 名以 Apple Screen Time 风格条形清晰排列，无冗余装饰
 */
export function TodayFocusCard({ summary, selectedSubjectId }: TodayFocusCardProps) {
    const { t } = useLanguage();
    const copy = t.workbench.today;
    const tags = summary.topWeakTags.slice(0, 5);
    const primaryTag = tags[0];
    const secondaryTags = tags.slice(1);
    const nonEmptyNotebooks = summary.notebooks.filter((nb) => nb._count.errorItems > 0);
    const targetNotebookId = selectedSubjectId
        || (nonEmptyNotebooks.length === 1 ? nonEmptyNotebooks[0].id : "")
        || (summary.notebooks.length === 1 ? summary.notebooks[0].id : "");

    const buildTagHref = (tagName: string) =>
        targetNotebookId
            ? `/notebooks/${targetNotebookId}?tag=${encodeURIComponent(tagName)}`
            : `/stats`;

    const maxWeak = Math.max(primaryTag?.weakCount || primaryTag?.count || 1, 1);

    return (
        <Card className="border-border/80 bg-card shadow-apple">
            <CardContent className="space-y-4 p-5 sm:p-6">
                <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                        <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">
                            {copy.focusTitle}
                        </h2>
                        <p className="text-[12px] text-muted-foreground">{copy.focusSubtitle}</p>
                    </div>
                    <Link
                        href="/stats"
                        prefetch={true}
                        className="inline-flex shrink-0 items-center gap-1 text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                    >
                        <span>{copy.viewFullStats}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                </div>

                {!primaryTag ? (
                    <p className="rounded-[14px] bg-secondary/45 px-4 py-8 text-center text-[13px] text-muted-foreground">
                        {t.workbench.weakTopEmpty}
                    </p>
                ) : (
                    <div className="space-y-4">
                        {/* #1 首要突破点置顶高亮卡 */}
                        <Link
                            href={buildTagHref(primaryTag.name)}
                            prefetch={true}
                            className="group block rounded-[16px] border border-border/90 bg-secondary/55 p-4 transition-all duration-150 hover:border-foreground/20 hover:bg-secondary/80"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-2.5 py-0.5 text-[11px] font-semibold text-background">
                                    <Target className="h-3 w-3" />
                                    {copy.priorityBadge}
                                </span>
                                <span className="text-[12px] font-semibold tabular-nums text-foreground/80">
                                    {copy.unmasteredFraction
                                        .replace("{weak}", String(primaryTag.weakCount))
                                        .replace("{total}", String(primaryTag.count))}
                                </span>
                            </div>
                            <div className="mt-2.5 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="truncate text-[17px] font-bold tracking-[-0.015em] text-foreground">
                                        {primaryTag.name}
                                    </div>
                                    <p className="mt-0.5 text-[12px] text-muted-foreground">
                                        {copy.priorityHint.replace("{count}", String(primaryTag.weakCount || primaryTag.count))}
                                    </p>
                                </div>
                                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                            </div>
                        </Link>

                        {/* 其余薄弱知识点排行（第 2~5 名） */}
                        {secondaryTags.length > 0 && (
                            <div className="space-y-1">
                                <div className="px-1 text-[11px] font-medium text-muted-foreground">
                                    {copy.nextFocusLabel}
                                </div>
                                <div className="divide-y divide-border/50">
                                    {secondaryTags.map((tag, index) => {
                                        const weakVal = tag.weakCount || tag.count;
                                        const pct = Math.max((weakVal / maxWeak) * 100, 10);
                                        return (
                                            <Link
                                                key={tag.name}
                                                href={buildTagHref(tag.name)}
                                                prefetch={true}
                                                className="group flex items-center gap-3 rounded-[10px] px-1.5 py-2.5 transition-colors hover:bg-secondary/45"
                                            >
                                                <span className="w-5 shrink-0 text-center font-mono text-[12px] font-medium tabular-nums text-muted-foreground">
                                                    {index + 2}
                                                </span>
                                                <div className="min-w-0 flex-1 space-y-1.5">
                                                    <div className="flex items-baseline justify-between gap-2 text-[13px]">
                                                        <span className="truncate font-medium text-foreground">
                                                            {tag.name}
                                                        </span>
                                                        <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">
                                                            {tag.weakCount === tag.count
                                                                ? copy.itemCountShort.replace("{count}", String(tag.count))
                                                                : copy.unmasteredFraction
                                                                    .replace("{weak}", String(tag.weakCount))
                                                                    .replace("{total}", String(tag.count))}
                                                        </span>
                                                    </div>
                                                    <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                                                        <div
                                                            className="h-full rounded-full bg-foreground/65 transition-all duration-300 group-hover:bg-foreground/85"
                                                            style={{ width: `${pct}%` }}
                                                        />
                                                    </div>
                                                </div>
                                                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                                            </Link>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
