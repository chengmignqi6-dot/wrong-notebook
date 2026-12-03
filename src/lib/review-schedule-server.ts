import "server-only";

import { prisma } from "@/lib/prisma";
import { getReviewPlan, isReviewDue } from "@/lib/review-schedule";
import type { ReviewPlan, ReviewRecord } from "@/lib/review-schedule";

/** 参与复习计划的作答结果（未作答的记录不影响计划） */
export const ANSWERED_REVIEW_RESULTS = ["correct", "wrong"];

const REVIEW_ITEM_BATCH_SIZE = 500;

export interface DueReviewEntry {
    id: string;
    plan: ReviewPlan;
}

export interface CollectDueReviewOptions {
    subjectId?: string;
    createdAfter?: Date;
    now?: Date;
    timeZone: string;
}

/**
 * 唯一真相源：按 /review 相同的艾宾浩斯间隔规则（getReviewPlan + isReviewDue）
 * 收集指定用户当前到期的错题，按最早到期时间升序排列。
 */
export async function collectDueReviewItems(
    userId: string,
    options: CollectDueReviewOptions,
): Promise<DueReviewEntry[]> {
    const { subjectId, createdAfter, timeZone } = options;
    const now = options.now ?? new Date();
    const due: DueReviewEntry[] = [];

    for (let skip = 0; ; skip += REVIEW_ITEM_BATCH_SIZE) {
        const candidates = await prisma.errorItem.findMany({
            where: {
                userId,
                ...(subjectId ? { subjectId } : {}),
                ...(createdAfter ? { createdAt: { gte: createdAfter } } : {}),
            },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            skip,
            take: REVIEW_ITEM_BATCH_SIZE,
            select: { id: true, createdAt: true },
        });
        if (candidates.length === 0) break;

        const batchDue = await collectDueReviewItemsFromCandidates(userId, candidates, timeZone, now);
        due.push(...batchDue);

        if (candidates.length < REVIEW_ITEM_BATCH_SIZE) break;
    }

    due.sort((a, b) => a.plan.nextReviewAt!.getTime() - b.plan.nextReviewAt!.getTime());
    return due;
}

/**
 * 基于已查出的错题候选集计算到期条目（供 /api/analytics 复用，避免重复扫描错题表）。
 */
export async function collectDueReviewItemsFromCandidates(
    userId: string,
    candidates: { id?: string; createdAt: Date }[],
    timeZone: string,
    now = new Date(),
): Promise<DueReviewEntry[]> {
    if (candidates.length === 0) return [];

    const candidateIds = candidates
        .map((item) => item.id)
        .filter((id): id is string => typeof id === "string" && id.length > 0);

    const recordsByItem = new Map<string, ReviewRecord[]>();
    if (candidateIds.length > 0 && typeof prisma.practiceRecord?.findMany === "function") {
        const answeredRecords = await prisma.practiceRecord.findMany({
            where: {
                userId,
                errorItemId: { in: candidateIds },
                result: { in: ANSWERED_REVIEW_RESULTS },
            },
            select: { errorItemId: true, result: true, createdAt: true },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        });

        for (const { errorItemId, result, createdAt } of answeredRecords) {
            if (!errorItemId) continue;
            const records = recordsByItem.get(errorItemId) ?? [];
            records.push({ result, createdAt });
            recordsByItem.set(errorItemId, records);
        }
    }

    const due: DueReviewEntry[] = [];
    for (const item of candidates) {
        const records = item.id ? (recordsByItem.get(item.id) ?? []) : [];
        const plan = getReviewPlan(item.createdAt, records, timeZone);
        if (isReviewDue(plan, timeZone, now)) {
            due.push({ id: item.id ?? "", plan });
        }
    }
    return due;
}

export interface ErrorItemReviewSchedule {
    reviewStage: number;
    nextReviewAt: Date | null;
    isReviewDue: boolean;
}

/**
 * 计算单道错题的当前复习轮次、下次复习日期及是否已到期，与 /review 使用同一套规则。
 */
export async function getErrorItemReviewPlan(
    errorItemId: string,
    userId: string,
    itemCreatedAt: Date,
    timeZone: string,
    now = new Date(),
): Promise<ErrorItemReviewSchedule> {
    const answeredRecords = await prisma.practiceRecord.findMany({
        where: {
            userId,
            errorItemId,
            result: { in: ANSWERED_REVIEW_RESULTS },
        },
        select: { result: true, createdAt: true },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });

    const plan = getReviewPlan(itemCreatedAt, answeredRecords, timeZone);
    return {
        reviewStage: plan.stage,
        nextReviewAt: plan.nextReviewAt,
        isReviewDue: isReviewDue(plan, timeZone, now),
    };
}
