import { describe, it, expect } from "vitest";
import {
    verifyArithmeticExpressions,
    validateQuestionArithmetic,
    sanitizeWrongAnswerText,
    formatArithmeticMismatchHint,
} from "@/lib/ai/fact-check";

describe("verifyArithmeticExpressions & validateQuestionArithmetic", () => {
    it("拦截解析与错因分析中的算术错误（如 128+128+128=374）", () => {
        const m1 = verifyArithmeticExpressions("运动鞋价格：$128+128+128=374$ 元。", { field: "analysis" });
        expect(m1).toHaveLength(1);
        expect(m1[0].expected).toBe(384);
        expect(m1[0].actual).toBe(374);

        const m2 = validateQuestionArithmetic({
            analysis: "正确算法：$128\\times 3 = 384$。",
            mistakeAnalysis: "本题应算 128+128+128=374，所以第二空错了。",
        });
        expect(m2).toHaveLength(1);
        expect(m2[0].field).toBe("mistakeAnalysis");
        expect(formatArithmeticMismatchHint(m2, "zh")).toContain("应为 384");
    });

    it("放行正确的算术等式（含 LaTeX、分数、幂运算、连续等式）", () => {
        const text = [
            "对折 3 次后为 \\(2^3=8\\) 段；",
            "第 3 列：$6\\times 134 = 804$；",
            "运动鞋：$128\\times 3 = 384$ 元，$384 - 128 = 256$ 元；",
            "连续等式：$307\\times 2\\times 4 = 307\\times 8 = 2456$；",
            "分数：$\\frac{1}{2} + \\frac{1}{2} = 1$。",
        ].join("\n");
        expect(verifyArithmeticExpressions(text, { field: "analysis" })).toEqual([]);
    });

    it("错因分析中明确引用学生错误算式时放行，但 AI 自己给出错误正确解仍拦截", () => {
        const ok = verifyArithmeticExpressions(
            "学生算成 328+172=410，正确应为 328+172=500。",
            { field: "mistakeAnalysis", allowStudentErrorAttribution: true },
        );
        expect(ok).toEqual([]);

        const bad = verifyArithmeticExpressions(
            "学生算成 328+172=410，正确应为 328+172=490。",
            { field: "mistakeAnalysis", allowStudentErrorAttribution: true },
        );
        expect(bad).toHaveLength(1);
        expect(bad[0].expected).toBe(500);
        expect(bad[0].actual).toBe(490);
    });

    it("跳过含变量方程、单位换算和带余数除法", () => {
        const text = "设未知数 x + 3 = 10；单位换算 1分米 = 10厘米；带余除法 10 ÷ 3 = 3...1，10 ÷ 3 = 3 余 1。";
        expect(verifyArithmeticExpressions(text, { field: "analysis" })).toEqual([]);
    });
});

describe("sanitizeWrongAnswerText", () => {
    it("过滤空白与占位词", () => {
        expect(sanitizeWrongAnswerText("", "1+1=")).toBeNull();
        expect(sanitizeWrongAnswerText("   ", "1+1=")).toBeNull();
        expect(sanitizeWrongAnswerText("无", "1+1=")).toBeNull();
        expect(sanitizeWrongAnswerText("未作答", "1+1=")).toBeNull();
        expect(sanitizeWrongAnswerText("未记录", "1+1=")).toBeNull();
    });

    it("把原题题干塞进错误解答原文时置为 null", () => {
        const stem = "8. 用竖式计算。 328＋172＝";
        expect(sanitizeWrongAnswerText("用竖式计算。 328＋172＝", stem)).toBeNull();
        expect(sanitizeWrongAnswerText("8. 用竖式计算。328＋172＝", stem)).toBeNull();

        const wordProblem = "一个书包 $128$ 元，一双运动鞋的价格是一个书包的 $3$ 倍，一双运动鞋的价格是 ____ 元。";
        expect(
            sanitizeWrongAnswerText("一个书包 128 元，一双运动鞋的价格是一个书包的 3 倍，一双运动鞋的价格是 元。", wordProblem),
        ).toBeNull();
    });

    it("保留真实的学生错误作答", () => {
        expect(sanitizeWrongAnswerText("384；346", "一个书包 128 元...")).toBe("384；346");
        expect(sanitizeWrongAnswerText("410", "8. 用竖式计算。 328＋172＝")).toBe("410");
    });
});
