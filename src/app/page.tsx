"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChildGradePicker } from "@/components/workbench/child-grade-picker";
import { HomeRecorderCard } from "@/components/workbench/home-recorder-card";
import { TodayFocusCard } from "@/components/workbench/today-focus-card";
import { TodayHeroCard } from "@/components/workbench/today-hero-card";
import { TodayImpactCard } from "@/components/workbench/today-impact-card";
import { PageLoading } from "@/components/ui/page-loading";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTimeZone } from "@/contexts/TimeZoneContext";
import { useWorkbench, type WorkbenchSummaryData } from "@/contexts/WorkbenchContext";
import { apiClient } from "@/lib/api-client";
import { getApiErrorMessage } from "@/lib/error-message";
import { toast } from "@/lib/feedback";
import { usePageTitle } from "@/lib/page-title";

const EMPTY_SUMMARY: WorkbenchSummaryData = {
    notebooks: [],
    totalMistakes: 0,
    todayMistakes: 0,
    dueReviewCount: 0,
    examCount: 0,
    practiceRecordCount: 0,
    levelIndex: 0,
    mastery: { weak: 0, pass: 0, good: 0, mastered: 0 },
    causes: { calculation: 0, reading: 0, method: 0, knowledge: 0 },
    topWeakTags: [],
    recentTips: [],
    recentTipItems: [],
};

/** 结合应用时区生成「日期 + 温和时段问候」（Apple Health 式简洁顶栏锚点） */
function formatTodayHeading(language: "zh" | "en", timeZone: string): string {
    try {
        const now = new Date();
        const locale = language === "zh" ? "zh-CN" : "en-US";
        const datePart = new Intl.DateTimeFormat(locale, {
            timeZone,
            month: "short",
            day: "numeric",
            weekday: "short",
        }).format(now);
        const hourStr = new Intl.DateTimeFormat("en-US", {
            timeZone,
            hour: "numeric",
            hour12: false,
        }).format(now);
        const hour = Number(hourStr);
        if (language === "zh") {
            const greeting = hour < 12 ? "早上好" : hour < 18 ? "下午好" : "晚上好";
            return `${datePart} · ${greeting}`;
        }
        const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
        return `${datePart} · ${greeting}`;
    } catch {
        return "";
    }
}

