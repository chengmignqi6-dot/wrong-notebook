"use client";

import { useEffect, useState } from "react";
import { Award, Check, CheckCircle2, Copy, Flame, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTimeZone } from "@/contexts/TimeZoneContext";
import { useWorkbench, type WorkbenchSummaryData } from "@/contexts/WorkbenchContext";
import { apiClient } from "@/lib/api-client";
import { formatDateTime } from "@/lib/date-time";
import { toast } from "@/lib/feedback";
import {
    buildParentSummaryNote,
    evaluateMilestones,
    STREAK_MILESTONE_DAYS,
} from "@/lib/milestones";
import type { ActivityStatsData } from "@/types/api";

interface ParentSnapshotCardProps {
    summary: WorkbenchSummaryData;
    subjectId?: string;
}

/**
 * 值得家长截图的学情小结卡：
 * - 面向家长侧情绪动线：一眼看清连续学习天数、薄弱→精通突破与薄弱知识点 TOP 聚焦
 * - 视觉克制、纸感干净、自带日期与年级水印，适合手机/平板直接截屏留存或分享家人
 * - 仅在满 7 天 / 首个精通 / 今日清空三个里程碑节点使用 <= 300ms 轻落印徽记
 */
export function ParentSnapshotCard({ summary, subjectId }: ParentSnapshotCardProps) {
    const { language } = useLanguage();
    const { timeZone } = useTimeZone();
    const { currentGradeSemester, notebooks } = useWorkbench();
    const [activity, setActivity] = useState<ActivityStatsData | null>(null);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const url = subjectId
            ? `/api/stats/activity?subjectId=${encodeURIComponent(subjectId)}`
            : "/api/stats/activity";
        apiClient.get<ActivityStatsData>(url)
            .then((res) => {
                if (!cancelled) setActivity(res);
            })
            .catch(() => {
                if (!cancelled) setActivity(null);
            });
        return () => { cancelled = true; };
    }, [subjectId]);

    const isZh = language !== "en";
    const subjectName = subjectId
        ? notebooks.find((nb) => nb.id === subjectId)?.name
        : undefined;
    const scopeLabel = subjectName || (isZh ? "全部学科" : "All Subjects");
    const todayStr = formatDateTime(new Date(), "yyyy.MM.dd", timeZone);

    const currentStreak = activity?.currentStreak ?? 0;
    const totalActiveDays = activity?.totalActiveDays ?? 0;
    const masteryTotal = Math.max(
        summary.mastery.weak + summary.mastery.pass + summary.mastery.good + summary.mastery.mastered,
        1,
    );
    const solidCount = summary.mastery.good + summary.mastery.mastered;
    const solidPct = summary.totalMistakes > 0 ? Math.round((solidCount / masteryTotal) * 100) : 0;
    const topWeak = summary.topWeakTags[0];
    const weakTagCount = summary.topWeakTags.length;

    const milestones = evaluateMilestones({
        currentStreak,
        masteredCount: summary.mastery.mastered,
        totalMistakes: summary.totalMistakes,
        dueReviewCount: summary.dueReviewCount,
    });

    const summaryNote = buildParentSummaryNote({
        language: isZh ? "zh" : "en",
        currentStreak,
        masteredCount: summary.mastery.mastered,
        solidCount,
        totalMistakes: summary.totalMistakes,
        topWeakTagName: topWeak?.name,
        weakTagCount,
    });

    const handleCopyText = async () => {
        const lines = isZh
            ? [
                `【学情小结 · ${todayStr}】${currentGradeSemester ? ` ${currentGradeSemester}` : ""} · ${scopeLabel}`,
                `• 连续学习：${currentStreak} 天（累计活跃 ${totalActiveDays} 天）`,
                `• 错题掌握：已精通 ${summary.mastery.mastered} 道，已稳固 ${solidCount}/${summary.totalMistakes}（${solidPct}%）`,
                topWeak
                    ? `• 薄弱聚焦：共 ${weakTagCount} 个薄弱点，首要突破「${topWeak.name}」（${topWeak.weakCount || topWeak.count} 道）`
                    : `• 薄弱聚焦：当前无高发薄弱点`,
                `小结：${summaryNote}`,
            ]
            : [
                `[Study Summary · ${todayStr}]${currentGradeSemester ? ` ${currentGradeSemester}` : ""} · ${scopeLabel}`,
                `• Streak: ${currentStreak} day(s) (${totalActiveDays} active days total)`,
                `• Mastery: ${summary.mastery.mastered} mastered, ${solidCount}/${summary.totalMistakes} solid (${solidPct}%)`,
                topWeak
                    ? `• Top Focus: ${topWeak.name} (${weakTagCount} weak topic(s))`
                    : `• Top Focus: No weak topics remaining`,
                `Note: ${summaryNote}`,
            ];
        try {
            await navigator.clipboard.writeText(lines.join("\n"));
            setCopied(true);
            toast.success(isZh ? "已复制学情小结文字" : "Summary copied");
            window.setTimeout(() => setCopied(false), 1800);
        } catch {
            toast.error(isZh ? "复制失败，可直接截屏保存" : "Copy failed, please take a screenshot");
        }
    };

    return (
        <Card
            className="overflow-hidden rounded-[22px] border border-border/85 bg-gradient-to-br from-card via-card to-secondary/45 shadow-apple"
            data-testid="parent-snapshot-card"
        >
            <CardContent className="space-y-5 p-5 sm:p-6">
                {/* 顶眉：学情小结标题 + 年级/学科语境 + 日期水印与轻复制 */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[16px] font-bold tracking-[-0.02em] text-foreground">
                            {isZh ? "学情小结" : "Study Snapshot"}
                        </span>
                        {currentGradeSemester && (
                            <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-foreground/85">
                                {currentGradeSemester}
                            </span>
                        )}
                        <span className="rounded-full border border-border/75 bg-card/80 px-2.5 py-0.5 text-xs text-muted-foreground">
                            {scopeLabel}
                        </span>
                    </div>

                    <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-muted-foreground tabular-nums">
                            {todayStr}
                        </span>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => { void handleCopyText(); }}
                            className="h-7 rounded-full px-2.5 text-xs text-muted-foreground hover:text-foreground print:hidden"
                            aria-label={isZh ? "复制学情小结" : "Copy summary"}
                        >
                            {copied ? <Check className="h-3.5 w-3.5 text-[#2E9E76]" /> : <Copy className="h-3.5 w-3.5" />}
                            <span>{copied ? (isZh ? "已复制" : "Copied") : (isZh ? "复制" : "Copy")}</span>
                        </Button>
                    </div>
                </div>

                {/* 核心三格：家长最关心的三组真实趋势 */}
                <div className="grid gap-3 sm:grid-cols-3">
                    {/* 1. 连续学习天数（节点 ③：满 7 天徽记） */}
                    <div className="rounded-2xl border border-border/70 bg-card/90 p-4">
                        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                                <Flame className="h-3.5 w-3.5 text-primary" />
                                {isZh ? "连续学习" : "Study Streak"}
                            </span>
                            {milestones.streak7Reached && (
                                <span
                                    className="aha-badge-pop inline-flex items-center gap-1 rounded-full bg-[#2E9E76]/12 px-2 py-0.5 text-[11px] font-semibold text-[#237A5B] dark:text-[#4CC496]"
                                    data-testid="snapshot-streak-7"
                                >
                                    <Award className="h-3 w-3" />
                                    {isZh ? `满 ${STREAK_MILESTONE_DAYS} 天` : "7-day"}
                                </span>
                            )}
                        </div>
                        <div className="mt-2 flex items-baseline gap-1.5">
                            <span className="text-[30px] font-bold leading-none tabular-nums tracking-[-0.03em] text-foreground">
                                {currentStreak}
                            </span>
                            <span className="text-sm font-medium text-muted-foreground">
                                {isZh ? "天" : "days"}
                            </span>
                        </div>
                        <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                            {milestones.streak7Reached
                                ? (isZh ? `累计活跃 ${totalActiveDays} 天 · 节奏稳定` : `${totalActiveDays} active days total`)
                                : (isZh
                                    ? `距满 ${STREAK_MILESTONE_DAYS} 天还差 ${milestones.streakDaysRemaining} 天`
                                    : `${milestones.streakDaysRemaining} more day(s) to 7-day mark`)}
                        </p>
                    </div>

                    {/* 2. 从薄弱练到精通（节点 ②：首个精通印记） */}
                    <div className="rounded-2xl border border-border/70 bg-card/90 p-4">
                        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                                <Award className="h-3.5 w-3.5 text-[#2E9E76]" />
                                {isZh ? "已练至精通" : "Mastered"}
                            </span>
                            {milestones.firstMasteryReached && (
                                <span
                                    className="aha-badge-pop inline-flex items-center gap-1 rounded-full bg-[#2E9E76]/12 px-2 py-0.5 text-[11px] font-semibold text-[#237A5B] dark:text-[#4CC496]"
                                    data-testid="snapshot-first-mastery"
                                >
                                    <CheckCircle2 className="h-3 w-3" />
                                    {isZh ? "突破达成" : "Unlocked"}
                                </span>
                            )}
                        </div>
                        <div className="mt-2 flex items-baseline gap-1.5">
                            <span className="text-[30px] font-bold leading-none tabular-nums tracking-[-0.03em] text-foreground">
                                {summary.mastery.mastered}
                            </span>
                            <span className="text-sm font-medium text-muted-foreground">
                                {isZh ? "道" : "items"}
                            </span>
                        </div>
                        <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                            {isZh
                                ? `已稳固 ${solidCount} / ${summary.totalMistakes} 道（${solidPct}%）`
                                : `${solidCount} / ${summary.totalMistakes} solid (${solidPct}%)`}
                        </p>
                    </div>

                    {/* 3. 薄弱知识点 TOP 聚焦 */}
                    <div className="rounded-2xl border border-border/70 bg-card/90 p-4">
                        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                                <Target className="h-3.5 w-3.5 text-[#D4922A]" />
                                {isZh ? "薄弱点聚焦" : "Weak Spots"}
                            </span>
                            {summary.totalMistakes > 0 && weakTagCount === 0 && (
                                <span className="rounded-full bg-[#2E9E76]/12 px-2 py-0.5 text-[11px] font-semibold text-[#237A5B] dark:text-[#4CC496]">
                                    {isZh ? "已清零" : "Clear"}
                                </span>
                            )}
                        </div>
                        <div className="mt-2 flex items-baseline gap-1.5">
                            <span className="text-[30px] font-bold leading-none tabular-nums tracking-[-0.03em] text-foreground">
                                {weakTagCount}
                            </span>
                            <span className="text-sm font-medium text-muted-foreground">
                                {isZh ? "个待攻克" : "topics"}
                            </span>
                        </div>
                        <p className="mt-1.5 truncate text-xs text-muted-foreground" title={topWeak?.name}>
                            {topWeak
                                ? (isZh ? `首要：${topWeak.name}` : `Top: ${topWeak.name}`)
                                : (isZh ? "目前没有高发薄弱点" : "No concentrated weak topics")}
                        </p>
                    </div>
                </div>

                {/* 四级掌握细进度带 + 克制的一句话成长评语 */}
                <div className="space-y-3 rounded-2xl bg-secondary/45 px-4 py-3.5">
                    <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-background/80 p-[1px]">
                        {summary.mastery.weak > 0 && (
                            <div
                                className="h-full rounded-full"
                                style={{ width: `${(summary.mastery.weak / masteryTotal) * 100}%`, backgroundColor: "var(--mastery-weak)" }}
                            />
                        )}
                        {summary.mastery.pass > 0 && (
                            <div
                                className="h-full rounded-full"
                                style={{ width: `${(summary.mastery.pass / masteryTotal) * 100}%`, backgroundColor: "var(--mastery-pass)" }}
                            />
                        )}
                        {summary.mastery.good > 0 && (
                            <div
                                className="h-full rounded-full"
                                style={{ width: `${(summary.mastery.good / masteryTotal) * 100}%`, backgroundColor: "var(--mastery-good)" }}
                            />
                        )}
                        {summary.mastery.mastered > 0 && (
                            <div
                                className="h-full rounded-full"
                                style={{ width: `${(summary.mastery.mastered / masteryTotal) * 100}%`, backgroundColor: "var(--mastery-mastered)" }}
                            />
                        )}
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-[14px] leading-relaxed text-foreground/90">
                            {summaryNote}
                        </p>
                        {milestones.todayReviewCleared && (
                            <span
                                className="aha-badge-pop inline-flex w-fit shrink-0 items-center gap-1 rounded-full bg-[#2E9E76]/12 px-2.5 py-0.5 text-xs font-semibold text-[#237A5B] dark:text-[#4CC496]"
                                data-testid="snapshot-today-cleared"
                            >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {isZh ? "今日复习已清空" : "Today cleared"}
                            </span>
                        )}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
