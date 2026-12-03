import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewSession } from "@/components/review/review-session";
import { MasteryPanel } from "@/components/mastery-panel";
import { ActivityHeatmap } from "@/components/stats/activity-heatmap";
import { ParentSnapshotCard } from "@/components/stats/parent-snapshot-card";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { TimeZoneProvider } from "@/contexts/TimeZoneContext";
import { buildParentSummaryNote, evaluateMilestones } from "@/lib/milestones";
import type { WorkbenchSummaryData } from "@/contexts/WorkbenchContext";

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
        currentGradeSemester: "三年级上",
        notebooks: [{ id: "math-1", name: "小学数学" }],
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
    window.localStorage.clear();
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

describe("克制 Aha-Moment 三节点与家长学情小结卡", () => {
    it("evaluateMilestones 与 buildParentSummaryNote 正确判定三个节点并生成真实评语", () => {
        const before = evaluateMilestones({
            currentStreak: 4,
            masteredCount: 0,
            totalMistakes: 37,
            dueReviewCount: 12,
        });
        expect(before.streak7Reached).toBe(false);
        expect(before.streakDaysRemaining).toBe(3);
        expect(before.firstMasteryReached).toBe(false);
        expect(before.todayReviewCleared).toBe(false);

        const after = evaluateMilestones({
            currentStreak: 7,
            masteredCount: 1,
            totalMistakes: 37,
            dueReviewCount: 0,
        });
        expect(after.streak7Reached).toBe(true);
        expect(after.firstMasteryReached).toBe(true);
        expect(after.todayReviewCleared).toBe(true);

        const note = buildParentSummaryNote({
            language: "zh",
            currentStreak: 7,
            masteredCount: 2,
            solidCount: 5,
            totalMistakes: 37,
            topWeakTagName: "三位数乘一位数（连续进位）",
            weakTagCount: 4,
        });
        expect(note).toContain("连续学习 7 天");
        expect(note).toContain("2 道错题练到精通");
    });

    it("节点 ①：今日复习全部完成时展示带 aha-settle / aha-badge-pop 的克制完成卡", async () => {
        mockGet.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20, totalPages: 0 });
        await renderNode(<ReviewSession onClose={vi.fn()} />);

        const card = container.querySelector('[data-testid="aha-review-completed"]');
        expect(card).not.toBeNull();
        expect(card?.className).toContain("aha-settle");
        expect(container.textContent).toContain("今日复习清空");
    });

    it("节点 ②：首次达成精通时 MasteryPanel 展示克制翡翠提示，非精通态保持安静", async () => {
        mockGet.mockResolvedValueOnce({
            records: [],
            masteryStatus: "new",
            masteryProbability: 0.25,
            masteryThreshold: 80,
            masterySource: "estimated",
            masteryReason: null,
            masteryEvaluatedAt: null,
        });

        await renderNode(<MasteryPanel errorItemId="item-weak" />);
        expect(container.querySelector('[data-testid="aha-first-mastery"]')).toBeNull();

        mockGet.mockResolvedValueOnce({
            records: [],
            masteryStatus: "mastered",
            masteryProbability: 0.92,
            masteryThreshold: 80,
            masterySource: "ai",
            masteryReason: null,
            masteryEvaluatedAt: "2026-12-02T10:00:00.000Z",
        });

        await renderNode(<MasteryPanel errorItemId="item-mastered" />);
        const banner = container.querySelector('[data-testid="aha-first-mastery"]');
        expect(banner).not.toBeNull();
        expect(banner?.className).toContain("aha-settle");
        expect(banner?.textContent).toContain("首个薄弱练到精通");
    });

    it("节点 ③：连续学习满 7 天时 ActivityHeatmap 与 ParentSnapshotCard 点亮满 7 天徽记", async () => {
        mockGet.mockResolvedValue({
            days: [{ date: "2026-12-02", errors: 2, practices: 5 }],
            currentStreak: 7,
            longestStreak: 7,
            totalActiveDays: 12,
        });

        await renderNode(<ActivityHeatmap url="/api/stats/activity" />);
        const badge = container.querySelector('[data-testid="aha-streak-7"]');
        expect(badge).not.toBeNull();
        expect(badge?.className).toContain("aha-badge-pop");

        const summary: WorkbenchSummaryData = {
            notebooks: [],
            totalMistakes: 20,
            todayMistakes: 1,
            dueReviewCount: 0,
            examCount: 3,
            practiceRecordCount: 15,
            levelIndex: 2,
            mastery: { weak: 10, pass: 5, good: 3, mastered: 2 },
            causes: { calculation: 15, reading: 2, method: 2, knowledge: 1 },
            topWeakTags: [{ name: "三位数乘一位数（连续进位）", count: 6, weakCount: 4 }],
            recentTips: [],
        };

        await renderNode(<ParentSnapshotCard summary={summary} subjectId="math-1" />);
        expect(container.querySelector('[data-testid="parent-snapshot-card"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="snapshot-streak-7"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="snapshot-first-mastery"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="snapshot-today-cleared"]')).not.toBeNull();
        expect(container.textContent).toContain("三年级上");
        expect(container.textContent).toContain("小学数学");
    });
});
