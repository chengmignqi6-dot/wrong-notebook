"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useTimeZone } from "@/contexts/TimeZoneContext";
import { apiClient } from "@/lib/api-client";
import { frontendLogger } from "@/lib/frontend-logger";
import {
    computeEnrollmentFromGradeSemester,
    getNextGradePromotion,
    resolveStageAndLevel,
    type EducationStageKey,
    type NextGradePromotion,
} from "@/lib/grade-calculator";
import { getFixedQuestionGrade } from "@/lib/question/question-grade";
import type { ErrorCauseKey, MasteryBuckets, WorkbenchTipItem } from "@/lib/workbench/causes";
import type { Notebook } from "@/types/api";

export interface CachedUserProfile {
    name?: string | null;
    email?: string | null;
    educationStage?: string | null;
    enrollmentYear?: number | null;
    gradeRecognitionMode?: string;
    fixedGradeSemester?: string | null;
}

export interface WorkbenchNotebookSummary {
    id: string;
    name: string;
    stage: string;
    subjectKey: string | null;
    tagSet: string;
    _count: { errorItems: number };
}

export interface WorkbenchSummaryData {
    notebooks: WorkbenchNotebookSummary[];
    totalMistakes: number;
    todayMistakes: number;
    dueReviewCount: number;
    examCount: number;
    practiceRecordCount: number;
    levelIndex: 0 | 1 | 2 | 3;
    mastery: MasteryBuckets;
    causes: Record<ErrorCauseKey, number>;
    topWeakTags: Array<{ name: string; count: number; weakCount: number }>;
    recentTips: string[];
    /** 结构化防错经验清单（含 errorItemId、知识点标签与提炼后的可执行防错动作） */
    recentTipItems?: WorkbenchTipItem[];
}

interface WorkbenchContextValue {
    user: CachedUserProfile | null;
    userLoaded: boolean;
    /** 孩子当前有效年级学期（如「三年级上」），按时间自动推演寒暑假升级 */
    currentGradeSemester: string | null;
    currentStage: EducationStageKey | null;
    autoPromote: boolean;
    nextPromotion: NextGradePromotion | null;
    notebooks: Notebook[];
    notebooksLoaded: boolean;
    selectedSubjectId: string;
    setSelectedSubjectId: (id: string) => void;
    getCachedSummary: (subjectId: string) => WorkbenchSummaryData | null;
    fetchWorkbenchSummary: (subjectId: string, options?: { force?: boolean }) => Promise<WorkbenchSummaryData | null>;
    refreshUser: () => Promise<CachedUserProfile | null>;
    refreshNotebooks: () => Promise<Notebook[]>;
    setChildGrade: (gradeSemester: string) => Promise<{ gradeSemester: string; autoPromote: boolean; nextPromotion: NextGradePromotion | null } | null>;
    invalidateWorkbench: () => void;
}

const WorkbenchContext = createContext<WorkbenchContextValue | null>(null);

