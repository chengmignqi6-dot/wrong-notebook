import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KnowledgeFilter } from "@/components/knowledge-filter";
import { StatsFilterBar } from "@/components/stats/stats-filter-bar";
import { DragDropArea } from "@/components/upload-zone/drag-drop-area";
import { ImportTaskCard } from "@/components/import-tasks/import-task-card";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { TimeZoneProvider } from "@/contexts/TimeZoneContext";
import { QuestionNumberingProvider } from "@/contexts/QuestionNumberingContext";
import type { ImportTaskSummary } from "@/lib/import/import-task-types";

const mockGet = vi.fn();

vi.mock("@/lib/api-client", () => ({
    apiClient: {
        get: (...args: unknown[]) => mockGet(...args),
    },
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
    usePathname: () => "/stats",
    useSearchParams: () => new URLSearchParams(),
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

describe("像素级精修防回退检查", () => {
    it("KnowledgeFilter 未选具体年级时不渲染禁用的章节/知识点死控件，选定年级后渐进显露章节", async () => {
        mockGet.mockImplementation((url: string) => {
            if (url === "/api/user") {
                return Promise.resolve({ educationStage: "primary", enrollmentYear: 2024 });
            }
            if (url.startsWith("/api/tags")) {
                return Promise.resolve({
                    tags: [
                        {
                            id: "g3",
                            name: "三年级",
                            code: null,
                            isSystem: true,
                            children: [
                                {
                                    id: "c1",
                                    name: "第1章 两三位数乘一位数",
                                    code: null,
                                    isSystem: true,
                                    children: [
                                        { id: "t1", name: "两位数乘一位数", code: null, isSystem: true, children: [] },
                                    ],
                                },
                            ],
                        },
                    ],
                });
            }
            return Promise.resolve({});
        });

        await renderNode(<KnowledgeFilter subjectName="小学数学" tagSet="qingdao" onFilterChange={vi.fn()} />);

        const initialCombos = container.querySelectorAll('[role="combobox"]');
        expect(initialCombos).toHaveLength(1);
        expect(initialCombos[0].hasAttribute("disabled")).toBe(false);

        await renderNode(
            <KnowledgeFilter gradeSemester="三年级" subjectName="小学数学" tagSet="qingdao" onFilterChange={vi.fn()} />,
        );
        expect(container.querySelectorAll('[role="combobox"]')).toHaveLength(2);
    });

    it("StatsFilterBar 在 showRange=false 时隐藏无效的时间范围控件，仅保留学科筛选", async () => {
        mockGet.mockResolvedValue([{ id: "sub-1", name: "小学数学" }]);

        await renderNode(
            <StatsFilterBar showRange={false} range="30d" subject="" onRangeChange={vi.fn()} onSubjectChange={vi.fn()} />,
        );

        expect(mockGet).toHaveBeenCalledWith("/api/notebooks");
        expect(container.querySelector('[role="group"]')).toBeNull();
        expect(container.querySelectorAll('[role="combobox"]')).toHaveLength(1);
    });

    it("DragDropArea 保持紧凑高度，不再硬编码 260px/300px 大留白", async () => {
        await renderNode(
            <DragDropArea
                getRootProps={() => ({})}
                getInputProps={() => ({})}
                isDragActive={false}
                isAnalyzing={false}
            />,
        );

        expect(container.innerHTML).not.toContain("min-h-[260px]");
        expect(container.innerHTML).not.toContain("min-h-[300px]");
    });

    it("ImportTaskCard 使用紧凑横排卡片并保留操作按钮与摘要", async () => {
        const task: ImportTaskSummary = {
            id: "task-1",
            status: "saved",
            mode: "auto",
            subjectId: "sub-1",
            targetSubjectId: "sub-1",
            excerpt: "小明有 128 元，买书花去 45 元",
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
            finishedAt: "2026-12-02T08:00:10.000Z",
            timings: {},
        };

        await renderNode(<ImportTaskCard task={task} onViewItem={vi.fn()} />);

        const card = container.querySelector('[data-testid="import-task-card"]');
        expect(card).not.toBeNull();
        expect(card?.className).toContain("sm:flex-row");
        expect(container.textContent).toContain("小明有 128 元，买书花去 45 元");
        expect(container.querySelector("button")).not.toBeNull();
    });
});
