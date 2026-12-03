import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("next-auth/react", () => ({
    useSession: () => ({ data: { user: { id: "u1", email: "admin@test.com", role: "admin" } } }),
}));

vi.mock("@/contexts/LanguageContext", async () => {
    const { zh } = await import("@/lib/i18n/zh");
    return {
        useLanguage: () => ({ t: zh, language: "zh", setLanguage: vi.fn() }),
    };
});

vi.mock("@/contexts/TimeZoneContext", () => ({
    useTimeZone: () => ({ timeZone: "Asia/Shanghai", setTimeZone: vi.fn() }),
}));

vi.mock("@/contexts/QuestionNumberingContext", () => ({
    useQuestionNumbering: () => ({ numbering: "shortId", setNumbering: vi.fn() }),
}));

vi.mock("@/contexts/WorkbenchContext", () => ({
    useWorkbench: () => ({
        notebooks: [
            { id: "nb-1", name: "数学", stage: "primary", subjectKey: "math", tagSet: "qingdao", userId: "u1", createdAt: "", updatedAt: "" },
        ],
    }),
}));

import { GeneralSettings } from "@/components/settings/general-settings";
import { TextbookScopeSummary } from "@/components/settings/textbook-scope-summary";
import { AdvancedSettingsPanel } from "@/components/settings/advanced-settings-panel";

describe("设置页按使用者分层呈现", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("第一层教材摘要展示错题本教材体系，不暴露技术字段", () => {
        const html = renderToStaticMarkup(<TextbookScopeSummary />);
        expect(html).toContain("教材版本与错题本体系");
        expect(html).toContain("数学");
        expect(html).toContain("青岛地区教材（2025秋修订）");
    });

    it("第一层日常偏好默认只露语言并折叠低频偏好，不含 AI 超时/时区等部署级项", () => {
        const html = renderToStaticMarkup(<GeneralSettings />);
        expect(html).toContain("更多学习偏好");
        expect(html).not.toContain("AI 分析超时时间");
        expect(html).not.toContain("应用时区");
        // 低频项默认折叠，首屏不渲染展开后的表单控件
        expect(html).toContain('aria-expanded="false"');
        expect(html).not.toContain("question-grade-mode");
        expect(html).not.toContain("自定义卷别分组");
    });

    it("第二层高级/管理员区包含 AI/提示词/系统参数/用户管理/危险操作，且返回日常设置入口清晰", () => {
        const html = renderToStaticMarkup(
            <AdvancedSettingsPanel
                isAdmin={true}
                config={{ aiProvider: "minimax" }}
                setConfig={vi.fn()}
                loading={false}
                saving={false}
                onSave={vi.fn()}
                renderSaveButton={() => null}
                onBack={vi.fn()}
                onNavigate={vi.fn()}
            />,
        );
        expect(html).toContain("返回日常设置");
        expect(html).toContain("AI 提供商");
        expect(html).toContain("提示词");
        expect(html).toContain("系统参数");
        expect(html).toContain("用户管理");
        expect(html).toContain("危险");
    });

    it("非管理员进入高级区时默认看到锁定状态的危险操作门禁，且不渲染管理员页签", () => {
        const html = renderToStaticMarkup(
            <AdvancedSettingsPanel
                isAdmin={false}
                config={{ aiProvider: "minimax" }}
                setConfig={vi.fn()}
                loading={false}
                saving={false}
                onSave={vi.fn()}
                renderSaveButton={() => null}
                onBack={vi.fn()}
                onNavigate={vi.fn()}
            />,
        );
        expect(html).toContain("危险操作已锁定");
        expect(html).toContain("解锁危险操作");
        expect(html).not.toContain("AI 提供商");
        expect(html).not.toContain("清空全部错题");
    });
});
