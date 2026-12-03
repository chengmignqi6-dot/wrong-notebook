import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/lib/frontend-logger", () => ({ frontendLogger: { error: vi.fn() } }));

import { cleanMarkdown } from "@/lib/markdown-utils";
import { buildQuestionSummary } from "@/lib/question/question-summary";
import { truncateQuestionPreview } from "@/lib/question/question-preview";
import { expandVerticalPrompts, parseVerticalBlock, summarizeVerticalBlock } from "@/lib/markdown-vertical";
import { MarkdownRenderer } from "@/components/markdown-renderer";

describe("表格、公式、竖式渲染与卡片摘要清洗", () => {
    const TABLE_STEM = [
        "| 乘数 | 106 | 9 | 6 | 358 |",
        "|---|---|---|---|---|",
        "| 乘数 | 5 | 26 | 134 | 3 |",
        "| 积 | ____ | ____ | ____ | ____ |",
    ].join("\n");

    it("列表摘要彻底清除 Markdown 管道表格的 | 与 --- 语法", () => {
        const cleaned = cleanMarkdown(TABLE_STEM);
        expect(cleaned).not.toContain("|");
        expect(cleaned).not.toContain("---");
        expect(cleaned).toContain("乘数：106、9、6、358");
        expect(cleaned).toContain("积：____");

        const parts = buildQuestionSummary(TABLE_STEM, 80);
        const text = parts.map((p) => (p.type === "text" ? p.value : p.tex)).join("");
        expect(text).not.toContain("|");
        expect(text).not.toContain("---");

        const preview = truncateQuestionPreview(TABLE_STEM, 60);
        expect(preview).not.toBeNull();
        expect(preview).not.toContain("|");
        expect(preview).not.toContain("---");
    });

    it("含公式的防错提醒截断时不会截断到半个公式，也不泄漏 $ 或反斜杠", () => {
        const tip = "错误在第3列：两个乘数分别是6和134，正确积应为 $6\\times134=804$，学生写成792。$792\\div6=132$，可能是把134误看成132。";
        const parts = buildQuestionSummary(tip, 40);
        for (const part of parts) {
            if (part.type === "text") {
                expect(part.value).not.toContain("$");
                expect(part.value).not.toContain("\\");
            }
        }
    });

    it("竖式题自动展开为竖式渲染块，且卡片摘要压缩为单行算式", () => {
        const stem = "8. 用竖式计算。 328＋172＝";
        const expanded = expandVerticalPrompts(stem);
        expect(expanded).toContain("```vertical");
        expect(expanded).toContain("328");
        expect(expanded).toContain("+ 172");

        const block = parseVerticalBlock("328\n+ 172\n-----\n500");
        expect(block.lines).toHaveLength(4);
        expect(block.lines[1]).toMatchObject({ kind: "row", operator: "+", value: "172" });
        expect(block.lines[2]).toMatchObject({ kind: "rule" });
        expect(summarizeVerticalBlock("328\n+ 172\n-----\n500")).toBe("328 + 172 = 500");

        const html = renderToStaticMarkup(<MarkdownRenderer content={stem} />);
        expect(html).toContain("tabular-nums");
        expect(html).toContain("328");
        expect(html).toContain("172");
        expect(html).not.toContain("```vertical");
    });

    it("MarkdownRenderer 正常渲染 GFM 表格与 KaTeX 公式", () => {
        const html = renderToStaticMarkup(<MarkdownRenderer content={TABLE_STEM} />);
        expect(html).toContain("<table");
        expect(html).toContain("106");
        expect(html).not.toContain("|---|---|");
    });
});
