"use client";

import Link from "next/link";
import { Award, CalendarCheck, Camera, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";
import type { WorkbenchSummaryData } from "@/contexts/WorkbenchContext";

/** 与 src/lib/workbench/causes.ts 中 computeWorkbenchLevelIndex 严格一致的升级阈值 */
const LEVEL_THRESHOLDS = [0, 4, 10, 18] as const;

interface TodayHeroCardProps {
    summary: WorkbenchSummaryData;
    recorderExpanded: boolean;
    creatingTodayExam: boolean;
    onCreateTodayExam: () => void;
    onToggleRecorder: () => void;
}

/**
 * 「今日」页首屏焦点卡：
 * - 左侧（问题 ①）：一眼看清今日到期几道（与 /review 唯一同源）、今日新录数、精准一致的一句建议，以及单一品牌橙红主按钮
 * - 右侧（家长可信 + 孩子克制激励）：Apple Health 风格「已稳固」环形进度 + Duolingo 式克制成长阶梯
 */
export function TodayHeroCard({
    summary,
    recorderExpanded,
    creatingTodayExam,
    onCreateTodayExam,
    onToggleRecorder,
}: TodayHeroCardProps) {
    const { t } = useLanguage();
    const copy = t.workbench.today;

    const total = summary.totalMistakes;
    const dueCount = summary.dueReviewCount;
    const todayCount = summary.todayMistakes;
    const topWeak = summary.topWeakTags[0];

    // 掌握环：明确统计「良好 + 精通」，文案与分子分母严格对齐，绝不挂「精通」名算「良好」数
    const masteryTotal = Math.max(
        summary.mastery.weak + summary.mastery.pass + summary.mastery.good + summary.mastery.mastered,
        1,
    );
    const solidCount = summary.mastery.good + summary.mastery.mastered;
    const solidPct = total > 0 ? Math.round((solidCount / masteryTotal) * 100) : 0;

    // 成长里程碑进度
    const completedCount = summary.practiceRecordCount + summary.examCount;
    const levelLabel = t.workbench.levelLabels[summary.levelIndex] || t.workbench.levelLabels[0];
    const nextLevelIndex = summary.levelIndex < 3 ? summary.levelIndex + 1 : null;
    const nextLevelLabel = nextLevelIndex !== null ? t.workbench.levelLabels[nextLevelIndex] : null;
    const currentFloor = LEVEL_THRESHOLDS[summary.levelIndex];
    const nextTarget = nextLevelIndex !== null ? LEVEL_THRESHOLDS[nextLevelIndex] : LEVEL_THRESHOLDS[3];
    const remainingToNext = nextLevelIndex !== null ? Math.max(0, nextTarget - completedCount) : 0;
    const levelPct = nextLevelIndex !== null
        ? Math.min(100, Math.round(((completedCount - currentFloor) / Math.max(nextTarget - currentFloor, 1)) * 100))
        : 100;

    // 依据真实数字动态拼装一句建议，确保文案与上方计数 100% 对齐
    const guidance = (() => {
        if (total === 0) return copy.guidanceEmpty;
        if (dueCount > 0 && topWeak) {
            return copy.guidanceDueWithTag
                .replace("{tag}", topWeak.name)
                .replace("{weakCount}", String(topWeak.weakCount || topWeak.count))
                .replace("{dueCount}", String(dueCount));
        }
        if (dueCount > 0) {
            return copy.guidanceDueOnly.replace("{dueCount}", String(dueCount));
        }
        if (todayCount > 0) {
            return copy.guidanceClearedWithToday.replace("{todayCount}", String(todayCount));
        }
        return copy.guidanceCleared;
    })();

    // SVG 环形进度几何参数
    const radius = 34;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (solidPct / 100) * circumference;

    // 决定唯一品牌橙红主按钮：有到期题优先「开始今日复习」，否则「一键生成今日巩固卷」，空库时「拍照录今日错题」
    const primaryMode: "review" | "exam" | "record" =
        total === 0 ? "record" : dueCount > 0 ? "review" : "exam";

    return (
        <Card className="overflow-hidden border border-border/80 bg-card shadow-apple">
            <CardContent className="grid gap-6 p-6 lg:grid-cols-12 lg:items-center">
                {/* 左侧：问题 ①「今天到期几道」+ 唯一主行动 */}
                <div className="space-y-4 lg:col-span-8">
                    <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-muted-foreground">
                        <span
                            className={`h-2 w-2 rounded-full ${
                                total === 0
                                    ? "bg-muted-foreground/50"
                                    : dueCount > 0
                                        ? "bg-[#D4922A]"
                                        : "bg-[#2E9E76]"
                            }`}
                        />
                        <span>{copy.dueEyebrow}</span>
                        <span className="text-border">·</span>
                        <span>{copy.syncedWithReview}</span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
                        {total === 0 ? (
                            <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-foreground sm:text-[32px]">
                                {copy.emptyHeadline}
                            </h1>
                        ) : (
                            <>
                                <div className="flex items-baseline gap-2">
                                    <span className="text-[48px] font-bold leading-none tabular-nums tracking-[-0.04em] text-foreground sm:text-[54px]">
                                        {dueCount}
                                    </span>
                                    <span className="text-[17px] font-semibold tracking-[-0.01em] text-foreground/85">
                                        {copy.dueUnit}
                                    </span>
                                </div>
                                {dueCount === 0 ? (
                                    <span
                                        className="aha-badge-pop inline-flex items-center gap-1 rounded-full bg-[#2E9E76]/12 px-2.5 py-1 text-[12px] font-semibold text-[#237A5B] dark:text-[#4CC496]"
                                        data-testid="aha-today-cleared-badge"
                                    >
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        {copy.clearedBadge}
                                    </span>
                                ) : null}
                                <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-1 text-[12px] font-medium tabular-nums text-muted-foreground">
                                    {todayCount > 0
                                        ? copy.todayAddedBadge.replace("{count}", String(todayCount))
                                        : copy.todayAddedZeroBadge}
                                </span>
                            </>
                        )}
                    </div>

                    <p className="max-w-2xl text-[14px] leading-relaxed text-muted-foreground">
                        {guidance}
                    </p>

                    {/* 严格色彩纪律：全屏仅此唯一主按钮使用品牌橙红 bg-primary */}
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        {primaryMode === "review" ? (
                            <Button
                                asChild
                                className="min-h-[44px] rounded-full px-5 text-[14px] font-semibold shadow-[0_4px_14px_rgba(238,90,42,0.24)]"
                            >
                                <Link href="/review" prefetch={true}>
                                    <CalendarCheck className="h-4 w-4" />
                                    {copy.startReviewCta.replace("{count}", String(dueCount))}
                                </Link>
                            </Button>
                        ) : primaryMode === "exam" ? (
                            <Button
                                onClick={onCreateTodayExam}
                                disabled={creatingTodayExam}
                                className="min-h-[44px] rounded-full px-5 text-[14px] font-semibold shadow-[0_4px_14px_rgba(238,90,42,0.24)]"
                            >
                                {creatingTodayExam ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                                {t.workbench.startTodayExam}
                            </Button>
                        ) : (
                            <Button
                                onClick={onToggleRecorder}
                                className="min-h-[44px] rounded-full px-5 text-[14px] font-semibold shadow-[0_4px_14px_rgba(238,90,42,0.24)]"
                            >
                                <Camera className="h-4 w-4" />
                                {recorderExpanded ? t.workbench.homeRecordCollapse : t.workbench.addTodayError}
                            </Button>
                        )}

                        {primaryMode === "review" && (
                            <Button
                                variant="secondary"
                                onClick={onCreateTodayExam}
                                disabled={creatingTodayExam || total === 0}
                                className="min-h-[44px] rounded-full border border-border/80 bg-secondary/75 px-4.5 text-[14px] font-medium text-foreground hover:bg-secondary"
                            >
                                {creatingTodayExam ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                                {t.workbench.startTodayExam}
                            </Button>
                        )}

                        {primaryMode !== "record" && (
                            <Button
                                variant="outline"
                                onClick={onToggleRecorder}
                                className="min-h-[44px] rounded-full border-border/85 bg-background/70 px-4.5 text-[14px] font-medium text-foreground hover:bg-secondary/60"
                            >
                                <Camera className="h-4 w-4" />
                                {recorderExpanded ? t.workbench.homeRecordCollapse : t.workbench.addTodayError}
                            </Button>
                        )}

                        {primaryMode === "exam" && (
                            <Button
                                variant="ghost"
                                asChild
                                className="min-h-[44px] rounded-full px-3.5 text-[13px] font-medium text-muted-foreground hover:text-foreground"
                            >
                                <Link href="/review" prefetch={true}>
                                    {t.workbench.viewDueReview}
                                </Link>
                            </Button>
                        )}
                    </div>
                </div>

                {/* 右侧：Apple Health 掌握环 + Duolingo 克制成长阶梯 */}
                <div className="flex flex-col gap-4 rounded-[18px] border border-border/70 bg-secondary/40 p-4 sm:flex-row sm:items-center lg:col-span-4 lg:flex-col lg:items-stretch">
                    <div className="flex items-center gap-4">
                        <div className="relative flex h-[84px] w-[84px] shrink-0 items-center justify-center">
                            <svg className="h-full w-full -rotate-90" viewBox="0 0 84 84" aria-hidden="true">
                                <circle
                                    cx="42"
                                    cy="42"
                                    r={radius}
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="7"
                                    className="text-border/80"
                                />
                                <circle
                                    cx="42"
                                    cy="42"
                                    r={radius}
                                    fill="none"
                                    stroke="#2E9E76"
                                    strokeWidth="7"
                                    strokeLinecap="round"
                                    strokeDasharray={circumference}
                                    strokeDashoffset={strokeDashoffset}
                                    className="transition-all duration-700"
                                />
                            </svg>
                            <span className="absolute text-[18px] font-bold tabular-nums tracking-tight text-foreground">
                                {solidPct}%
                            </span>
                        </div>
                        <div className="min-w-0 space-y-1">
                            <div className="text-[13px] font-semibold text-foreground">{copy.solidRingLabel}</div>
                            <div className="text-[12px] tabular-nums text-muted-foreground">
                                {copy.solidRingFraction
                                    .replace("{solid}", String(solidCount))
                                    .replace("{total}", String(total))}
                            </div>
                            <div className="text-[11px] text-muted-foreground/85">{copy.solidRingHint}</div>
                        </div>
                    </div>

                    <div className="space-y-2 border-t border-border/60 pt-3 sm:flex-1 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0 lg:border-l-0 lg:border-t lg:pl-0 lg:pt-3">
                        <div className="flex items-center justify-between gap-2 text-[12px]">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                                <Award className="h-3.5 w-3.5 text-[#2E9E76]" />
                                {levelLabel}
                            </span>
                            <span className="tabular-nums text-muted-foreground">
                                {nextLevelLabel
                                    ? `${completedCount} / ${nextTarget}`
                                    : copy.levelMaxShort}
                            </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-background/90">
                            <div
                                className="h-full rounded-full bg-[#2E9E76] transition-all duration-500"
                                style={{ width: `${Math.max(levelPct, completedCount > 0 ? 8 : 0)}%` }}
                            />
                        </div>
                        <p className="text-[11px] leading-snug text-muted-foreground">
                            {nextLevelLabel
                                ? copy.levelNextHint
                                    .replace("{remaining}", String(remainingToNext))
                                    .replace("{nextLevel}", nextLevelLabel)
                                : copy.levelMaxHint}
                        </p>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
