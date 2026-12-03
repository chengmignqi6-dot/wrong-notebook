import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/contexts/LanguageContext", async () => {
    const { zh } = await import("@/lib/i18n/zh");
    return {
        useLanguage: () => ({ t: zh, language: "zh", setLanguage: vi.fn() }),
    };
});

import type { WorkbenchSummaryData } from "@/contexts/WorkbenchContext";
import { TodayHeroCard } from "@/components/workbench/today-hero-card";
import { TodayFocusCard } from "@/components/workbench/today-focus-card";
import { TodayImpactCard } from "@/components/workbench/today-impact-card";

const SAMPLE_SUMMARY: WorkbenchSummaryData = {
    notebooks: [
        { id: "nb-math", name: "数学", stage: "primary", subjectKey: "math", tagSet: "qingdao", _count: { errorItems: 39 } },
    ],
    totalMistakes: 39,
    todayMistakes: 2,
    dueReviewCount: 37,
    examCount: 0,
    practiceRecordCount: 0,
    levelIndex: 0,
    mastery: { weak: 39, pass: 0, good: 0, mastered: 0 },
    causes: { calculation: 38, reading: 0, method: 1, knowledge: 0 },
    topWeakTags: [
        { name: "三位数乘一位数（连续进位）", count: 6, weakCount: 6 },
        { name: "两位数乘一位数（进位）", count: 4, weakCount: 4 },
        { name: "三位数乘一位数（中间有0）", count: 4, weakCount: 4 },
    ],
    recentTips: [],
};

describe("「今日」页三大问题信息层级与口径一致性", () => {
    it("问题 ①：Hero 准确呈现到期数、与复习页同步说明、文案数字完全一致，且「已稳固」环口径诚实", () => {
        const html = renderToStaticMarkup(
            <TodayHeroCard
                summary={SAMPLE_SUMMARY}
                recorderExpanded={false}
                creatingTodayExam={false}
                onCreateTodayExam={vi.fn()}
                onToggleRecorder={vi.fn()}
            />,
        );
        expect(html).toContain("37");
        expect(html).toContain("道到期");
        expect(html).toContain("与复习页实时同步");
        expect(html).toContain("今日新录 2 道");
        expect(html).toContain("优先攻克「三位数乘一位数（连续进位）」（未掌握 6 题），或按顺序完成这 37 道到期复习。");
        expect(html).toContain("开始今日复习（37）");
        expect(html).toContain("已稳固");
        expect(html).toContain("0 / 39 题");
        expect(html).toContain("再完成 4 次练习或试卷，升至 Lv.2 进阶");
    });

    it("到期清零态文案自然，绝不出现「另有 0 道」等矛盾拼接", () => {
        const cleared: WorkbenchSummaryData = { ...SAMPLE_SUMMARY, dueReviewCount: 0, todayMistakes: 2 };
        const html = renderToStaticMarkup(
            <TodayHeroCard
                summary={cleared}
                recorderExpanded={false}
                creatingTodayExam={false}
                onCreateTodayExam={vi.fn()}
                onToggleRecorder={vi.fn()}
            />,
        );
        expect(html).toContain("今日已清零");
        expect(html).toContain("今天新录的 2 道错题已排入明日复习");
        expect(html).not.toContain("另有 0 道");
    });

    it("问题 ②：先练哪个知识点将 #1 优先突破置顶并直达对应错题筛选链接", () => {
        const html = renderToStaticMarkup(
            <TodayFocusCard summary={SAMPLE_SUMMARY} selectedSubjectId="" />,
        );
        expect(html).toContain("先练哪个知识点");
        expect(html).toContain("#1 优先突破");
        expect(html).toContain("三位数乘一位数（连续进位）");
        expect(html).toContain("未掌握 6 / 共 6 题");
        expect(html).toContain(`/notebooks/nb-math?tag=${encodeURIComponent("三位数乘一位数（连续进位）")}`);
    });

    it("问题 ③：练完有什么变化展示间隔推进、四级刻度与成长阶梯，且底栏不重复堆叠「待复习」", () => {
        const html = renderToStaticMarkup(<TodayImpactCard summary={SAMPLE_SUMMARY} />);
        expect(html).toContain("练完今天有什么变化");
        expect(html).toContain("清零今日 37 道到期题");
        expect(html).toContain("1→2→4→7→15→30 天");
        expect(html).toContain("再练 4 次升至 Lv.2 进阶");
        expect(html).toContain("累计错题");
        expect(html).toContain("今日录入");
        expect(html).toContain("已练试卷");
        expect(html).toContain("/stats?tab=curriculum");
    });
});
