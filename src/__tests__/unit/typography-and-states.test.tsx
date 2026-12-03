import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Inbox } from "lucide-react";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { ImportTaskCard } from "@/components/import-tasks/import-task-card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatsEmpty } from "@/components/stats/stats-state";
import { ProgressFeedback } from "@/components/ui/progress-feedback";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { TimeZoneProvider } from "@/contexts/TimeZoneContext";
import { QuestionNumberingProvider } from "@/contexts/QuestionNumberingContext";
import { cleanMarkdown } from "@/lib/markdown-utils";
import { estimateSingleTaskEta, estimateBatchRemainingSeconds, formatEtaText } from "@/lib/import/import-eta";
import type { ImportTaskSummary } from "@/lib/import/import-task-types";

let container: HTMLDivElement;
let root: Root;

function Providers({ children }: { children: React.ReactNode }) {
    return (
        <LanguageProvider>
            <TimeZoneProvider initialTimeZone="Asia/Shanghai">
                <QuestionNumberingProvider>
                    {children}
                </QuestionNumberingProvider>
            </TimeZoneProvider>
        </LanguageProvider>
    );
}

beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
});

async function renderNode(node: React.ReactNode) {
    await act(async () => {
        root.render(<Providers>{node}</Providers>);
    });
}

function makeTask(overrides: Partial<ImportTaskSummary> = {}): ImportTaskSummary {
    return {
        id: "task-1",
        status: "saved",
        mode: "auto",
        subjectId: "sub-1",
        targetSubjectId: "sub-1",
        excerpt: null,
        batchId: null,
        batchItemKey: null,
        notebookName: "小学数学",
        errorItemId: "item-1",
        errorItemShortId: "ABC123",
        errorItemSeqNo: 1001,
        duplicate: false,
        hasResult: true,
        error: null,
        unread: false,
        attempts: 1,
        createdAt: "2026-12-02T08:00:00.000Z",
        finishedAt: null,
        timings: {},
        ...overrides,
    };
}

describe("双轨阅读排版与数学零源码泄露", () => {
    it("cleanMarkdown 彻底净化 LaTeX、Markdown 表格、粗体与未闭合竖式代码块", () => {
        const raw = [
            "**计算题**：求 $328 \\times 4$ 与 12 \\div 3 及 \\frac{3}{4}",
            "",
            "| 项目 | 数量 |",
            "| --- | --- |",
            "| 苹果 | 12 |",
            "",
            "```vertical",
            "328",
            "× 4",
            "---",
            "1312",
            "```",
        ].join("\n");

        const cleaned = cleanMarkdown(raw);
        expect(cleaned).not.toContain("$");
        expect(cleaned).not.toContain("\\times");
        expect(cleaned).not.toContain("\\div");
        expect(cleaned).not.toContain("\\frac");
        expect(cleaned).not.toContain("**");
        expect(cleaned).not.toContain("```");
        expect(cleaned).not.toContain("|---");
        expect(cleaned).toContain("×");
        expect(cleaned).toContain("÷");
        expect(cleaned).toContain("3/4");
    });

    it("MarkdownRenderer 渲染大字松行距中文、真实表格与小学数位方格竖式，且兜底裸 LaTeX", async () => {
        const content = [
            "用竖式计算：328 \\times 4 =",
            "",
            "```vertical",
            "328",
            "× 4",
            "----",
            "1312",
            "```",
            "",
            "| 数量 | 单价 |",
            "| --- | --- |",
            "| 4 | 328 |",
        ].join("\n");

        await renderNode(<MarkdownRenderer content={content} />);

        const wrapper = container.querySelector(".markdown-content");
        expect(wrapper?.className).toContain("text-[16px]");
        expect(wrapper?.className).toContain("leading-[1.9]");
        expect(container.textContent).not.toContain("\\times");
        expect(container.querySelector("table")).not.toBeNull();
        const vertical = container.querySelector('[data-testid="vertical-arithmetic"]');
        expect(vertical).not.toBeNull();
        expect(vertical?.textContent).toContain("个");
        expect(vertical?.textContent).toContain("十");
        expect(vertical?.textContent).toContain("百");
    });

    it("ImportTaskCard 渲染摘要时不泄露 Markdown / LaTeX 源码", async () => {
        await renderNode(
            <ImportTaskCard
                task={makeTask({
                    excerpt: "**竖式计算** $288 \\times 4 =$ 多少？",
                })}
            />,
        );

        expect(container.querySelector(".katex")).not.toBeNull();
        // 移除 KaTeX 隐藏的 MathML <annotation> 节点后再检查可见文本，确保无任何源码外露
        const clone = container.cloneNode(true) as HTMLElement;
        clone.querySelectorAll(".katex-mathml").forEach((el) => el.remove());
        const visibleText = clone.textContent ?? "";
        expect(visibleText).not.toContain("**");
        expect(visibleText).not.toContain("\\times");
        expect(visibleText).not.toContain("$");
        expect(visibleText).toContain("竖式计算");
        expect(visibleText).toContain("×");
    });
});

describe("空状态与识别进行中/失败中间态", () => {
    it("estimateSingleTaskEta 与 estimateBatchRemainingSeconds 返回平滑进度与友好预计时间且不为负", () => {
        const early = estimateSingleTaskEta("analyzing", 3);
        const late = estimateSingleTaskEta("analyzing", 45);
        expect(early.percent).toBeGreaterThanOrEqual(40);
        expect(early.remainingSeconds).toBeGreaterThan(0);
        expect(late.percent).toBeGreaterThan(early.percent);
        expect(late.remainingSeconds).toBeNull();
        expect(formatEtaText(early.remainingSeconds, "zh")).toContain("预计还需约");
        expect(formatEtaText(null, "zh")).toContain("马上就好");

        const batchRem = estimateBatchRemainingSeconds(3, 1, 10);
        expect(batchRem).toBeGreaterThanOrEqual(3);
    });

    it("ImportTaskCard 识别进行中显示进度条与预计时间，失败态展示原因与重试按钮", async () => {
        const createdAt = "2026-12-02T08:00:00.000Z";
        const now = Date.parse("2026-12-02T08:00:05.000Z");

        await renderNode(
            <ImportTaskCard
                task={makeTask({ status: "analyzing", createdAt })}
                now={now}
            />,
        );
        expect(container.querySelector('[data-testid="import-task-eta"]')?.textContent).toContain("预计还需约");

        await renderNode(
            <ImportTaskCard
                task={makeTask({ status: "failed", error: "AI_CONNECTION_ERROR" })}
                onRetry={vi.fn()}
            />,
        );
        expect(container.textContent).toContain("重新识别");
        expect(container.querySelector("button")).not.toBeNull();
    });

    it("ProgressFeedback 显示三步流程、进度条与预计剩余时间", async () => {
        await renderNode(<ProgressFeedback status="analyzing" />);
        expect(container.querySelector('[data-testid="progress-eta"]')).not.toBeNull();
        expect(container.querySelectorAll("ol li")).toHaveLength(3);
    });

    it("EmptyState compact 与 StatsEmpty 采用紧凑横排布局", async () => {
        await renderNode(
            <>
                <EmptyState compact icon={Inbox} title="还没有练习卷" description="用左侧一键按日期汇总生成" />
                <StatsEmpty icon={Inbox} title="还没有练习记录" description="完成一次复习后会出现在这里" />
            </>,
        );
        expect(container.innerHTML).toContain("sm:flex-row");
        expect(container.innerHTML).not.toContain("py-14");
    });
});
