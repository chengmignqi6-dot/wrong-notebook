import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withUser } from "@/lib/api-handler";
import type { AuthenticatedContext } from "@/lib/api-handler";
import { badRequest, internalError, notFound } from "@/lib/api-errors";
import { createLogger } from "@/lib/logger";
import { getAppTimeZone } from "@/lib/config";
import { getFixedQuestionGrade } from "@/lib/question/question-grade";

const logger = createLogger("api:notebooks:migrate-qingdao");

type RouteContext = { params: Promise<{ id: string }> };

/**
 * POST /api/notebooks/:id/migrate-qingdao
 * 将小学错题本一键切换为青岛版 2025 体系，清理已绑定到错题上的旧体系/跨学段系统标签，
 * 并为缺少 gradeSemester 的存量错题补齐当前孩子年级，随后可立即触发 AI 重打标签。
 */
async function handlePost(
    _req: Request,
    ctx: AuthenticatedContext & RouteContext,
) {
    const { user } = ctx;
    const { id } = await ctx.params;

    const notebook = await prisma.subject.findUnique({
        where: { id },
        select: { id: true, userId: true, name: true, stage: true, subjectKey: true, tagSet: true },
    });
    if (!notebook || notebook.userId !== user.id) {
        return notFound("Notebook not found");
    }
    if (notebook.stage !== "primary") {
        return badRequest("Only primary notebooks can migrate to Qingdao primary curriculum");
    }

    const childGrade = getFixedQuestionGrade({ ...user, gradeRecognitionMode: "fixed" }, getAppTimeZone());

    const result = await prisma.$transaction(async (tx) => {
        if (notebook.tagSet !== "qingdao") {
            await tx.subject.update({
                where: { id: notebook.id },
                data: { tagSet: "qingdao" },
            });
        }

        const items = await tx.errorItem.findMany({
            where: { userId: user.id, subjectId: notebook.id },
            select: {
                id: true,
                gradeSemester: true,
                knowledgePoints: true,
                tags: { select: { id: true, name: true, isSystem: true, tagSet: true } },
            },
        });

        let removedLinks = 0;
        let affectedItems = 0;

        for (const item of items) {
            // 清理所有不属于 qingdao 体系的系统标签（如误绑的通用初中/高中系统标签）
            const staleSystemTags = item.tags.filter((tag) => tag.isSystem && tag.tagSet !== "qingdao");
            const needsGradeFill = !item.gradeSemester && Boolean(childGrade);
            const hasStaleKnowledgePoints = Boolean(item.knowledgePoints && staleSystemTags.length > 0);

            if (staleSystemTags.length === 0 && !needsGradeFill) {
                continue;
            }

            const remainingNames = item.tags
                .filter((tag) => !(tag.isSystem && tag.tagSet !== "qingdao"))
                .map((tag) => tag.name);

            await tx.errorItem.update({
                where: { id: item.id },
                data: {
                    ...(needsGradeFill ? { gradeSemester: childGrade } : {}),
                    ...(hasStaleKnowledgePoints ? { knowledgePoints: JSON.stringify(remainingNames) } : {}),
                    ...(staleSystemTags.length > 0
                        ? { tags: { disconnect: staleSystemTags.map((t) => ({ id: t.id })) } }
                        : {}),
                },
            });
            removedLinks += staleSystemTags.length;
            affectedItems += 1;
        }

        const updatedNotebook = await tx.subject.findUnique({
            where: { id: notebook.id },
            include: { _count: { select: { errorItems: true } } },
        });

        return { notebook: updatedNotebook, removedLinks, affectedItems };
    });

    logger.info(
        { notebookId: id, removedLinks: result.removedLinks, affectedItems: result.affectedItems },
        "Primary notebook migrated to Qingdao curriculum",
    );

    return NextResponse.json(result);
}

export const POST = withUser<RouteContext>(async (req, ctx) => {
    try {
        return await handlePost(req, ctx);
    } catch (error) {
        logger.error({ error }, "Failed to migrate notebook to Qingdao tagSet");
        return internalError("Failed to migrate notebook");
    }
});
