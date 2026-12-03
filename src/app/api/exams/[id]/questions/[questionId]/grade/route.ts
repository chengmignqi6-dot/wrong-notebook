import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAIService } from "@/lib/ai";
import { consumeAiQuota } from "@/lib/ai-quota";
import { badRequest, internalError, notFound, validationError } from "@/lib/api-errors";
import { withUser } from "@/lib/api-handler";
import type { AuthenticatedContext } from "@/lib/api-handler";
import { recordExamResults } from "@/lib/exam/exam";
import { createLogger } from "@/lib/logger";
import { scheduleMasteryEvaluation } from "@/lib/mastery";

const logger = createLogger("api:exams:grade-question");

const MAX_HANDWRITING_IMAGE_LENGTH = 8 * 1024 * 1024;

const gradeExamQuestionSchema = z.object({
    userAnswer: z.string().max(10_000).optional().default(""),
    userAnswerImageBase64: z.string().max(MAX_HANDWRITING_IMAGE_LENGTH).optional(),
    language: z.enum(["zh", "en"]).optional().default("zh"),
}).refine(
    (data) => data.userAnswer.trim().length > 0 || Boolean(data.userAnswerImageBase64?.trim()),
    { message: "userAnswer or userAnswerImageBase64 is required" },
);

/**
 * POST /api/exams/:id/questions/:questionId/grade
 * 网页在线作答单题（支持键盘文字与手写画板图片），由 AI 判题并写入作答记录与掌握度评估
 */
export const POST = withUser(async (
    req: Request,
    { user, params }: AuthenticatedContext & { params: Promise<{ id: string; questionId: string }> },
) => {
    const { id, questionId } = await params;

    try {
        const parsed = gradeExamQuestionSchema.safeParse(await req.json().catch(() => null));
        if (!parsed.success) {
            return validationError("Invalid answer payload", parsed.error.issues);
        }

        const question = await prisma.examQuestion.findFirst({
            where: {
                id: questionId,
                paperId: id,
                paper: { userId: user.id },
            },
            select: {
                id: true,
                status: true,
                questionText: true,
                answerText: true,
                analysis: true,
                errorItemId: true,
            },
        });
        if (!question) {
            return notFound("Exam question not found");
        }
        if (question.status !== "ready" || !question.questionText) {
            return badRequest("QUESTION_NOT_READY");
        }

        const limited = await consumeAiQuota(user, "grade");
        if (limited) return limited;

        const aiService = await getAIService({ userId: user.id, kind: "grade" });
        const result = await aiService.gradeAnswer({
            questionText: question.questionText,
            answerText: question.answerText || "",
            analysis: question.analysis,
            userAnswer: parsed.data.userAnswer.trim(),
            userAnswerImageBase64: parsed.data.userAnswerImageBase64,
            language: parsed.data.language,
        });

        // 将本次在线判题结果写入试卷作答记录并触发掌握度重算
        if (question.errorItemId) {
            const affected = await recordExamResults(id, user.id, new Date(), [
                { questionId: question.id, result: result.correct ? "correct" : "wrong" },
            ]);
            scheduleMasteryEvaluation(affected);
        }

        return NextResponse.json(result);
    } catch (error) {
        logger.error({ error, paperId: id, questionId }, "Failed to grade exam question");
        return internalError("Failed to grade exam question", { error, scope: "api:exams:grade-question" });
    }
});