function WorkbenchHomeContent() {
    const { t, language } = useLanguage();
    const { timeZone } = useTimeZone();
    const router = useRouter();
    const searchParams = useSearchParams();
    usePageTitle(t.workbench.title);

    const {
        selectedSubjectId,
        setSelectedSubjectId,
        getCachedSummary,
        fetchWorkbenchSummary,
        refreshNotebooks,
        invalidateWorkbench,
    } = useWorkbench();

    const legacyNotebookParam = searchParams.get("notebook");
    const [recorderExpanded, setRecorderExpanded] = useState(Boolean(legacyNotebookParam));
    const [loading, setLoading] = useState(() => !getCachedSummary(selectedSubjectId));
    const [creatingTodayExam, setCreatingTodayExam] = useState(false);

    // 兼容旧链接 /?notebook=xxx：直接在首页切换至该科目并展开嵌入式录题区
    useEffect(() => {
        if (legacyNotebookParam) {
            setSelectedSubjectId(legacyNotebookParam);
        }
    }, [legacyNotebookParam, setSelectedSubjectId]);

    const loadSummary = useCallback(async (subjectId: string, force = false) => {
        if (!getCachedSummary(subjectId)) {
            setLoading(true);
        }
        try {
            await fetchWorkbenchSummary(subjectId, { force });
        } finally {
            setLoading(false);
        }
    }, [fetchWorkbenchSummary, getCachedSummary]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- 进入首页或切换科目时秒读缓存并静默刷新
        void loadSummary(selectedSubjectId);
    }, [selectedSubjectId, loadSummary]);

    const handleRecorded = useCallback(() => {
        invalidateWorkbench();
        void refreshNotebooks();
        void loadSummary(selectedSubjectId, true);
    }, [invalidateWorkbench, refreshNotebooks, loadSummary, selectedSubjectId]);

    const handleToggleRecorder = () => {
        setRecorderExpanded((prev) => {
            const next = !prev;
            if (next) {
                window.setTimeout(() => {
                    document.getElementById("home-recorder")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }, 60);
            }
            return next;
        });
    };

    const cached = getCachedSummary(selectedSubjectId);
    const summary = cached ?? EMPTY_SUMMARY;

    const handleQuickTodayExam = async () => {
        setCreatingTodayExam(true);
        try {
            const hasToday = summary.todayMistakes > 0;
            const paper = await apiClient.post<{ id: string }>("/api/exams", {
                ...(selectedSubjectId ? { subjectIds: [selectedSubjectId] } : {}),
                dateRange: hasToday ? "today" : "last7days",
                scope: "all",
                count: 10,
                mode: "generate",
                difficulty: "medium",
                language,
            });
            router.push(`/exams/${paper.id}`);
        } catch (error) {
            const msg = getApiErrorMessage(error);
            toast.error(msg === "NO_SOURCE_ITEMS" ? t.exam.noSource : (msg || t.common.error));
        } finally {
            setCreatingTodayExam(false);
        }
    };

    if (loading && !cached) {
        return <PageLoading label={t.common.loading} />;
    }

    const todayHeading = formatTodayHeading(language, timeZone);

    return (
        <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 md:px-6 md:py-7 lg:px-8">
            {/* 顶部轻语境条：今日日期问候 + 学科胶囊 + 全站唯一孩子年级设置 */}
            <header className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3.5">
                    {todayHeading && (
                        <span className="shrink-0 text-[13px] font-medium text-muted-foreground">
                            {todayHeading}
                        </span>
                    )}
                    <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-border/80 bg-card/90 p-1 shadow-apple">
                        <button
                            type="button"
                            onClick={() => setSelectedSubjectId("")}
                            className={`min-h-[34px] shrink-0 rounded-full px-3.5 py-1 text-[13px] transition-all duration-150 ${
                                selectedSubjectId === ""
                                    ? "bg-foreground font-semibold text-background shadow-xs"
                                    : "font-medium text-muted-foreground hover:text-foreground"
                            }`}
                        >
                            {t.workbench.allSubjects}
                        </button>
                        {summary.notebooks.map((nb) => (
                            <button
                                key={nb.id}
                                type="button"
                                onClick={() => setSelectedSubjectId(nb.id)}
                                className={`min-h-[34px] shrink-0 rounded-full px-3.5 py-1 text-[13px] transition-all duration-150 ${
                                    selectedSubjectId === nb.id
                                        ? "bg-foreground font-semibold text-background shadow-xs"
                                        : "font-medium text-muted-foreground hover:text-foreground"
                                }`}
                            >
                                {nb.name}
                                <span className="ml-1.5 tabular-nums opacity-65">{nb._count.errorItems}</span>
                            </button>
                        ))}
                    </div>
                </div>

                <div className="shrink-0">
                    <ChildGradePicker />
                </div>
            </header>

            {/* 问题 ①：今天到期几道？ + 唯一品牌橙红主行动 + 掌握环与成长阶梯 */}
            <TodayHeroCard
                summary={summary}
                recorderExpanded={recorderExpanded}
                creatingTodayExam={creatingTodayExam}
                onCreateTodayExam={handleQuickTodayExam}
                onToggleRecorder={handleToggleRecorder}
            />

            {/* 首页内置快捷录题面板（默认折叠零占位，点击拍照录错题原地展开） */}
            <HomeRecorderCard
                expanded={recorderExpanded}
                onExpandedChange={setRecorderExpanded}
                preferredNotebookId={selectedSubjectId || undefined}
                onRecorded={handleRecorded}
            />

            {/* 首屏下半区黄金双栏：左回答问题 ②「先练哪个知识点」，右回答问题 ③「练完有什么变化」 */}
            <div className="grid gap-5 md:grid-cols-12">
                <div className="md:col-span-7">
                    <TodayFocusCard summary={summary} selectedSubjectId={selectedSubjectId} />
                </div>
                <div className="md:col-span-5">
                    <TodayImpactCard summary={summary} />
                </div>
            </div>
        </main>
    );
}

export default function Home() {
    return (
        <Suspense fallback={<PageLoading />}>
            <WorkbenchHomeContent />
        </Suspense>
    );
}
