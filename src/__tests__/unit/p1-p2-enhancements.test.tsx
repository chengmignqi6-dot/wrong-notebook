import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorItemCard } from "@/components/error-list/error-item-card";
import { ExamOnlineSolver } from "@/components/exam/exam-online-solver";
import { TagManagement } from "@/components/tags/tag-management";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { TimeZoneProvider } from "@/contexts/TimeZoneContext";
import { QuestionNumberingProvider } from "@/contexts/QuestionNumberingContext";
import type { ErrorItemSummary, ExamQuestionDetail } from "@/types/api";

const mockGet = vi.fn();
const mockPost = vi.fn();

vi.mock("@/lib/api-client", () => ({
    apiClient: {
        get: (...args: unknown[]) => mockGet(...args),
        post: (...args: unknown[]) => mockPost(...args),
        delete: vi.fn(),
    },
}));

vi.mock("@/contexts/WorkbenchContext", () => ({
    useWorkbench: () => ({
        notebooks: [
            { id: "math-1", name: "小学数学", tagSet: "qingdao", _count: { errorItems: 37 } },
            { id: "cn-1", name: "小学语文", tagSet: "default", _count: { errorItems: 0 } },
        ],
    }),
}));

vi.mock("@/components/handwriting-canvas", () => ({
    HandwritingCanvas: ({ onChange }: { onChange: (url: string | null) => void }) => (
        <button type="button" data-testid="mock-canvas-draw" onClick={() => onChange("data:image/png;base64,abc")}>
            draw
        </button>
    ),
}));

vi.mock("@/components/tags/tag-usage-stats", () => ({
    TagUsageStats: () => <div data-testid="mock-tag-usage" />,
}));

vi.mock("@/components/tags/standard-tags", () => ({
    StandardTags: ({ tagSet }: { tagSet: string }) => <div data-testid="active-tagset">{tagSet}</div>,
}));

vi.mock("@/components/tags/custom-tags", () => ({
    CustomTags: () => <div />,
}));

vi.mock("@/lib/feedback", () => ({
    toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
    confirmDialog: vi.fn(),
}));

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

describe("P1 & P2 体验增强验证", () => {
    it("P1-1: ExamOnlineSolver 批改后直接显示「下一题」与错题「清空再写」大按钮", async () => {
        const questions: ExamQuestionDetail[] = [
            {
                id: "q1",
                order: 1,
                status: "ready",
                questionText: "12 × 3 = ?",
                answerText: "36",
                analysis: "12×3=36",
                questionType: "calculation",
                errorItemId: "e1",
                attempts: [],
            },
            {
                id: "q2",
                order: 2,
                status: "ready",
                questionText: "25 × 4 = ?",
                answerText: "100",
                analysis: "25×4=100",
                questionType: "calculation",
                errorItemId: "e2",
                attempts: [],
            },
        ] as unknown as ExamQuestionDetail[];

        mockPost.mockResolvedValue({ correct: false, reason: "个位算错了" });

        await renderNode(<ExamOnlineSolver paperId="p1" questions={questions} onGraded={vi.fn()} />);

        // 在手写画板画一笔并提交批改
        const drawBtn = container.querySelector('[data-testid="mock-canvas-draw"]') as HTMLButtonElement;
        await act(async () => drawBtn.click());
        const submitBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("提交"));
        expect(submitBtn).toBeDefined();
        await act(async () => submitBtn!.click());

        // 反馈卡直接出现「下一题」与「清空再写」
        expect(container.querySelector('[data-testid="exam-feedback-next"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="exam-feedback-retry"]')).not.toBeNull();

        // 点「下一题」直接切到第 2 题
        await act(async () => (container.querySelector('[data-testid="exam-feedback-next"]') as HTMLButtonElement).click());
        expect(container.textContent).toContain("25 × 4");
    });

    it("P1-2: ErrorItemCard 在错题本列表中展示逾期/到期轻色标，hideDueBadge 时隐藏避免重复", async () => {
        const overdueItem: ErrorItemSummary = {
            id: "item-1",
            shortId: "ABC123",
            seqNo: 1001,
            questionText: "计算 328 × 4",
            mistakeStatus: "wrong_attempt",
            knowledgePoints: null,
            difficultyStars: 3,
            masteryStatus: "new",
            masteryProbability: 0.2,
            createdAt: "2026-11-25T08:00:00.000Z",
            questionType: "calculation",
            tags: [{ name: "三位数乘一位数（连续进位）" }],
            nextReviewAt: "2026-11-26T00:00:00.000Z",
            isReviewDue: true,
        };

        await renderNode(
            <ErrorItemCard
                item={overdueItem}
                selectMode={false}
                selected={false}
                onToggleSelect={vi.fn()}
                selectedTag={null}
                onTagClick={vi.fn()}
            />,
        );
        expect(container.querySelector('[data-testid="card-due-badge"]')?.textContent).toContain("逾期");

        await renderNode(
            <ErrorItemCard
                item={overdueItem}
                selectMode={false}
                selected={false}
                onToggleSelect={vi.fn()}
                selectedTag={null}
                onTagClick={vi.fn()}
                hideDueBadge
            />,
        );
        expect(container.querySelector('[data-testid="card-due-badge"]')).toBeNull();
    });

    it("P1-3: TagManagement 自动默认选中孩子当前在用的教材标签体系（qingdao）", async () => {
        mockGet.mockImplementation((url: string) => {
            if (url.includes("tagSetsOnly=true")) {
                return Promise.resolve({ tagSets: ["default", "qingdao"] });
            }
            return Promise.resolve({ stats: [] });
        });

        await renderNode(<TagManagement />);
        expect(container.querySelector('[data-testid="active-tagset"]')?.textContent).toBe("qingdao");
    });
});
