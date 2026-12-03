"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CalendarCheck, ListOrdered, Loader2 } from "lucide-react";
import { ErrorItemCard } from "@/components/error-list/error-item-card";
import { ReviewSession } from "@/components/review/review-session";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTimeZone } from "@/contexts/TimeZoneContext";
import { apiClient } from "@/lib/api-client";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants/pagination";
import { formatDateTime, getDayRange } from "@/lib/date-time";
import { frontendLogger } from "@/lib/frontend-logger";
import { usePageTitle } from "@/lib/page-title";
import { REVIEW_INTERVALS } from "@/lib/review-schedule";
import type { DueReviewItem, PaginatedResponse } from "@/types/api";

/** 页码保存在 ?page= 中，翻页后返回或刷新仍停留在当前页 */
function parsePage(value: string | null): number {
    const page = Number(value);
    return Number.isInteger(page) && page > 0 ? page : 1;
}

function ReviewContent() {
    const { t } = useLanguage();
    const { timeZone } = useTimeZone();
    usePageTitle(t.review.title);
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const page = parsePage(searchParams.get("page"));
    const [data, setData] = useState<PaginatedResponse<DueReviewItem> | null>(null);
    const [sessionActive, setSessionActive] = useState(false);

    const fetchDue = useCallback(async (targetPage: number) => {
        try {
            setData(await apiClient.get<PaginatedResponse<DueReviewItem>>(`/api/review/due?page=${targetPage}&pageSize=${DEFAULT_PAGE_SIZE}`));
        } catch (error) {
            frontendLogger.error('[Review]', 'Failed to fetch due reviews', { error });
        }
    }, []);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- 数据请求：进入页面或翻页时加载，请求完成后更新结果
        fetchDue(page);
    }, [page, fetchDue]);

    const changePage = (targetPage: number) => {
        const params = new URLSearchParams(searchParams.toString());
        if (targetPage === 1) params.delete("page");
        else params.set("page", String(targetPage));
        const query = params.toString();
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    };

    // 结束顺序复习后刷新当前页，掌握状态与到期时间已由服务端更新
    const closeSession = () => {
        setSessionActive(false);
        void fetchDue(page);
    };

    const todayStart = getDayRange(new Date(), timeZone).start;
    const getDueUrgency = (item: DueReviewItem) => {
        const nextDate = new Date(item.nextReviewAt);
        const date = formatDateTime(item.nextReviewAt, "MM/dd", timeZone);
        if (nextDate < todayStart) {
            const overdueDays = Math.max(1, Math.ceil((todayStart.getTime() - nextDate.getTime()) / (24 * 60 * 60 * 1000)));
            return {
                level: overdueDays >= 3 ? ("urgent" as const) : ("overdue" as const),
                label: overdueDays >= 3
                    ? `逾期 ${overdueDays} 天 · 优先`
                    : `逾期 ${overdueDays} 天`,
                title: t.review.overdue.replace("{date}", date),
            };
        }
        return {
            level: "today" as const,
            label: t.review.dueOn.replace("{date}", date),
            title: t.review.dueOn.replace("{date}", date),
        };
    };

    const hasDue = !!data && data.total > 0;

    return (
        <>
            <PageHeader
                title={t.review.title}
                description={t.review.desc}
                actions={hasDue && (
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex h-8.5 items-center rounded-full bg-secondary px-3 text-sm font-medium text-foreground tabular-nums">
                            {t.review.dueCount.replace("{count}", String(data.total))}
                        </span>
                        {sessionActive ? (
                            <Button variant="outline" size="sm" onClick={closeSession}>
                                <ArrowLeft className="h-3.5 w-3.5" />
                                {t.review.sessionBack}
                            </Button>
                        ) : (
                            <Button size="sm" onClick={() => setSessionActive(true)}>
                                <ListOrdered className="h-3.5 w-3.5" />
                                {t.review.sessionStart}
                            </Button>
                        )}
                    </div>
                )}
            />

            {/* 顶部页码：方便从当前页直接跳到其他页 */}
            {!sessionActive && data && data.total > 0 && (
                <Pagination
                    page={page}
                    totalPages={data.totalPages}
                    total={data.total}
                    pageSize={data.pageSize}
                    onPageChange={changePage}
                    showSummary={false}
                />
            )}

            {sessionActive && hasDue ? (
                <ReviewSession onClose={closeSession} />
            ) : (
                <>
                    {!data && (
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                            {Array.from({ length: 6 }, (_, i) => (
                                <div key={i} className="h-52 animate-pulse rounded-[20px] bg-muted" />
                            ))}
                        </div>
                    )}

                    {data && data.total === 0 && (
                        <EmptyState icon={CalendarCheck} title={t.review.empty} description={t.review.emptyHint} />
                    )}

                    {data && data.items.length > 0 && (
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                            {data.items.map((item) => {
                                const urgency = getDueUrgency(item);
                                const stage = Math.max(0, Math.min(item.reviewStage ?? 0, REVIEW_INTERVALS.length));
                                const badgeClass =
                                    urgency.level === "urgent"
                                        ? "bg-[#EF6038]/12 text-[#C84319] dark:text-[#FF9E80]"
                                        : urgency.level === "overdue"
                                            ? "bg-[#F2B23C]/18 text-[#9A6700] dark:text-[#F2BC52]"
                                            : "bg-secondary text-muted-foreground";
                                return (
                                    <div key={item.id} className="flex flex-col gap-2">
                                        <div className="flex-1">
                                            <ErrorItemCard item={item} selectMode={false} selected={false} onToggleSelect={() => {}} selectedTag={null} onTagClick={() => {}} hideDueBadge />
                                        </div>
                                        <div className="flex items-center justify-between gap-2 px-1 text-xs">
                                            <span
                                                title={urgency.title}
                                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-medium tabular-nums ${badgeClass}`}
                                                data-due-level={urgency.level}
                                            >
                                                {urgency.label}
                                            </span>
                                            <span
                                                className="inline-flex items-center gap-1 text-muted-foreground tabular-nums"
                                                title={t.review.round.replace("{round}", String(stage + 1)).replace("{total}", String(REVIEW_INTERVALS.length))}
                                            >
                                                <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                                                    {REVIEW_INTERVALS.map((days, idx) => (
                                                        <span
                                                            key={days}
                                                            className={`h-1.5 w-2.5 rounded-full ${
                                                                idx < stage
                                                                    ? "bg-[#2E9E76]"
                                                                    : idx === stage
                                                                        ? "bg-primary"
                                                                        : "bg-border"
                                                            }`}
                                                        />
                                                    ))}
                                                </span>
                                                <span className="ml-0.5 text-[11px]">{stage + 1}/{REVIEW_INTERVALS.length}</span>
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {data && (
                        <Pagination
                            page={page}
                            totalPages={data.totalPages}
                            total={data.total}
                            pageSize={data.pageSize}
                            onPageChange={changePage}
                        />
                    )}
                </>
            )}
        </>
    );
}

export default function ReviewPage() {
    return (
        <main className="mx-auto max-w-7xl space-y-6 px-4 py-5 md:px-6 md:py-7 lg:px-8">
            <Suspense fallback={
                <div className="flex justify-center p-8">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
            }>
                <ReviewContent />
            </Suspense>
        </main>
    );
}
