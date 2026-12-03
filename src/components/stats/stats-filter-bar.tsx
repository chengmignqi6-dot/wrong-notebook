"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLanguage } from "@/contexts/LanguageContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiClient } from "@/lib/api-client";
import { frontendLogger } from "@/lib/frontend-logger";
import { parseStatsRange } from "@/lib/stats/stats-range-core";
import type { StatsRange } from "@/lib/stats/stats-range-core";
import type { Notebook } from "@/types/api";

/** 「全部学科」在 Select 中的哨兵值（Radix Select 不允许空字符串 value） */
const ALL_SUBJECTS_VALUE = '__all__';

/** 时间范围选项与对应的翻译 key（stats.*） */
const RANGE_OPTIONS = [
    { value: '7d', key: 'range7d', fallback: 'Last 7 Days' },
    { value: '30d', key: 'range30d', fallback: 'Last 30 Days' },
    { value: '6m', key: 'range6m', fallback: 'Last 6 Months' },
    { value: 'all', key: 'rangeAll', fallback: 'All Time' },
] as const satisfies readonly { value: StatsRange; key: string; fallback: string }[];

interface StatsFilterBarProps {
    range?: StatsRange;
    subject?: string;
    /** 当前页签是否支持时间范围过滤；不支持时隐藏该控件，避免死控件 */
    showRange?: boolean;
    onRangeChange?: (range: StatsRange) => void;
    onSubjectChange?: (subject: string) => void;
}

/** 统计中心筛选栏：时间范围（按需显示） + 学科，支持受控或 URL 同步 */
export function StatsFilterBar({
    range: controlledRange,
    subject: controlledSubject,
    showRange = true,
    onRangeChange,
    onSubjectChange,
}: StatsFilterBarProps = {}) {
    const { t } = useLanguage();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [subjects, setSubjects] = useState<Notebook[]>([]);

    const range = controlledRange ?? parseStatsRange(searchParams.get("range"));
    const subjectParam = controlledSubject ?? (searchParams.get("subject") ?? "");

    useEffect(() => {
        let cancelled = false;
        apiClient.get<Notebook[]>("/api/notebooks")
            .then(result => {
                if (!cancelled) setSubjects(result);
            })
            .catch(err => {
                frontendLogger.warn('[StatsFilterBar]', 'Failed to load subjects for stats filter', { error: err });
            });
        return () => { cancelled = true; };
    }, []);

    const updateParams = (key: string, value: string) => {
        const params = new URLSearchParams(searchParams.toString());
        if (value) params.set(key, value);
        else params.delete(key);
        const query = params.toString();
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    };

    const handleRangeChange = (next: StatsRange) => {
        if (onRangeChange) {
            onRangeChange(next);
            return;
        }
        // 30d 是默认值，URL 中省略
        updateParams("range", next === '30d' ? '' : next);
    };

    const handleSubjectChange = (value: string) => {
        const next = value === ALL_SUBJECTS_VALUE ? '' : value;
        if (onSubjectChange) {
            onSubjectChange(next);
            return;
        }
        updateParams("subject", next);
    };

    return (
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
            {/* 时间范围：仅在支持按时间段统计的页签展示 */}
            {showRange && (
                <div className="inline-flex h-9 items-center rounded-xl bg-secondary/80 p-1" role="group" aria-label={t.stats?.timeRange || "Time Range"}>
                    {RANGE_OPTIONS.map(opt => {
                        const active = range === opt.value;
                        const text = t.stats?.[opt.key] || opt.fallback;
                        return (
                            <button
                                key={opt.value}
                                type="button"
                                aria-pressed={active}
                                onClick={() => handleRangeChange(opt.value)}
                                className={`h-full rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition-all duration-150 sm:px-3 sm:text-[13px] ${
                                    active
                                        ? "bg-card font-semibold text-foreground shadow-[0_1px_3px_rgba(38,36,31,0.08)]"
                                        : "text-muted-foreground hover:text-foreground"
                                }`}
                            >
                                {text}
                            </button>
                        );
                    })}
                </div>
            )}

            {/* 学科筛选：与时间分段器同高（h-9）对齐 */}
            <Select
                value={subjectParam || ALL_SUBJECTS_VALUE}
                onValueChange={handleSubjectChange}
            >
                <SelectTrigger className="h-9 w-auto min-w-[7.5rem] text-xs sm:text-[13px]">
                    <SelectValue placeholder={t.stats?.allSubjects || "All Subjects"} />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value={ALL_SUBJECTS_VALUE}>
                        {t.stats?.allSubjects || "All Subjects"}
                    </SelectItem>
                    {subjects.map(s => (
                        <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );
}
