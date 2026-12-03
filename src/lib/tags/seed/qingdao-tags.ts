/**
 * 增量写入青岛地区小学教材系统标签（tagSet = 'qingdao'）。
 * 幂等：若该 tagSet + subject 已有系统标签则跳过，不覆盖用户已有数据。
 */
import type { Prisma, PrismaClient } from '@prisma/client';
import {
    QINGDAO_CHINESE_CURRICULUM,
    QINGDAO_ENGLISH_CURRICULUM,
    QINGDAO_MATH_CURRICULUM,
    QINGDAO_POLITICS_CURRICULUM,
    QINGDAO_PRIMARY_GRADE_ORDER,
    QINGDAO_SCIENCE_CURRICULUM,
    QINGDAO_TAG_SET,
} from '../data/qingdao';
import type { ChapterCurriculum, SectionedCurriculum } from './rebuild';

async function seedMathForTagSet(
    tx: Prisma.TransactionClient,
    curriculum: SectionedCurriculum,
    gradeOrder: Record<string, number>,
    tagSet: string,
): Promise<number> {
    let count = 0;
    for (const [gradeSemester, chapters] of Object.entries(curriculum)) {
        const gradeNode = await tx.knowledgeTag.create({
            data: {
                name: gradeSemester,
                subject: 'math',
                parentId: null,
                isSystem: true,
                tagSet,
                order: gradeOrder[gradeSemester] || 99,
            },
        });
        count++;

        for (let chapterIdx = 0; chapterIdx < chapters.length; chapterIdx++) {
            const chapter = chapters[chapterIdx];
            const chapterNode = await tx.knowledgeTag.create({
                data: {
                    name: chapter.chapter,
                    subject: 'math',
                    parentId: gradeNode.id,
                    isSystem: true,
                    tagSet,
                    order: chapterIdx + 1,
                },
            });
            count++;

            for (let sectionIdx = 0; sectionIdx < chapter.sections.length; sectionIdx++) {
                const section = chapter.sections[sectionIdx];
                const sectionNode = await tx.knowledgeTag.create({
                    data: {
                        name: section.section,
                        subject: 'math',
                        parentId: chapterNode.id,
                        isSystem: true,
                        tagSet,
                        order: sectionIdx + 1,
                    },
                });
                count++;

                for (let tagIdx = 0; tagIdx < section.tags.length; tagIdx++) {
                    await tx.knowledgeTag.create({
                        data: {
                            name: section.tags[tagIdx],
                            subject: 'math',
                            parentId: sectionNode.id,
                            isSystem: true,
                            tagSet,
                            order: tagIdx + 1,
                        },
                    });
                    count++;
                }
            }
        }
    }
    return count;
}

async function seedStandardSubjectForTagSet(
    tx: Prisma.TransactionClient,
    subject: string,
    curriculum: ChapterCurriculum,
    gradeOrder: Record<string, number>,
    tagSet: string,
): Promise<number> {
    let count = 0;
    for (const [gradeSemester, chapters] of Object.entries(curriculum)) {
        const gradeNode = await tx.knowledgeTag.create({
            data: {
                name: gradeSemester,
                subject,
                parentId: null,
                isSystem: true,
                tagSet,
                order: gradeOrder[gradeSemester] || 99,
            },
        });
        count++;

        for (let chapterIdx = 0; chapterIdx < chapters.length; chapterIdx++) {
            const chapter = chapters[chapterIdx];
            const chapterNode = await tx.knowledgeTag.create({
                data: {
                    name: chapter.chapter,
                    subject,
                    parentId: gradeNode.id,
                    isSystem: true,
                    tagSet,
                    order: chapterIdx + 1,
                },
            });
            count++;

            for (let tagIdx = 0; tagIdx < chapter.tags.length; tagIdx++) {
                await tx.knowledgeTag.create({
                    data: {
                        name: chapter.tags[tagIdx],
                        subject,
                        parentId: chapterNode.id,
                        isSystem: true,
                        tagSet,
                        order: tagIdx + 1,
                    },
                });
                count++;
            }
        }
    }
    return count;
}

export interface SeedQingdaoResult {
    tagSet: string;
    inserted: Record<string, number>;
    skipped: string[];
}

/** 幂等写入青岛地区小学教材标签体系（数学、语文、英语、科学、道德与法治） */
export async function seedQingdaoTags(prisma: PrismaClient): Promise<SeedQingdaoResult> {
    const inserted: Record<string, number> = {};
    const skipped: string[] = [];

    const subjects: Array<{ subject: string; run: (tx: Prisma.TransactionClient) => Promise<number> }> = [
        {
            subject: 'math',
            run: (tx) => seedMathForTagSet(tx, QINGDAO_MATH_CURRICULUM, QINGDAO_PRIMARY_GRADE_ORDER, QINGDAO_TAG_SET),
        },
        {
            subject: 'chinese',
            run: (tx) => seedStandardSubjectForTagSet(tx, 'chinese', QINGDAO_CHINESE_CURRICULUM, QINGDAO_PRIMARY_GRADE_ORDER, QINGDAO_TAG_SET),
        },
        {
            subject: 'english',
            run: (tx) => seedStandardSubjectForTagSet(tx, 'english', QINGDAO_ENGLISH_CURRICULUM, QINGDAO_PRIMARY_GRADE_ORDER, QINGDAO_TAG_SET),
        },
        {
            subject: 'science',
            run: (tx) => seedStandardSubjectForTagSet(tx, 'science', QINGDAO_SCIENCE_CURRICULUM, QINGDAO_PRIMARY_GRADE_ORDER, QINGDAO_TAG_SET),
        },
        {
            subject: 'politics',
            run: (tx) => seedStandardSubjectForTagSet(tx, 'politics', QINGDAO_POLITICS_CURRICULUM, QINGDAO_PRIMARY_GRADE_ORDER, QINGDAO_TAG_SET),
        },
    ];

    for (const item of subjects) {
        const existing = await prisma.knowledgeTag.count({
            where: { subject: item.subject, tagSet: QINGDAO_TAG_SET, isSystem: true },
        });
        if (existing > 0) {
            skipped.push(item.subject);
            continue;
        }
        const count = await prisma.$transaction(async (tx) => item.run(tx), { timeout: 30000 });
        inserted[item.subject] = count;
    }

    return { tagSet: QINGDAO_TAG_SET, inserted, skipped };
}
