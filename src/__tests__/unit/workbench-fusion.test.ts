import { describe, expect, it } from "vitest";
import { classifyErrorCause, classifyMasteryBucket, computeWorkbenchLevelIndex } from "@/lib/workbench/causes";
import { buildExamWordHtml } from "@/lib/exam/word-export";
import { QINGDAO_MATH_CURRICULUM, QINGDAO_MATH_G3U_UNITS, QINGDAO_TEXTBOOK_VERSIONS } from "@/lib/tags/data/qingdao";
import { WORKBENCH_NAV_ITEMS } from "@/lib/app-navigation";
import { calculateGrade, computeEnrollmentFromGradeSemester, getNextGradePromotion } from "@/lib/grade-calculator";
import { translations } from "@/lib/translations";

describe("学习工作台融合核心逻辑", () => {
    it("四大错因归类准确区分概念漏洞、审题、方法与计算失误", () => {
        expect(classifyErrorCause({ mistakeAnalysis: "【主因：知识性错误】把 3 吨当成 1 吨减，进率概念未建立" })).toBe("knowledge");
        expect(classifyErrorCause({ mistakeAnalysis: "【主因：审题偏差】把后两个班共捐 543 本误读成每班" })).toBe("reading");
        expect(classifyErrorCause({ mistakeAnalysis: "【主因：方法与思路缺失】未画线段图进行位置分类讨论" })).toBe("method");
        expect(classifyErrorCause({ mistakeAnalysis: "【主因：计算或书写失误】末尾 0 漏补，25×6 进位漏加" })).toBe("calculation");
        expect(classifyErrorCause({ mistakeStatus: "cannot_solve" })).toBe("method");
    });

    it("掌握度概率正确映射到四级刻度", () => {
        expect(classifyMasteryBucket({ masteryProbability: 0.2 })).toBe("weak");
        expect(classifyMasteryBucket({ masteryProbability: 0.55 })).toBe("pass");
        expect(classifyMasteryBucket({ masteryProbability: 0.78 })).toBe("good");
        expect(classifyMasteryBucket({ masteryProbability: 0.92 })).toBe("mastered");
        expect(classifyMasteryBucket({ masteryLevel: 2 })).toBe("mastered");
        expect(classifyMasteryBucket({})).toBe("weak");
    });

    it("闯关等级随练习量递进", () => {
        expect(computeWorkbenchLevelIndex(0)).toBe(0);
        expect(computeWorkbenchLevelIndex(4)).toBe(1);
        expect(computeWorkbenchLevelIndex(10)).toBe(2);
        expect(computeWorkbenchLevelIndex(20)).toBe(3);
    });

    it("Word 导出包含 A4 学生卷与分页家长解析", () => {
        const html = buildExamWordHtml({
            title: "三年级数学 · 今日巩固练习",
            createdAt: "2026-12-01T10:00:00.000Z",
            questions: [
                {
                    id: "q1",
                    order: 1,
                    errorItemId: "e1",
                    sourceShortId: "abc",
                    sourceSeqNo: 1,
                    notebookName: "数学",
                    status: "ready",
                    questionText: "6 × 600 = ___",
                    answerText: "3600",
                    analysis: "先算 6×6=36，再补两个 0",
                    figureSvg: null,
                    figureImage: null,
                    figureSource: "svg",
                    figureScale: 100,
                    figureAlign: "center",
                    answerSpacePx: 60,
                    score: null,
                    questionType: "calculation",
                    error: null,
                    attempts: [],
                },
            ],
        }, "2026-12-01");

        expect(html).toContain("三年级数学 · 今日巩固练习");
        expect(html).toContain("6 × 600 = ___");
        expect(html).toContain("page-break-before:always");
        expect(html).toContain("答案与解析（家长讲评用）");
        expect(html).toContain("3600");
    });

    it("青岛版 2025 秋修订版三上数学对齐 8 个单元且版本表完整", () => {
        expect(QINGDAO_TEXTBOOK_VERSIONS).toHaveLength(7);
        expect(QINGDAO_MATH_G3U_UNITS).toHaveLength(8);
        expect(QINGDAO_MATH_CURRICULUM["三年级上"]).toHaveLength(8);
        expect(QINGDAO_MATH_CURRICULUM["三年级上"][4].chapter).toContain("富饶的大海");
        expect(QINGDAO_MATH_CURRICULUM["三年级上"][5].chapter).toContain("轴对称、平移和旋转");
    });

    it("4 模块主导航全部拥有中英文翻译且将录题归入首页工作台", () => {
        expect(WORKBENCH_NAV_ITEMS).toHaveLength(4);
        for (const item of WORKBENCH_NAV_ITEMS) {
            expect(translations.zh.nav[item.key]).toBeTruthy();
            expect(translations.en.nav[item.key]).toBeTruthy();
        }
        expect(WORKBENCH_NAV_ITEMS[0].match("/")).toBe(true);
        expect(WORKBENCH_NAV_ITEMS[0].match("/add")).toBe(true);
        expect(WORKBENCH_NAV_ITEMS[1].match("/notebooks/123")).toBe(true);
        expect(WORKBENCH_NAV_ITEMS[2].match("/exams/123")).toBe(true);
        expect(WORKBENCH_NAV_ITEMS[2].match("/banks")).toBe(true);
        expect(WORKBENCH_NAV_ITEMS[3].match("/stats")).toBe(true);
    });

    it("孩子当前年级支持按寒暑假自动推演升级（三上 → 寒假后三下 → 九月四上）", () => {
        const dec2026 = new Date("2026-12-02T04:00:00.000Z");
        const resolved = computeEnrollmentFromGradeSemester("三年级上", dec2026, "Asia/Shanghai");
        expect(resolved).toEqual({
            educationStage: "primary",
            enrollmentYear: 2024,
            fixedGradeSemester: null,
            autoPromote: true,
        });

        // 2026 年 12 月：三年级上
        expect(calculateGrade("primary", 2024, dec2026, "zh", "Asia/Shanghai")).toBe("三年级上");
        // 2027 年 2 月寒假后：自动升级为三年级下
        const feb2027 = new Date("2027-02-20T04:00:00.000Z");
        expect(calculateGrade("primary", 2024, feb2027, "zh", "Asia/Shanghai")).toBe("三年级下");
        // 2027 年 9 月新学年：自动升级为四年级上
        const sep2027 = new Date("2027-09-02T04:00:00.000Z");
        expect(calculateGrade("primary", 2024, sep2027, "zh", "Asia/Shanghai")).toBe("四年级上");

        // 下一次自动升级预报
        expect(getNextGradePromotion("primary", 2024, dec2026, "Asia/Shanghai")).toEqual({
            nextGradeSemester: "三年级下",
            promoteMonth: 2,
        });
        expect(getNextGradePromotion("primary", 2024, feb2027, "Asia/Shanghai")).toEqual({
            nextGradeSemester: "四年级上",
            promoteMonth: 9,
        });
    });
});
