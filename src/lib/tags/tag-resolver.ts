/**
 * 按名称查找或创建知识点标签的公共逻辑：
 * 在指定错题本的标签体系（tagSet）内按名称找系统标签或当前用户的标签，
 * 找不到时通过 findParentTagIdForGrade 找到年级父节点后新建用户标签。
 * 「添加错题」接口、批量导入、错题编辑、数据导入等多处共用。
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { createLogger } from "@/lib/logger";
import { findParentTagIdForGrade } from "@/lib/tags/tag-recognition";
import { matchCanonicalSystemTag } from "@/lib/tags/tag-normalizer";
import { isGradeInStage, resolveNotebookScope, type NotebookStage } from "@/lib/notebook-scope";

const logger = createLogger('tag-resolver');

/**
 * 从错题本记录推断标签写入时使用的学科、学段与标签体系。
 * 学科以错题本创建时保存的 subjectKey 为准，旧错题本没有该字段时按名称推断（与 resolveNotebookScope 一致），
 * 推断不出时为 other；标签体系取错题本自身值，缺省为 default。
 */
export function inferTagScope(
    subject: { name: string; tagSet: string | null; subjectKey?: string | null; stage?: string | null } | null | undefined,
): { subjectKey: string; tagSet: string; stage: NotebookStage | null } {
    const scope = subject ? resolveNotebookScope(subject) : null;
    return {
        subjectKey: scope?.subject || 'other',
        tagSet: subject?.tagSet || 'default',
        stage: scope?.stage ?? null,
    };
}

export interface ResolveTagsInput {
    userId: string;
    tagNames: string[];
    subjectKey: string;
    tagSet: string;
    gradeSemester: string | null | undefined;
    /** 错题本学段：存在时拒绝关联其他学段的系统标签（如小学题不关联初中系统标签） */
    stage?: NotebookStage | null;
}

/** 向上回溯标签的顶层年级节点，判断是否归属指定学段；无父节点时视为通用节点 */
async function matchesStage(
    client: Prisma.TransactionClient | PrismaClient,
    tag: { id: string; name: string; parentId: string | null },
    stage: NotebookStage,
): Promise<boolean> {
    let current = tag;
    const visited = new Set<string>([current.id]);
    while (current.parentId && !visited.has(current.parentId)) {
        const parent = await client.knowledgeTag.findUnique({
            where: { id: current.parentId },
            select: { id: true, name: true, parentId: true },
        });
        if (!parent) break;
        visited.add(parent.id);
        current = parent;
    }
    // 根节点的名称符合指定学段则匹配；若根节点本身不匹配任何已知学段（例如自定义无年级标签），放行
    if (isGradeInStage(current.name, stage)) return true;
    const otherStages: NotebookStage[] = ['primary', 'junior_high', 'senior_high', 'university'];
    const belongsToOtherStage = otherStages.some((s) => s !== stage && isGradeInStage(current.name, s));
    return !belongsToOtherStage;
}

/**
 * 在 tagSet 内按名称找系统标签、当前用户的标签或无归属的旧自定义标签；找不到则挂到年级父节点下新建用户标签。
 * 重复的 tagName 只处理一次（保持首次出现顺序），空字符串/纯空白名称跳过。
 */
