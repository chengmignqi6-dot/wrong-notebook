import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewSession } from "@/components/review/review-session";
import { QingdaoCurriculumPanel } from "@/components/stats/qingdao-curriculum-panel";
import { LearningPortrait } from "@/components/stats/learning-portrait";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { TimeZoneProvider } from "@/contexts/TimeZoneContext";
import { extractPreventionAction } from "@/lib/workbench/causes";
import type { WorkbenchSummaryData } from "@/contexts/WorkbenchContext";

const mockGet = vi.fn();
const mockPost = vi.fn();

const MOCK_SUMMARY: WorkbenchSummaryData = {
    notebooks: [],
    totalMistakes: 12,
    todayMistakes: 2,
    dueReviewCount: 5,
    examCount: 1,
    practiceRecordCount: 4,
    levelIndex: 1,
    mastery: { weak: 9, pass: 2, good: 1, mastered: 0 },
    causes: { calculation: 11, reading: 1, method: 0, knowledge: 0 },
    topWeakTags: [{ name: "三位数乘一位数（连续进位）", count: 6, weakCount: 5 }],
    recentTips: [
        "【主因：计算或书写失误】在计算三位数乘一位数连续进位时，个位和十位进位数字要写在横线上方小格子里，算完百位后务必检查是否加上了十位进位，最后再做一次估算验算确保数量级正确。",
    ],
    recentTipItems: [
        {
            errorItemId: "item-tip-1",
            action: "倒推时要按从后往前的逆顺序逐步还原，给出去的加回来、拿进来的减回去。",
            detail: "【主因：方法与思路缺失】学生先算出最后每人有8条鱼是正确的，但在倒推原有鱼数时方向反了。防错提醒：倒推时要按从后往前的逆顺序逐步还原，给出去的加回来、拿进来的减回去。",
            cause: "method",
            subjectId: "math-1",
            tags: ["三位数乘一位数（连续进位）"],
            shortId: "XYZ123",
        },
    ],
};

vi.mock("@/lib/api-client", () => ({
    apiClient: {
        get: (...args: unknown[]) => mockGet(...args),
        post: (...args: unknown[]) => mockPost(...args),
        delete: vi.fn(),
    },
}));

vi.mock("@/contexts/WorkbenchContext", () => ({
    useWorkbench: () => ({
        currentGradeSemester: "三年级上",
        notebooks: [{ id: "math-1", name: "小学数学", subjectKey: "math", _count: { errorItems: 12 } }],
        getCachedSummary: () => MOCK_SUMMARY,
        fetchWorkbenchSummary: () => Promise.resolve(MOCK_SUMMARY),
    }),
}));

vi.mock("@/lib/feedback", () => ({
    toast: { success: vi.fn(), error: vi.fn() },
    confirmDialog: vi.fn(),
}));

let container: HTMLDivElement;
let root: Root;

function Providers({ children }: { children: React.ReactNode }) {
    return (
        <LanguageProvider>
            <TimeZoneProvider initialTimeZone="Asia/Shanghai">
                {children}
            </TimeZoneProvider>
        </LanguageProvider>
    );
}

beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    mockGet.mockReset();
    mockPost.mockReset();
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