export function WorkbenchProvider({ children }: { children: React.ReactNode }) {
    const { status } = useSession();
    const { timeZone } = useTimeZone();
    const [user, setUser] = useState<CachedUserProfile | null>(null);
    const [userLoaded, setUserLoaded] = useState(false);
    const [notebooks, setNotebooks] = useState<Notebook[]>([]);
    const [notebooksLoaded, setNotebooksLoaded] = useState(false);
    const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
    const [summaryCache, setSummaryCache] = useState<Record<string, WorkbenchSummaryData>>({});
    const summaryCacheRef = useRef<Record<string, WorkbenchSummaryData>>({});

    const refreshUser = useCallback(async () => {
        try {
            const profile = await apiClient.get<CachedUserProfile>("/api/user");
            setUser(profile);
            setUserLoaded(true);
            return profile;
        } catch (error) {
            frontendLogger.error("[WorkbenchContext]", "Failed to load user profile", { error });
            setUserLoaded(true);
            return null;
        }
    }, []);

    const refreshNotebooks = useCallback(async () => {
        try {
            const list = await apiClient.get<Notebook[]>("/api/notebooks");
            setNotebooks(list);
            setNotebooksLoaded(true);
            return list;
        } catch (error) {
            frontendLogger.error("[WorkbenchContext]", "Failed to load notebooks", { error });
            setNotebooksLoaded(true);
            return [];
        }
    }, []);

    const fetchWorkbenchSummary = useCallback(async (subjectId: string, options?: { force?: boolean }) => {
        const key = subjectId || "__all__";
        if (!options?.force && summaryCacheRef.current[key]) {
            // 立即返回缓存，同时静默在后台拉取最新数据实现零延迟切换
            const query = subjectId ? `?subjectId=${encodeURIComponent(subjectId)}` : "";
            void apiClient.get<WorkbenchSummaryData>(`/api/workbench${query}`)
                .then((fresh) => {
                    summaryCacheRef.current[key] = fresh;
                    setSummaryCache((prev) => ({ ...prev, [key]: fresh }));
                })
                .catch(() => {});
            return summaryCacheRef.current[key];
        }
        try {
            const query = subjectId ? `?subjectId=${encodeURIComponent(subjectId)}` : "";
            const fresh = await apiClient.get<WorkbenchSummaryData>(`/api/workbench${query}`);
            summaryCacheRef.current[key] = fresh;
            setSummaryCache((prev) => ({ ...prev, [key]: fresh }));
            return fresh;
        } catch (error) {
            frontendLogger.error("[WorkbenchContext]", "Failed to load workbench summary", { error });
            return summaryCacheRef.current[key] ?? null;
        }
    }, []);

    const invalidateWorkbench = useCallback(() => {
        summaryCacheRef.current = {};
        setSummaryCache({});
    }, []);

    // 登录后预热全局用户资料与错题本列表，消除路由切换白屏等待
    useEffect(() => {
        if (status !== "authenticated") {
            if (status === "unauthenticated") {
                // eslint-disable-next-line react-hooks/set-state-in-effect -- 退出登录时重置全局缓存
                setUser(null);
                setUserLoaded(false);
                setNotebooks([]);
                setNotebooksLoaded(false);
                summaryCacheRef.current = {};
                setSummaryCache({});
            }
            return;
        }
        void refreshUser();
        void refreshNotebooks();
        void fetchWorkbenchSummary("");
    }, [status, refreshUser, refreshNotebooks, fetchWorkbenchSummary]);

    const setChildGrade = useCallback(async (gradeSemester: string) => {
        const resolved = computeEnrollmentFromGradeSemester(gradeSemester, new Date(), timeZone);
        if (!resolved) return null;

        const updated = await apiClient.patch<CachedUserProfile>("/api/user", {
            educationStage: resolved.educationStage,
            enrollmentYear: resolved.enrollmentYear,
            gradeRecognitionMode: "fixed",
            fixedGradeSemester: resolved.fixedGradeSemester,
        });
        setUser(updated);
        setUserLoaded(true);
        const nextPromotion = resolved.autoPromote
            ? getNextGradePromotion(resolved.educationStage, resolved.enrollmentYear, new Date(), timeZone)
            : null;
        return {
            gradeSemester: gradeSemester.trim(),
            autoPromote: resolved.autoPromote,
            nextPromotion,
        };
    }, [timeZone]);

    const derived = useMemo(() => {
        if (!user) {
            return {
                currentGradeSemester: null as string | null,
                currentStage: null as EducationStageKey | null,
                autoPromote: false,
                nextPromotion: null as NextGradePromotion | null,
            };
        }
        // 即使用户历史上切过 ai 模式，只要有学段+入学年份，也优先算出孩子当前在读年级供首页与录题上下文展示
        const gradeSemester = getFixedQuestionGrade({
            ...user,
            gradeRecognitionMode: "fixed",
        }, timeZone);
        const autoPromote = Boolean(user.educationStage && user.enrollmentYear && !user.fixedGradeSemester);
        const resolved = gradeSemester ? resolveStageAndLevel(gradeSemester) : null;
        const currentStage = (resolved?.educationStage ?? (user.educationStage as EducationStageKey | null)) || null;
        const nextPromotion = autoPromote && user.educationStage && user.enrollmentYear
            ? getNextGradePromotion(user.educationStage, user.enrollmentYear, new Date(), timeZone)
            : null;

        return { currentGradeSemester: gradeSemester, currentStage, autoPromote, nextPromotion };
    }, [user, timeZone]);

    const getCachedSummary = useCallback((subjectId: string) => {
        const key = subjectId || "__all__";
        return summaryCache[key] ?? null;
    }, [summaryCache]);

    const value = useMemo<WorkbenchContextValue>(() => ({
        user,
        userLoaded,
        currentGradeSemester: derived.currentGradeSemester,
        currentStage: derived.currentStage,
        autoPromote: derived.autoPromote,
        nextPromotion: derived.nextPromotion,
        notebooks,
        notebooksLoaded,
        selectedSubjectId,
        setSelectedSubjectId,
        getCachedSummary,
        fetchWorkbenchSummary,
        refreshUser,
        refreshNotebooks,
        setChildGrade,
        invalidateWorkbench,
    }), [
        user,
        userLoaded,
        derived,
        notebooks,
        notebooksLoaded,
        selectedSubjectId,
        getCachedSummary,
        fetchWorkbenchSummary,
        refreshUser,
        refreshNotebooks,
        setChildGrade,
        invalidateWorkbench,
    ]);

    return <WorkbenchContext.Provider value={value}>{children}</WorkbenchContext.Provider>;
}

export function useWorkbench(): WorkbenchContextValue {
    const ctx = useContext(WorkbenchContext);
    if (!ctx) {
        throw new Error("useWorkbench must be used within WorkbenchProvider");
    }
    return ctx;
}
