"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, ChevronUp, Lightbulb, Target } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { QuestionSummary } from "@/components/error-list/question-summary";
import { ParentSnapshotCard } from "@/components/stats/parent-snapshot-card";
import { PageLoading } from "@/components/ui/page-loading";
import { useLanguage } from "@/contexts/LanguageContext";
import { useWorkbench, type WorkbenchSummaryData } from "@/contexts/WorkbenchContext";
import {
    classifyErrorCause,
    extractPreventionAction,
    type ErrorCauseKey,
    type WorkbenchTipItem,
} from "@/lib/workbench/causes";

interface LearningPortraitProps {
    subjectId?: string;
}

const CAUSE_PRESCRIPTIONS: Record<ErrorCauseKey, { zh: string; en: string }> = {
    calculation: {
        zh: "优先抓竖式数位对齐、进退位标记和口算验算，不必盲目刷难题。",
        en: "Focus on column alignment, carry marks, and quick verification rather than harder problems.",
    },
    reading: {
        zh: "要求孩子读题时圈出单位、关键字与「求什么」，先说题意再动笔。",
        en: "Have the child underline units and key conditions before solving.",
    },
    method: {
        zh: "先回看同类型例题的解题套路，用「举一反三」做 2~3 道同类变式题。",
        en: "Review a worked example first, then try 2–3 similar variants.",
    },
    knowledge: {
        zh: "先回课本把概念/公式讲透，再挑基础题巩固，别直接上综合卷。",
        en: "Revisit the textbook concept before attempting mixed drills.",
    },
};

