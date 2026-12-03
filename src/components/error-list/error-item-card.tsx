"use client";

import { useState } from "react";
import Link from "next/link";
import { DifficultyStars } from "@/components/difficulty-stars";
import { QuestionSummary } from "@/components/error-list/question-summary";
import { MasteryStatusBadge } from "@/components/mastery-status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { useLanguage } from "@/contexts/LanguageContext";
import { useQuestionNo } from "@/contexts/QuestionNumberingContext";
import { useTimeZone } from "@/contexts/TimeZoneContext";
import { formatDateTime, getDayRange } from "@/lib/date-time";
import { getItemTags } from "@/lib/tags/item-tags";
import { getMistakeStatusLabel } from "@/lib/question/mistake-status";
import { normalizeQuestionType } from "@/lib/question/question-type";
import type { ErrorItemSummary } from "@/types/api";

/** 卡片默认显示的知识点个数，其余折叠 */
const VISIBLE_TAGS = 3;
/** 题干摘要的最大字数 */
const SUMMARY_LENGTH = 80;

interface ErrorItemCardProps {
    item: ErrorItemSummary;
    selectMode: boolean;
    selected: boolean;
    onToggleSelect: () => void;
    selectedTag: string | null;
    onTagClick: (tag: string) => void;
    /** 在 /review 页面底部已有专用逾期标签时隐藏卡片内角标，避免重复 */
    hideDueBadge?: boolean;
}

/** 错题列表中的一张卡片：复习状态、摘要、作答状态、星级和知识点 */
export function ErrorItemCard({ item, selectMode, selected, onToggleSelect, selectedTag, onTagClick, hideDueBadge = false }: ErrorItemCardProps) {
    const { t, language } = useLanguage();
    const questionNo = useQuestionNo()(item);
    const { timeZone } = useTimeZone();
    const [tagsExpanded, setTagsExpanded] = useState(false);
    const tags = getItemTags(item);
    const hiddenCount = tags.length - VISIBLE_TAGS;
    const status = item.masteryStatus ?? "new";

    const dueBadge = (() => {
        if (hideDueBadge || status === "mastered" || !item.isReviewDue || !item.nextReviewAt) return null;
        const todayStart = getDayRange(new Date(), timeZone).start;
        const nextDate = new Date(item.nextReviewAt);
        if (nextDate < todayStart) {
            const days = Math.max(1, Math.ceil((todayStart.getTime() - nextDate.getTime()) / (24 * 60 * 60 * 1000)));
            return {
                urgent: days >= 3,
                label: language === "en" ? `${days}d overdue` : `逾期 ${days} 天`,
            };
        }
        return {
            urgent: false,
            label: language === "en" ? "Due today" : "今日到期",
        };
    })();

    return (
        <div className="relative animate-in fade-in duration-300">
            {/* 选择模式下的复选框 */}
            {selectMode && (
                <div
                    className="absolute top-2 left-2 z-10"
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); onToggleSelect(); }}
                >
                    <Checkbox
                        checked={selected}
                        aria-label={t.questionSimilarity.selectQuestion.replace("{id}", questionNo || item.id)}
                        className="h-5 w-5 border-2 bg-background shadow-sm"
                    />
                </div>
            )}
            <Link href={selectMode ? "#" : `/error-items/${item.id}`} onClick={(e) => { if (selectMode) { e.preventDefault(); onToggleSelect(); } }}>
                {/* Apple HIG 统一柔和圆角卡片：去除生硬粗左边框，保持与首页、练卷页一致的暖纸留白与弥散阴影 */}
                <Card className={`h-full cursor-pointer gap-3 rounded-[20px] border border-border/80 bg-card py-4.5 shadow-apple transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/15 hover:shadow-apple-hover ${selectMode && selected ? "ring-2 ring-primary" : ""}`}>
                    <CardHeader className="px-5 pb-0">
                        <div className={`flex items-center justify-between gap-2 ${selectMode ? "pl-7" : ""}`}>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <MasteryStatusBadge status={status} />
                                {dueBadge && (
                                    <span
                                        data-testid="card-due-badge"
                                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                            dueBadge.urgent
                                                ? "bg-[#EF6038]/12 text-[#C84319] dark:text-[#FF9E80]"
                                                : "bg-[#F2B23C]/18 text-[#9A6700] dark:text-[#F2BC52]"
                                        }`}
                                    >
                                        {dueBadge.label}
                                    </span>
                                )}
                            </div>
                            <span className="flex items-center gap-2 text-[12px] tabular-nums text-muted-foreground">
                                {typeof item.masteryProbability === "number" && (
                                    <span title={t.mastery.probability}>{Math.round(item.masteryProbability * 100)}%</span>
                                )}
                                {questionNo && <span className="font-mono">{questionNo}</span>}
                                {formatDateTime(item.createdAt, "MM/dd", timeZone)}
                            </span>
                        </div>
                    </CardHeader>
                    <CardContent className="px-5">
                        <QuestionSummary text={item.questionText} maxLength={SUMMARY_LENGTH} className="text-[15.5px] leading-[1.7] line-clamp-3 text-foreground" />
                        <div className="mt-3.5 flex flex-wrap items-center gap-2">
                            {item.questionType && (() => {
                                const canonicalType = normalizeQuestionType(item.questionType) ?? item.questionType;
                                return (
                                    <Badge variant="outline" className="rounded-full border-border/80 bg-background/70 px-2.5 py-0.5 text-[12px] font-medium">
                                        {t.questionType.names?.[canonicalType] || canonicalType}
                                    </Badge>
                                );
                            })()}
                            <Badge variant="secondary" className="rounded-full px-2.5 py-0.5 text-[12px] font-medium">
                                {getMistakeStatusLabel(item.mistakeStatus, language)}
                            </Badge>
                            <DifficultyStars value={item.difficultyStars} showUnrated={false} />
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                            {(tagsExpanded ? tags : tags.slice(0, VISIBLE_TAGS)).map((tag) => (
                                <Badge
                                    key={tag}
                                    variant={selectedTag === tag ? "default" : "outline"}
                                    className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[12px] font-medium transition-colors ${selectedTag === tag ? "" : "border-border/80 bg-secondary/50 text-foreground/85 hover:border-primary/35 hover:bg-accent/70 hover:text-accent-foreground"}`}
                                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); onTagClick(tag); }}
                                >
                                    {tag}
                                </Badge>
                            ))}
                            {hiddenCount > 0 && (
                                <Badge
                                    variant="secondary"
                                    className="cursor-pointer rounded-full px-2.5 py-0.5 text-[12px] transition-colors hover:bg-secondary/80"
                                    title={tagsExpanded
                                        ? (t.notebooks?.collapseTagsTooltip || "Click to collapse")
                                        : (t.notebooks?.expandTagsTooltip || "Click to expand {count} tags").replace("{count}", hiddenCount.toString())}
                                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); setTagsExpanded(!tagsExpanded); }}
                                >
                                    {tagsExpanded
                                        ? (t.notebooks?.collapseTags || "Collapse")
                                        : (t.notebooks?.expandTags || "+{count} more").replace("{count}", hiddenCount.toString())}
                                </Badge>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </Link>
        </div>
    );
}