export async function resolveOrCreateTags(
    client: Prisma.TransactionClient | PrismaClient,
    input: ResolveTagsInput,
): Promise<{ id: string }[]> {
    const { userId, tagNames, subjectKey, tagSet, gradeSemester, stage } = input;
    const tagConnections: { id: string }[] = [];
    const connectedIds = new Set<string>();

    // 去重并保持首次出现顺序；空字符串/纯空白名称跳过
    const uniqueTagNames = [...new Set(tagNames.map((name) => name.trim()).filter(Boolean))];

    // 惰性加载当前 (subjectKey, tagSet) 下的标准系统标签，用于标点/空格/细分变体归并
    let cachedSystemTags: { id: string; name: string; parentId: string | null; isSystem: boolean }[] | null = null;
    const loadSystemTags = async () => {
        if (cachedSystemTags !== null) return cachedSystemTags;
        if (typeof client.knowledgeTag.findMany !== "function") {
            cachedSystemTags = [];
            return cachedSystemTags;
        }
        const rawSystemTags = await client.knowledgeTag.findMany({
            where: {
                subject: subjectKey,
                tagSet,
                isSystem: true,
            },
            select: { id: true, name: true, parentId: true, isSystem: true },
        });
        if (!stage) {
            cachedSystemTags = rawSystemTags;
            return cachedSystemTags;
        }
        // 用内存 parentId 映射快速判断学段，避免循环查库
        const byId = new Map(rawSystemTags.map((t) => [t.id, t]));
        const otherStages: NotebookStage[] = ['primary', 'junior_high', 'senior_high', 'university'];
        cachedSystemTags = rawSystemTags.filter((candidate) => {
            let current = candidate;
            const visited = new Set<string>([current.id]);
            while (current.parentId && !visited.has(current.parentId)) {
                const parent = byId.get(current.parentId);
                if (!parent) break;
                visited.add(parent.id);
                current = parent;
            }
            if (isGradeInStage(current.name, stage)) return true;
            return !otherStages.some((s) => s !== stage && isGradeInStage(current.name, s));
        });
        return cachedSystemTags;
    };

    for (const tagName of uniqueTagNames) {
        try {
            const where = {
                name: tagName,
                subject: subjectKey,
                tagSet,
                OR: [
                    { isSystem: true },
                    { userId },
                    // 兼容早期迁移脚本建的无归属自定义标签，避免按名称重复建标签
                    { isSystem: false, userId: null },
                ],
            };

            let tag: { id: string; name: string; parentId: string | null; isSystem: boolean } | null = null;
            if (stage) {
                const candidates = await client.knowledgeTag.findMany({ where });
                let matchedCrossStageSystem = false;
                for (const candidate of candidates) {
                    if (await matchesStage(client, candidate, stage)) {
                        tag = candidate;
                        break;
                    }
                    if (candidate.isSystem) matchedCrossStageSystem = true;
                }
                // 仅命中了其他学段的系统标签（例如小学错题被误标为初中「有理数的乘法」），直接跳过不关联也不重复建假标签
                if (!tag && matchedCrossStageSystem) {
                    logger.warn({ tagName, stage, subjectKey, tagSet }, 'Skipped cross-stage system tag');
                    continue;
                }
            } else {
                tag = await client.knowledgeTag.findFirst({ where });
            }

            // 精确名称未命中时，优先向当前体系标准标签库做规范化归并（统一空格/标点/细分后缀）
            if (!tag) {
                const systemTags = await loadSystemTags();
                const canonical = matchCanonicalSystemTag(tagName, systemTags);
                if (canonical) {
                    logger.debug({ tagName, canonicalName: canonical.name, tagId: canonical.id }, 'Canonicalized tag to system tag');
                    tag = canonical;
                }
            }

            if (!tag) {
                const parentId = await findParentTagIdForGrade(gradeSemester, subjectKey, client, tagSet);
                logger.debug({ tagName, parentId, subjectKey, tagSet }, 'Creating new custom tag');

                tag = await client.knowledgeTag.create({
                    data: {
                        name: tagName,
                        subject: subjectKey,
                        isSystem: false,
                        userId,
                        parentId: parentId,
                        tagSet,
                    },
                });
                logger.debug({ tagId: tag.id, tagName }, 'Custom tag created');
            } else {
                logger.debug({ tagId: tag.id, tagName, isSystem: tag.isSystem }, 'Existing tag found');
            }

            if (!connectedIds.has(tag.id)) {
                connectedIds.add(tag.id);
                tagConnections.push({ id: tag.id });
            }
        } catch (tagError) {
            logger.error({ tagName, error: tagError }, 'Error processing tag');
            throw tagError;
        }
    }

    return tagConnections;
}
