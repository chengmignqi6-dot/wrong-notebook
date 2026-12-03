"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookMarked, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";
import { useWorkbench } from "@/contexts/WorkbenchContext";
import { apiClient } from "@/lib/api-client";
import { QINGDAO_MATH_G3U_UNITS, QINGDAO_TEXTBOOK_VERSIONS } from "@/lib/tags/data/qingdao";
import type { WeakTagsData } from "@/types/api";

/** 青岛地区小学教材版本对照表 + 数学三上 2025 秋修订版 8 单元红绿灯诊断地图 */
export function QingdaoCurriculumPanel() {
    const { t, language } = useLanguage();
    const { notebooks } = useWorkbench();
    const isZh = language !== "en";

    const mathNotebook = notebooks.find((nb) => nb.subjectKey === "math" || nb.name.includes("数学"));
    const [weakTags, setWeakTags] = useState<WeakTagsData["weakTags"]>([]);

    useEffect(() => {
        if (!mathNotebook) return;
        let cancelled = false;
        apiClient.get<WeakTagsData>(`/api/stats/weak-tags?subjectId=${encodeURIComponent(mathNotebook.id)}`)
            .then((res) => {
                if (!cancelled) setWeakTags(res.weakTags ?? []);
            })
            .catch(() => {
                if (!cancelled) setWeakTags([]);
            });
        return () => { cancelled = true; };
    }, [mathNotebook]);

    const unitDiagnostics = QINGDAO_MATH_G3U_UNITS.map((item) => {
        const matched = weakTags.filter((wt) =>
            item.keywords.some((kw) => wt.tag.includes(kw)),
        );
        const totalCount = matched.reduce((sum, wt) => sum + wt.total, 0);
        const unmasteredCount = matched.reduce((sum, wt) => sum + wt.unmastered, 0);
        const masteredCount = Math.max(0, totalCount - unmasteredCount);
        const masteredPct = totalCount > 0 ? Math.round((masteredCount / totalCount) * 100) : 100;
        const topMatchedTag = [...matched].sort((a, b) => b.unmastered - a.unmastered)[0];
        const level: "red" | "amber" | "green" =
            unmasteredCount >= 3 ? "red" : unmasteredCount >= 1 ? "amber" : "green";
        return { ...item, matched, totalCount, unmasteredCount, masteredCount, masteredPct, topMatchedTag, level };
    });

    const redCount = unitDiagnostics.filter((u) => u.level === "red").length;
    const amberCount = unitDiagnostics.filter((u) => u.level === "amber").length;

    return (
        <div className="space-y-4">
            <Card className="shadow-xs">
                <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <CardTitle className="text-base">{t.workbench.curriculumUnitsTitle}</CardTitle>
                            <CardDescription className="mt-1">
                                {isZh
                                    ? "自动关联数学错题本中的未掌握错题，红绿灯一眼定位需优先复习的单元"
                                    : "Mapped to unmastered math items so priority units stand out at a glance."}
                            </CardDescription>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
                            <span className="inline-flex items-center gap-1.5">
                                <i className="h-2.5 w-2.5 rounded-full bg-[#EF6038]" />
                                {isZh ? `重点攻克 ${redCount}` : `Priority ${redCount}`}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <i className="h-2.5 w-2.5 rounded-full bg-[#F2B23C]" />
                                {isZh ? `待巩固 ${amberCount}` : `Review ${amberCount}`}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <i className="h-2.5 w-2.5 rounded-full bg-[#2E9E76]" />
                                {isZh ? "暂无薄弱" : "Clear"}
                            </span>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="space-y-2" data-testid="qingdao-unit-map">
                        {unitDiagnostics.map((item) => {
                            const dotClass =
                                item.level === "red"
                                    ? "bg-[#EF6038]"
                                    : item.level === "amber"
                                        ? "bg-[#F2B23C]"
                                        : "bg-[#2E9E76]";
                            const statusText =
                                item.level === "red"
                                    ? (isZh ? `${item.unmasteredCount} 道薄弱 · 优先练` : `${item.unmasteredCount} weak`)
                                    : item.level === "amber"
                                        ? (isZh ? `${item.unmasteredCount} 道待巩固` : `${item.unmasteredCount} to review`)
                                        : (isZh ? "暂无薄弱" : "Clear");
                            const badgeClass =
                                item.level === "red"
                                    ? "bg-[#EF6038]/12 text-[#C84319] dark:text-[#FF9E80]"
                                    : item.level === "amber"
                                        ? "bg-[#F2B23C]/18 text-[#9A6700] dark:text-[#F2BC52]"
                                        : "bg-[#2E9E76]/12 text-[#237A5B] dark:text-[#4CC496]";
                            const targetHref = mathNotebook
                                ? (item.topMatchedTag
                                    ? `/notebooks/${mathNotebook.id}?tag=${encodeURIComponent(item.topMatchedTag.tag)}`
                                    : `/notebooks/${mathNotebook.id}`)
                                : null;

                            return (
                                <div
                                    key={item.unit}
                                    data-unit-level={item.level}
                                    className="flex flex-col gap-2 rounded-2xl border border-border/70 bg-secondary/25 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                                >
                                    <div className="flex min-w-0 items-start gap-2.5">
                                        <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${dotClass}`} />
                                        <div className="min-w-0 space-y-0.5">
                                            <div className="flex flex-wrap items-baseline gap-2">
                                                <span className="shrink-0 font-bold text-foreground">{item.unit}</span>
                                                <span className="text-foreground/90">{item.title}</span>
                                            </div>
                                            {item.topMatchedTag && (
                                                <div className="space-y-1.5 pt-0.5">
                                                    <p className="text-xs text-muted-foreground">
                                                        {isZh
                                                            ? `高频薄弱点：${item.topMatchedTag.tag}（已稳 ${item.masteredCount}/${item.totalCount} 题）`
                                                            : `Top weak point: ${item.topMatchedTag.tag} (${item.masteredCount}/${item.totalCount} mastered)`}
                                                    </p>
                                                    <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted">
                                                        <div
                                                            className={`h-full rounded-full transition-all duration-300 ${dotClass}`}
                                                            style={{ width: `${Math.max(100 - item.masteredPct, 12)}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 items-center justify-end gap-2.5">
                                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${badgeClass}`}>
                                            {statusText}
                                        </span>
                                        {targetHref && (
                                            <Link
                                                href={targetHref}
                                                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                                            >
                                                {item.topMatchedTag
                                                    ? (isZh ? "去练该单元" : "Practice")
                                                    : t.workbench.curriculumViewItems}
                                                <ArrowRight className="h-3.5 w-3.5" />
                                            </Link>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </CardContent>
            </Card>

            <Card className="shadow-xs">
                <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-base">
                        <BookMarked className="h-4 w-4 text-primary" />
                        {t.workbench.curriculumTitle}
                    </CardTitle>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead>
                            <tr className="border-b text-xs text-muted-foreground">
                                <th className="py-2.5 pr-4 font-semibold">科目</th>
                                <th className="py-2.5 pr-4 font-semibold">版本</th>
                                <th className="py-2.5 pr-4 font-semibold">出版社</th>
                                <th className="py-2.5 font-semibold">核实状态</th>
                            </tr>
                        </thead>
                        <tbody>
                            {QINGDAO_TEXTBOOK_VERSIONS.map((row) => (
                                <tr key={row.subject} className="border-b last:border-0">
                                    <td className="py-3 pr-4 font-semibold">{row.subject}</td>
                                    <td className="py-3 pr-4">{row.version}</td>
                                    <td className="py-3 pr-4 text-muted-foreground">{row.publisher}</td>
                                    <td className="py-3">
                                        <Badge variant="secondary" className="gap-1 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                                            <CheckCircle2 className="h-3 w-3" />
                                            {row.status}
                                        </Badge>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </CardContent>
            </Card>
        </div>
    );
}
