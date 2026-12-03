import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withUser } from "@/lib/api-handler";
import type { AuthenticatedContext } from "@/lib/api-handler";
import { internalError } from "@/lib/api-errors";
import { getAppTimeZone } from "@/lib/config";
import { getDayRange } from "@/lib/date-time";
import { createLogger } from "@/lib/logger";
import { collectDueReviewItems } from "@/lib/review-schedule-server";
import { normalizeTagKey, pickPreferredTagDisplay } from "@/lib/tags/tag-normalizer";
import {
    classifyErrorCause,
    classifyMasteryBucket,
    computeWorkbenchLevelIndex,
    extractPreventionAction,
    type ErrorCauseKey,
    type MasteryBuckets,
    type WorkbenchTipItem,
} from "@/lib/workbench/causes";

const logger = createLogger("api:workbench");

/**
 * GET /api/workbench
 * 返回学习工作台首页所需的聚合数据（支持可选 ?subjectId= 按科目实时联动）
 */
export const GET = withUser(async (req: Request, { user }: AuthenticatedContext) => {
    try {
        const { searchParams } = new URL(req.url);
        const subjectId = searchParams.get("subjectId") || undefined;
        const timeZone = getAppTimeZone();
        const now = new Date();
        const todayRange = getDayRange(now, timeZone, 0);

        const [notebooks, items, dueItems, examCount, practiceRecordCount] = await Promise.all([
            prisma.subject.findMany({
                where: { userId: user.id },
                orderBy: { createdAt: "asc" },
                select: {
                    id: true,
                    name: true,
                    stage: true,
                    subjectKey: true,
                    tagSet: true,
                    _count: { select: { errorItems: true } },
                },
            }),
            prisma.errorItem.findMany({
                where: {
                    userId: user.id,
                    ...(subjectId ? { subjectId } : {}),
                },
                orderBy: { createdAt: "desc" },
                select: {
                    id: true,
                    shortId: true,
                    subjectId: true,
                    createdAt: true,
                    masteryProbability: true,
                    masteryLevel: true,
                    mistakeAnalysis: true,
                    mistakeStatus: true,
                    questionType: true,
                    tags: { select: { name: true, tagSet: true, isSystem: true } },
                },
            }),
            collectDueReviewItems(user.id, { subjectId, now, timeZone }),
            prisma.examPaper.count({ where: { userId: user.id } }),
            prisma.practiceRecord.count({
                where: {
                    errorItem: {
                        userId: user.id,
                        ...(subjectId ? { subjectId } : {}),
                    },
                },
            }),
        ]);
        const dueCount = dueItems.length;

        const mastery: MasteryBuckets = { weak: 0, pass: 0, good: 0, mastered: 0 };
        const causes: Record<ErrorCauseKey, number> = { calculation: 0, reading: 0, method: 0, knowledge: 0 };
        const tagCounts = new Map<string, { display: { name: string; tagSet: string; isSystem: boolean }; count: number; weakCount: number }>();
        const recentTips: string[] = [];
        const recentTipItems: WorkbenchTipItem[] = [];
        const seenActions = new Set<string>();
        let todayMistakes = 0;

        for (const item of items) {
            if (item.createdAt >= todayRange.start && item.createdAt < todayRange.end) {
                todayMistakes++;
            }
            const bucket = classifyMasteryBucket(item);
            mastery[bucket]++;

            const cause = classifyErrorCause(item);
            causes[cause]++;

            const seenTagKeys = new Set<string>();
            for (const tag of item.tags) {
                const key = normalizeTagKey(tag.name);
                if (!key || seenTagKeys.has(key)) continue;
                seenTagKeys.add(key);

                const existing = tagCounts.get(key);
                if (existing) {
                    const preferred = pickPreferredTagDisplay(existing.display, tag);
                    existing.display = {
                        name: preferred.name,
                        tagSet: preferred.tagSet ?? existing.display.tagSet,
                        isSystem: preferred.isSystem ?? existing.display.isSystem,
                    };
                    existing.count++;
                    if (bucket === "weak" || bucket === "pass") existing.weakCount++;
                } else {
                    tagCounts.set(key, {
                        display: { name: tag.name, tagSet: tag.tagSet, isSystem: tag.isSystem },
                        count: 1,
                        weakCount: bucket === "weak" || bucket === "pass" ? 1 : 0,
                    });
                }
            }

            const tip = item.mistakeAnalysis?.trim();
            if (tip && recentTips.length < 6 && !recentTips.includes(tip)) {
                recentTips.push(tip);
            }
            if (tip && recentTipItems.length < 6) {
                const itemTagNames = Array.from(new Set(item.tags.map((t) => t.name).filter(Boolean))).slice(0, 2);
                const action = extractPreventionAction(tip, cause, itemTagNames[0]);
                const actionKey = action.replace(/[，。！？、\s]/g, "");
                if (!seenActions.has(actionKey)) {
                    seenActions.add(actionKey);
                    recentTipItems.push({
                        errorItemId: item.id,
                        action,
                        detail: tip,
                        cause,
                        subjectId: item.subjectId ?? null,
                        tags: itemTagNames,
                        shortId: item.shortId ?? null,
                    });
                }
            }
        }

        const topWeakTags = Array.from(tagCounts.values())
            .sort((a, b) => b.weakCount - a.weakCount || b.count - a.count || a.display.name.localeCompare(b.display.name, "zh"))
            .slice(0, 6)
            .map((stat) => ({ name: stat.display.name, count: stat.count, weakCount: stat.weakCount }));

        const levelIndex = computeWorkbenchLevelIndex(practiceRecordCount + examCount);

        return NextResponse.json({
            notebooks,
            totalMistakes: items.length,
            todayMistakes,
            dueReviewCount: dueCount,
            examCount,
            practiceRecordCount,
            levelIndex,
            mastery,
            causes,
            topWeakTags,
            recentTips,
            recentTipItems,
        });
    } catch (error) {
        logger.error({ error }, "Failed to load workbench summary");
        return internalError("Failed to load workbench summary");
    }
});
