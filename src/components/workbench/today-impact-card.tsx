"use client";

import Link from "next/link";
import { BookMarked, CalendarClock, ChevronRight, Layers, TrendingUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";
import type { WorkbenchSummaryData } from "@/contexts/WorkbenchContext";

const LEVEL_THRESHOLDS = [0, 4, 10, 18] as const;

interface TodayImpactCardProps {
    summary: WorkbenchSummaryData;
}

/**
 * 问题 ③「练完有什么变化？」+ 家长侧可信明细：
 * - 上卡：明确呈现练完今天的 3 项可见收益（间隔拉长、掌握度四级刻度推进、成长里程碑）
 * - 下卡：Apple Health 紧凑一行指标（无重复「待复习」）+ 青岛教材进度直达入口
 */
export function TodayImpactCard({ summary }: TodayImpactCardProps) {
    const { t } = useLanguage();
    const copy = t.workbench.today;

    const masteryTotal = Math.max(
        summary.mastery.weak + summary.mastery.pass + summary.mastery.good + summary.mastery.mastered,
        1,
    );
    const completedCount = summary.practiceRecordCount + summary.examCount;
    const nextLevelIndex = summary.levelIndex < 3 ? summary.levelIndex + 1 : null;
    const nextLevelLabel = nextLevelIndex !== null ? t.workbench.levelLabels[nextLevelIndex] : null;
    const currentLevelLabel = t.workbench.levelLabels[summary.levelIndex] || t.workbench.levelLabels[0];
    const remainingToNext = nextLevelIndex !== null ? Math.max(0, LEVEL_THRESHOLDS[nextLevelIndex] - completedCount) : 0;

    return (
        <div className="space-y-4">
            <Card className="border-border/80 bg-card shadow-apple">
                <CardContent className="space-y-4 p-5 sm:p-6">
                    <div className="space-y-0.5">
                        <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">
                            {copy.impactTitle}
                        </h2>
                        <p className="text-[12px] text-muted-foreground">{copy.impactSubtitle}</p>
                    </div>

                    <div className="space-y-3.5">
                        {/* 变化 1：复习间隔推进 */}
                        <div className="flex items-start gap-3">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#2E9E76]/12 text-[#237A5B] dark:text-[#4CC496]">
                                <CalendarClock className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 space-y-0.5">
                                <div className="text-[13px] font-semibold text-foreground">
                                    {summary.dueReviewCount > 0
                                        ? copy.impactReviewDueTitle.replace("{count}", String(summary.dueReviewCount))
                                        : copy.impactReviewClearedTitle}
                                </div>
                                <p className="text-[12px] leading-relaxed text-muted-foreground">
                                    {summary.dueReviewCount > 0
                                        ? copy.impactReviewDueDesc
                                        : copy.impactReviewClearedDesc}
                                </p>
                            </div>
                        </div>

                        {/* 变化 2：掌握度四级刻度实时分布 */}
                        <div className="flex items-start gap-3 border-t border-border/55 pt-3.5">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#D4922A]/12 text-[#A66E14] dark:text-[#F2BC52]">
                                <Layers className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1 space-y-2">
                                <div className="space-y-0.5">
                                    <div className="text-[13px] font-semibold text-foreground">
                                        {t.workbench.masteryTitle}
                                    </div>
                                    <p className="text-[12px] leading-relaxed text-muted-foreground">
                                        {copy.impactMasteryDesc}
                                    </p>
                                </div>
                                <div className="flex h-2.5 overflow-hidden rounded-full bg-secondary">
                                    <div style={{ width: `${(summary.mastery.weak / masteryTotal) * 100}%`, backgroundColor: "var(--mastery-weak)" }} />
                                    <div style={{ width: `${(summary.mastery.pass / masteryTotal) * 100}%`, backgroundColor: "var(--mastery-pass)" }} />
                                    <div style={{ width: `${(summary.mastery.good / masteryTotal) * 100}%`, backgroundColor: "var(--mastery-good)" }} />
                                    <div style={{ width: `${(summary.mastery.mastered / masteryTotal) * 100}%`, backgroundColor: "var(--mastery-mastered)" }} />
                                </div>
                                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-muted-foreground sm:flex sm:flex-wrap sm:gap-x-3.5">
                                    <span className="flex items-center gap-1.5">
                                        <i className="h-2 w-2 rounded-full bg-[var(--mastery-weak)]" />
                                        {t.workbench.masteryLevels.weak}
                                        <b className="tabular-nums text-foreground">{summary.mastery.weak}</b>
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <i className="h-2 w-2 rounded-full bg-[var(--mastery-pass)]" />
                                        {t.workbench.masteryLevels.pass}
                                        <b className="tabular-nums text-foreground">{summary.mastery.pass}</b>
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <i className="h-2 w-2 rounded-full bg-[var(--mastery-good)]" />
                                        {t.workbench.masteryLevels.good}
                                        <b className="tabular-nums text-foreground">{summary.mastery.good}</b>
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <i className="h-2 w-2 rounded-full bg-[var(--mastery-mastered)]" />
                                        {t.workbench.masteryLevels.mastered}
                                        <b className="tabular-nums text-foreground">{summary.mastery.mastered}</b>
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* 变化 3：孩子成长里程碑 */}
                        <div className="flex items-start gap-3 border-t border-border/55 pt-3.5">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#6FA3C2]/15 text-[#3B6F8F] dark:text-[#7DB2D1]">
                                <TrendingUp className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 space-y-0.5">
                                <div className="text-[13px] font-semibold text-foreground">
                                    {nextLevelLabel
                                        ? copy.impactLevelTitle
                                            .replace("{remaining}", String(remainingToNext))
                                            .replace("{nextLevel}", nextLevelLabel)
                                        : copy.impactLevelMaxTitle.replace("{level}", currentLevelLabel)}
                                </div>
                                <p className="text-[12px] leading-relaxed text-muted-foreground">
                                    {copy.impactLevelDesc.replace("{completed}", String(completedCount))}
                                </p>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* 精炼数据底栏（不重复展示顶部 Hero 独占的「待复习」）+ 青岛教材进度入口 */}
            <Card className="border-border/80 bg-card shadow-apple">
                <CardContent className="p-0">
                    <div className="grid grid-cols-3 divide-x divide-border/65">
                        {[
                            { label: t.workbench.kpiTotal, value: summary.totalMistakes },
                            { label: t.workbench.kpiToday, value: summary.todayMistakes },
                            { label: t.workbench.kpiExams, value: summary.examCount },
                        ].map((metric) => (
                            <div key={metric.label} className="px-4 py-3.5 text-center sm:text-left">
                                <div className="text-[11px] font-medium text-muted-foreground">{metric.label}</div>
                                <div className="mt-1 text-[22px] font-bold leading-none tabular-nums tracking-[-0.03em] text-foreground">
                                    {metric.value}
                                </div>
                            </div>
                        ))}
                    </div>

                    <Link
                        href="/stats?tab=curriculum"
                        prefetch={true}
                        className="group flex items-center justify-between gap-3 border-t border-border/65 px-4 py-3 text-[13px] transition-colors hover:bg-secondary/45"
                    >
                        <span className="flex items-center gap-2 font-medium text-foreground">
                            <BookMarked className="h-4 w-4 text-muted-foreground" />
                            <span>{t.workbench.statsTabs.curriculum}</span>
                            <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-normal text-muted-foreground">
                                {copy.curriculumEdition}
                            </span>
                        </span>
                        <ChevronRight className="h-4 w-4 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </Link>
                </CardContent>
            </Card>
        </div>
    );
}