/** 学情画像：家长可截图小结卡 + 掌握度四级刻度 + 四大错因处方 + 可展开防错经验清单 */
export function LearningPortrait({ subjectId }: LearningPortraitProps) {
    const { t, language } = useLanguage();
    const { getCachedSummary, fetchWorkbenchSummary, notebooks } = useWorkbench();
    const key = subjectId || "";
    const [data, setData] = useState<WorkbenchSummaryData | null>(() => getCachedSummary(key));
    const [expandedTips, setExpandedTips] = useState<Record<number, boolean>>({});

    useEffect(() => {
        const cached = getCachedSummary(key);
        if (cached) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- 秒读全局缓存，避免切到学情页出现白屏加载圈
            setData(cached);
        }
        void fetchWorkbenchSummary(key).then((fresh) => {
            if (fresh) setData(fresh);
        });
    }, [key, getCachedSummary, fetchWorkbenchSummary]);

    if (!data) return <PageLoading label={t.common.loading} />;

    const masteryTotal = Math.max(
        data.mastery.weak + data.mastery.pass + data.mastery.good + data.mastery.mastered,
        1,
    );
    const causeEntries: Array<{ key: ErrorCauseKey; label: string; count: number; color: string }> = [
        { key: "calculation", label: t.workbench.causes.calculation, count: data.causes.calculation, color: "bg-[#EE5A2A]" },
        { key: "reading", label: t.workbench.causes.reading, count: data.causes.reading, color: "bg-[#F2B23C]" },
        { key: "method", label: t.workbench.causes.method, count: data.causes.method, color: "bg-[#6FA3C2]" },
        { key: "knowledge", label: t.workbench.causes.knowledge, count: data.causes.knowledge, color: "bg-[#D2543B]" },
    ];
    const maxCause = Math.max(...causeEntries.map((c) => c.count), 1);
    const totalCauses = causeEntries.reduce((sum, c) => sum + c.count, 0);
    const dominantCause = totalCauses > 0
        ? [...causeEntries].sort((a, b) => b.count - a.count)[0]
        : null;
    const dominantPct = dominantCause && totalCauses > 0
        ? Math.round((dominantCause.count / totalCauses) * 100)
        : 0;
    const isZh = language !== "en";
    const targetNotebookId = subjectId || notebooks.find((nb) => (nb._count?.errorItems || 0) > 0)?.id || notebooks[0]?.id;
    const topWeakTag = data.topWeakTags[0];
    const practiceWeakHref = targetNotebookId && topWeakTag
        ? `/notebooks/${targetNotebookId}?tag=${encodeURIComponent(topWeakTag.name)}`
        : "/review";

    const toggleTip = (idx: number) => {
        setExpandedTips((prev) => ({ ...prev, [idx]: !prev[idx] }));
    };

    // 优先使用接口返回的结构化防错经验（含 errorItemId 与知识点标签）；旧数据或测试兜底时本地提炼
    const tipItems: Array<Omit<WorkbenchTipItem, "errorItemId"> & { errorItemId: string | null }> =
        data.recentTipItems && data.recentTipItems.length > 0
            ? data.recentTipItems
            : data.recentTips.map((raw) => {
                const cause = classifyErrorCause({ mistakeAnalysis: raw });
                return {
                    errorItemId: null,
                    action: extractPreventionAction(raw, cause, topWeakTag?.name),
                    detail: raw,
                    cause,
                    subjectId: targetNotebookId ?? null,
                    tags: [],
                    shortId: null,
                };
            });

    return (
        <div className="space-y-4">
            {/* 值得家长截图的学情小结卡：汇总连续学习天数、精通突破与薄弱点聚焦 */}
            <ParentSnapshotCard summary={data} subjectId={subjectId} />

            <Card className="shadow-xs">
                <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-base">
                        <Target className="h-4 w-4 text-primary" />
                        {t.workbench.masteryTitle}
                    </CardTitle>
                    <CardDescription>{t.workbench.masteryDesc}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                    <div className="flex h-3.5 gap-0.5 overflow-hidden rounded-full bg-muted p-[1px]">
                        {data.mastery.weak > 0 && <div className="h-full rounded-full" style={{ width: `${(data.mastery.weak / masteryTotal) * 100}%`, backgroundColor: "var(--mastery-weak)" }} />}
                        {data.mastery.pass > 0 && <div className="h-full rounded-full" style={{ width: `${(data.mastery.pass / masteryTotal) * 100}%`, backgroundColor: "var(--mastery-pass)" }} />}
                        {data.mastery.good > 0 && <div className="h-full rounded-full" style={{ width: `${(data.mastery.good / masteryTotal) * 100}%`, backgroundColor: "var(--mastery-good)" }} />}
                        {data.mastery.mastered > 0 && <div className="h-full rounded-full" style={{ width: `${(data.mastery.mastered / masteryTotal) * 100}%`, backgroundColor: "var(--mastery-mastered)" }} />}
                    </div>
                    <div className="flex flex-wrap gap-5 text-xs text-muted-foreground tabular-nums">
                        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[var(--mastery-weak)]" />{t.workbench.masteryLevels.weak} <b className="text-foreground">{data.mastery.weak}</b></span>
                        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[var(--mastery-pass)]" />{t.workbench.masteryLevels.pass} <b className="text-foreground">{data.mastery.pass}</b></span>
                        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[var(--mastery-good)]" />{t.workbench.masteryLevels.good} <b className="text-foreground">{data.mastery.good}</b></span>
                        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[var(--mastery-mastered)]" />{t.workbench.masteryLevels.mastered} <b className="text-foreground">{data.mastery.mastered}</b></span>
                    </div>
                </CardContent>
            </Card>

            <div className="grid gap-4 md:grid-cols-2">
                <Card className="shadow-xs">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base">{t.workbench.causesTitle}</CardTitle>
                        <CardDescription>{t.workbench.causesDesc}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3.5">
                        {dominantCause && dominantCause.count > 0 && (
                            <div className="rounded-xl bg-secondary/55 px-3.5 py-2.5 text-[13px] leading-relaxed text-foreground/90" data-testid="cause-prescription">
                                <span className="font-semibold text-foreground">
                                    {isZh
                                        ? `主因聚焦：${dominantPct}% 属「${dominantCause.label}」`
                                        : `Primary cause: ${dominantPct}% ${dominantCause.label}`}
                                </span>
                                <span className="text-muted-foreground">
                                    {" · "}
                                    {isZh ? CAUSE_PRESCRIPTIONS[dominantCause.key].zh : CAUSE_PRESCRIPTIONS[dominantCause.key].en}
                                </span>
                            </div>
                        )}
                        {causeEntries.map((entry) => (
                            <div key={entry.key} className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-medium text-foreground">{entry.label}</span>
                                    <span className="text-muted-foreground tabular-nums">
                                        {entry.count}
                                        {totalCauses > 0 ? ` (${Math.round((entry.count / totalCauses) * 100)}%)` : ""}
                                    </span>
                                </div>
                                <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                                    <div
                                        className={`h-full rounded-full transition-all duration-300 ${entry.color}`}
                                        style={{ width: entry.count > 0 ? `${Math.max((entry.count / maxCause) * 100, 6)}%` : "0%" }}
                                    />
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader className="pb-3">
                        <div className="flex items-center justify-between gap-2">
                            <CardTitle className="flex items-center gap-2 text-base">
                                <Lightbulb className="h-4 w-4 text-primary" />
                                {t.workbench.tipsTitle}
                            </CardTitle>
                            {tipItems.length > 0 && (
                                <Link
                                    href={practiceWeakHref}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                >
                                    <span>{isZh ? "去练薄弱题" : "Practice weak"}</span>
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                </Link>
                            )}
                        </div>
                    </CardHeader>
                    <CardContent>
                        {tipItems.length === 0 ? (
                            <div className="flex items-center gap-2.5 rounded-xl bg-secondary/45 px-4 py-3 text-sm text-muted-foreground">
                                <Lightbulb className="h-4 w-4 shrink-0 text-muted-foreground/80" />
                                <span>{t.workbench.diagnosisEmpty}</span>
                            </div>
                        ) : (
                            <ul className="space-y-2.5">
                                {tipItems.map((tip, idx) => {
                                    const expanded = Boolean(expandedTips[idx]);
                                    const hasDistinctDetail = tip.detail.trim() && tip.detail.trim() !== tip.action.trim();
                                    const notebookForTags = tip.subjectId || targetNotebookId;
                                    return (
                                        <li
                                            key={tip.errorItemId ?? idx}
                                            data-testid="prevention-tip-item"
                                            className="rounded-2xl border border-border/70 bg-secondary/30 px-3.5 py-3 transition-colors hover:border-foreground/15"
                                        >
                                            <div className="flex items-start gap-2.5">
                                                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
                                                    {idx + 1}
                                                </span>
                                                <div className="min-w-0 flex-1 space-y-2">
                                                    {/* 完整一句话防错动作：不截断，公式零源码泄露 */}
                                                    <QuestionSummary
                                                        text={tip.action}
                                                        maxLength={400}
                                                        className="text-[14.5px] font-medium leading-[1.7] text-foreground"
                                                    />

                                                    {/* 知识点标签直达 + 展开原题错因 + 直达原题 */}
                                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            {tip.tags.map((tag) =>
                                                                notebookForTags ? (
                                                                    <Link
                                                                        key={tag}
                                                                        href={`/notebooks/${notebookForTags}?tag=${encodeURIComponent(tag)}`}
                                                                        className="rounded-full border border-border/80 bg-card px-2.5 py-0.5 text-[11.5px] font-medium text-foreground/85 transition-colors hover:border-primary/40 hover:text-primary"
                                                                    >
                                                                        {tag}
                                                                    </Link>
                                                                ) : (
                                                                    <span
                                                                        key={tag}
                                                                        className="rounded-full border border-border/80 bg-card px-2.5 py-0.5 text-[11.5px] font-medium text-muted-foreground"
                                                                    >
                                                                        {tag}
                                                                    </span>
                                                                ),
                                                            )}
                                                        </div>

                                                        <div className="flex flex-wrap items-center gap-3 text-xs">
                                                            {hasDistinctDetail && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => toggleTip(idx)}
                                                                    aria-expanded={expanded}
                                                                    className="inline-flex items-center gap-0.5 font-medium text-muted-foreground transition-colors hover:text-foreground"
                                                                >
                                                                    <span>{expanded ? (isZh ? "收起错因" : "Hide detail") : (isZh ? "原题错因" : "Why it happened")}</span>
                                                                    {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                                                </button>
                                                            )}
                                                            {tip.errorItemId && (
                                                                <Link
                                                                    href={`/error-items/${tip.errorItemId}`}
                                                                    className="inline-flex items-center gap-0.5 font-semibold text-primary hover:underline"
                                                                >
                                                                    <span>{isZh ? "查看原题" : "Open item"}</span>
                                                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                                                </Link>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {expanded && hasDistinctDetail && (
                                                        <div className="rounded-xl bg-card/90 px-3.5 py-2.5" data-testid="prevention-tip-detail">
                                                            <MarkdownRenderer
                                                                content={tip.detail}
                                                                className="text-[13.5px] leading-[1.8] text-muted-foreground"
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