describe("全局体验体检 P0 修复验证", () => {
    it("ReviewSession 提供 6 格记忆阶梯、按钮间隔预告，以及免打字点选快捷错因提交", async () => {
        mockGet.mockResolvedValue({
            items: [
                {
                    id: "item-1",
                    questionText: "328 × 4 = ?",
                    answerText: "1312",
                    analysis: "注意连续进位",
                    reviewStage: 0,
                    nextReviewAt: "2026-12-02T00:00:00.000Z",
                },
            ],
            total: 1,
            page: 1,
            pageSize: 20,
            totalPages: 1,
        });
        mockPost.mockResolvedValue({ ok: true });

        await renderNode(<ReviewSession onClose={vi.fn()} />);

        expect(container.querySelector('[data-testid="review-memory-ladder"]')).not.toBeNull();
        // 点击查看答案
        const revealBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("查看答案"));
        expect(revealBtn).toBeDefined();
        await act(async () => revealBtn!.click());

        const correctBtn = container.querySelector('[data-testid="review-btn-correct"]');
        const wrongBtn = container.querySelector('[data-testid="review-btn-wrong"]');
        expect(correctBtn?.textContent).toContain("2 天后再见");
        expect(wrongBtn?.textContent).toContain("1 天后重来");

        // 点击「做错了」并点选快捷错因「算错数了」，无需打字即可保存
        await act(async () => (wrongBtn as HTMLButtonElement).click());
        const presetBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "算错数了");
        expect(presetBtn).toBeDefined();
        await act(async () => presetBtn!.click());

        const saveBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("记录错因"));
        expect(saveBtn?.hasAttribute("disabled")).toBe(false);
        await act(async () => saveBtn!.click());

        expect(mockPost).toHaveBeenCalledWith("/api/practice/record", expect.objectContaining({
            errorItemId: "item-1",
            result: "wrong",
            mistakeAnalysis: "算错数了",
        }));
    });

    it("ReviewSession 超过 5 题时按每轮 5 题分组，完成第 5 题弹出小关结算卡并支持继续下一关", async () => {
        const sixItems = Array.from({ length: 6 }, (_, idx) => ({
            id: `item-${idx + 1}`,
            questionText: `第 ${idx + 1} 题：100 + ${idx + 1} = ?`,
            answerText: String(101 + idx),
            analysis: null,
            reviewStage: idx % 3,
            nextReviewAt: "2026-12-02T00:00:00.000Z",
        }));
        mockGet.mockResolvedValue({
            items: sixItems,
            total: 6,
            page: 1,
            pageSize: 20,
            totalPages: 1,
        });
        mockPost.mockResolvedValue({ ok: true });

        await renderNode(<ReviewSession onClose={vi.fn()} />);

        // 顶部为 5 格分段进度条
        const roundBar = container.querySelector('[data-testid="review-mini-round-bar"]');
        expect(roundBar?.children).toHaveLength(5);

        // 连续答对 5 题
        for (let i = 0; i < 5; i++) {
            const revealBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("查看答案"));
            await act(async () => revealBtn!.click());
            const correctBtn = container.querySelector('[data-testid="review-btn-correct"]') as HTMLButtonElement;
            await act(async () => correctBtn.click());
        }

        // 弹出 5 题小关通关结算卡
        const checkpoint = container.querySelector('[data-testid="review-round-checkpoint"]');
        expect(checkpoint).not.toBeNull();
        expect(checkpoint?.textContent).toContain("5 / 5");
        expect(checkpoint?.textContent).toContain("再来 1 题");

        // 点击「再来 1 题」进入第 6 题
        const nextBtn = container.querySelector('[data-testid="review-next-round-btn"]') as HTMLButtonElement;
        await act(async () => nextBtn.click());
        expect(container.textContent).toContain("第 6 题");
    });

    it("QingdaoCurriculumPanel 按薄弱知识点实时渲染 8 单元红绿灯并支持带 tag 钻取", async () => {
        mockGet.mockResolvedValue({
            weakTags: [
                { tag: "三位数乘一位数（连续进位）", unmastered: 5, total: 6, subjectId: "math-1", subjectName: "小学数学" },
            ],
        });

        await renderNode(<QingdaoCurriculumPanel />);

        const unitMap = container.querySelector('[data-testid="qingdao-unit-map"]');
        expect(unitMap).not.toBeNull();
        expect(unitMap?.querySelectorAll('[data-unit-level="red"]').length).toBe(1);
        expect(unitMap?.querySelectorAll('[data-unit-level="green"]').length).toBe(7);
        const drillLink = [...container.querySelectorAll("a")].find((a) => a.getAttribute("href")?.includes("tag="));
        expect(drillLink).toBeDefined();
    });

    it("LearningPortrait 展示主因单句处方与结构化防错经验（可直达原题、直达知识点并展开原题错因）", async () => {
        mockGet.mockResolvedValue({ days: [], currentStreak: 3, longestStreak: 3, totalActiveDays: 3 });

        // 单元测试 extractPreventionAction：显式防错提醒精准提取；纯流水账回退为通用可执行动作
        expect(
            extractPreventionAction(
                "【主因：方法与思路缺失】学生倒推方向错了。防错提醒：倒推时要按从后往前的逆顺序还原。",
                "method",
                "倒推问题",
            ),
        ).toBe("倒推时要按从后往前的逆顺序还原。");
        expect(
            extractPreventionAction(
                "第一空算对了：128×3=384元；第二空应算384-128=256元，学生却填了346。",
                "calculation",
                "三位数加减法",
            ),
        ).toContain("三位数加减法");

        await renderNode(<LearningPortrait />);

        const prescription = container.querySelector('[data-testid="cause-prescription"]');
        expect(prescription?.textContent).toContain("主因聚焦");
        expect(prescription?.textContent).toContain("92%");

        const tipCard = container.querySelector('[data-testid="prevention-tip-item"]');
        expect(tipCard).not.toBeNull();
        // 完整显示一句话防错动作，不截断
        expect(tipCard?.textContent).toContain("倒推时要按从后往前的逆顺序逐步还原，给出去的加回来、拿进来的减回去。");
        // 带直达原题链接与知识点筛选链接
        const itemLink = [...container.querySelectorAll("a")].find((a) => a.getAttribute("href") === "/error-items/item-tip-1");
        const tagLink = [...container.querySelectorAll("a")].find((a) => a.getAttribute("href")?.includes("/notebooks/math-1?tag="));
        expect(itemLink).toBeDefined();
        expect(tagLink).toBeDefined();

        // 默认收起原题错因流水账，点击后展开完整错因
        expect(container.querySelector('[data-testid="prevention-tip-detail"]')).toBeNull();
        const detailToggle = container.querySelector('button[aria-expanded="false"]');
        expect(detailToggle).not.toBeNull();
        await act(async () => (detailToggle as HTMLButtonElement).click());
        expect(container.querySelector('[data-testid="prevention-tip-detail"]')?.textContent).toContain("学生先算出最后每人有8条鱼是正确的");
    });
});
