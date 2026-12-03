"use client";

import { Suspense, useCallback, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePageTitle } from "@/lib/page-title";
import { WrongAnswerStats } from "@/components/stats/wrong-answer-stats";
import { PracticeStats } from "@/components/stats/practice-stats";
import { ActivityHeatmap } from "@/components/stats/activity-heatmap";
import { RepeatedMistakesCard } from "@/components/stats/repeated-mistakes-card";
import { LearningPortrait } from "@/components/stats/learning-portrait";
import { QingdaoCurriculumPanel } from "@/components/stats/qingdao-curriculum-panel";
import { TagManagement } from "@/components/tags/tag-management";
import { StatsFilterBar } from "@/components/stats/stats-filter-bar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui/page-header";
import { TrendingUp, Activity, Tags, Target, BookMarked } from "lucide-react";
import { parseStatsRange } from "@/lib/stats/stats-range-core";
import type { StatsRange } from "@/lib/stats/stats-range-core";

const STATS_TABS = ["portrait", "wrong", "practice", "curriculum", "tags"] as const;
type StatsTab = typeof STATS_TABS[number];

function isStatsTab(value: string | null): value is StatsTab {
    return STATS_TABS.includes(value as StatsTab);
}

/** 统计中心 Tab，当前 Tab/时间范围/学科即时更新本地状态并静默同步到 URL，避免 RSC 往返卡顿 */
function StatsTabs() {
    const { t } = useLanguage();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const initialTabParam = searchParams.get("tab");
    const normalizedInitialTab = initialTabParam === "tag-stats" ? "tags" : initialTabParam;
    const [tab, setTab] = useState<StatsTab>(isStatsTab(normalizedInitialTab) ? normalizedInitialTab : "portrait");
    const [range, setRange] = useState<StatsRange>(() => parseStatsRange(searchParams.get("range")));
    const [subjectParam, setSubjectParam] = useState<string>(() => searchParams.get("subject") ?? "");

    const syncUrl = useCallback((nextTab: StatsTab, nextRange: StatsRange, nextSubject: string) => {
        if (typeof window === "undefined") return;
        const params = new URLSearchParams();
        if (nextTab !== "portrait") params.set("tab", nextTab);
        if (nextRange !== "30d") params.set("range", nextRange);
        if (nextSubject) params.set("subject", nextSubject);
        const query = params.toString();
        window.history.replaceState(null, "", query ? `${pathname}?${query}` : pathname);
    }, [pathname]);

    const handleTabChange = (value: string) => {
        if (!isStatsTab(value)) return;
        setTab(value);
        syncUrl(value, range, subjectParam);
    };

    const handleRangeChange = (next: StatsRange) => {
        setRange(next);
        syncUrl(tab, next, subjectParam);
    };

    const handleSubjectChange = (next: string) => {
        setSubjectParam(next);
        syncUrl(tab, range, next);
    };

    const buildUrl = (base: string) => {
        const params = new URLSearchParams();
        if (range !== '30d') params.set("range", range);
        if (subjectParam) params.set("subjectId", subjectParam);
        const qs = params.toString();
        return qs ? `${base}?${qs}` : base;
    };

    return (
        <Tabs value={tab} onValueChange={handleTabChange} className="w-full">
            <TabsList className="mb-4 flex h-auto w-full flex-wrap gap-1 sm:inline-flex sm:h-10.5 sm:w-auto">
                <TabsTrigger value="portrait" className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                    <Target className="h-4 w-4 shrink-0" />
                    {t.workbench.statsTabs.portrait}
                </TabsTrigger>
                <TabsTrigger value="wrong" className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                    <Activity className="h-4 w-4 shrink-0" />
                    {t.wrongAnswerStats?.title || "Wrong Answer Stats"}
                </TabsTrigger>
                <TabsTrigger value="practice" className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                    <TrendingUp className="h-4 w-4 shrink-0" />
                    {t.stats?.title || "Practice Stats"}
                </TabsTrigger>
                <TabsTrigger value="curriculum" className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                    <BookMarked className="h-4 w-4 shrink-0" />
                    {t.workbench.statsTabs.curriculum}
                </TabsTrigger>
                <TabsTrigger value="tags" className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                    <Tags className="h-4 w-4 shrink-0" />
                    {t.stats?.tagManagement || "Knowledge Points"}
                </TabsTrigger>
            </TabsList>

            {tab !== "tags" && tab !== "curriculum" && (
                <StatsFilterBar
                    range={range}
                    subject={subjectParam}
                    showRange={tab !== "portrait"}
                    onRangeChange={handleRangeChange}
                    onSubjectChange={handleSubjectChange}
                />
            )}

            <TabsContent value="portrait" className="space-y-4">
                <LearningPortrait subjectId={subjectParam || undefined} />
            </TabsContent>
            <TabsContent value="wrong" className="space-y-4">
                <WrongAnswerStats
                    url={buildUrl("/api/analytics")}
                    weakTagsUrl={buildUrl("/api/stats/weak-tags")}
                    subjectId={subjectParam || undefined}
                />
            </TabsContent>
            <TabsContent value="practice" className="space-y-4">
                {/* 学习日历只受学科筛选影响；与练习统计并列，练习统计为空时也显示（录入错题也算活动） */}
                <ActivityHeatmap url={subjectParam ? `/api/stats/activity?subjectId=${encodeURIComponent(subjectParam)}` : "/api/stats/activity"} />
                <PracticeStats url={buildUrl("/api/stats/practice")} />
                {/* 反复错题目榜：练习统计为空时也照常显示 */}
                <RepeatedMistakesCard url={buildUrl("/api/stats/repeated-mistakes")} />
            </TabsContent>
            <TabsContent value="curriculum" className="space-y-4">
                <QingdaoCurriculumPanel />
            </TabsContent>
            <TabsContent value="tags" className="space-y-4">
                <TagManagement />
            </TabsContent>
        </Tabs>
    );
}

export default function StatsPage() {
    const { t } = useLanguage();
    usePageTitle(t.stats.headerTitle);

    return (
        <main className="mx-auto max-w-7xl space-y-6 px-4 py-5 md:px-6 md:py-7 lg:px-8">
            <PageHeader
                title={t.stats?.headerTitle || "Statistics Center"}
                description={t.stats?.headerDesc || "View your learning progress, data analysis and knowledge points"}
            />
            <Suspense fallback={null}>
                <StatsTabs />
            </Suspense>
        </main>
    );
}
