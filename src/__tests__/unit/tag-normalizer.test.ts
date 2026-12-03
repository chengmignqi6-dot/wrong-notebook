import { describe, it, expect } from "vitest";
import { normalizeTagKey, extractTagBaseKey, matchCanonicalSystemTag } from "@/lib/tags/tag-normalizer";
import { normalizeQuestionType } from "@/lib/question/question-type";
import { buildWeakTags, type WeakTagSourceItem } from "@/lib/tags/weak-tags";

const QINGDAO_SYSTEM_TAGS = [
    { id: "sys-1", name: "三位数乘一位数（连续进位）" },
    { id: "sys-2", name: "三位数乘一位数（中间有0）" },
    { id: "sys-3", name: "三位数乘一位数（末尾有0）" },
    { id: "sys-4", name: "两位数乘一位数（进位）" },
    { id: "sys-5", name: "整十整百数乘除一位数（末尾补0·数量级）" },
    { id: "sys-6", name: "0的乘法（任何数乘0得0）" },
    { id: "sys-7", name: "间隔问题（上楼/锯木头/敲钟）" },
    { id: "sys-8", name: "解决问题（共/每辨析）" },
];

describe("tag-normalizer", () => {
    it("统一空白、全半角括号与间隔号", () => {
        expect(normalizeTagKey("0 的乘法 (任何数乘 0 得 0)")).toBe(normalizeTagKey("0的乘法（任何数乘0得0）"));
        expect(normalizeTagKey("整十整百数乘除一位数（末尾补0 · 数量级）")).toBe(
            normalizeTagKey("整十整百数乘除一位数（末尾补0·数量级）"),
        );
    });

    it("将带细分后缀或标点差异的变体归并到标准系统标签", () => {
        expect(matchCanonicalSystemTag("三位数乘一位数（中间有 0 · 进位）", QINGDAO_SYSTEM_TAGS)?.id).toBe("sys-2");
        expect(matchCanonicalSystemTag("三位数乘一位数（末尾有 0 · 数量级）", QINGDAO_SYSTEM_TAGS)?.id).toBe("sys-3");
        expect(matchCanonicalSystemTag("三位数乘一位数（末尾有0·进位）", QINGDAO_SYSTEM_TAGS)?.id).toBe("sys-3");
        expect(matchCanonicalSystemTag("两位数乘一位数（进位 · 整十数）", QINGDAO_SYSTEM_TAGS)?.id).toBe("sys-4");
        expect(matchCanonicalSystemTag("间隔问题（上楼 / 锯木头 / 敲钟 · 段数－1）", QINGDAO_SYSTEM_TAGS)?.id).toBe("sys-7");
        expect(matchCanonicalSystemTag("间隔问题（锯木头 / 敲钟 · 逆向）", QINGDAO_SYSTEM_TAGS)?.id).toBe("sys-7");
        expect(matchCanonicalSystemTag("解决问题（共 / 每辨析）", QINGDAO_SYSTEM_TAGS)?.id).toBe("sys-8");
        expect(extractTagBaseKey("三位数乘一位数（中间有 0 · 进位）")).toBe("三位数乘一位数（中间有0）");
    });

    it("统计聚合把历史 default 与标准 qingdao 同名标签合并为一柱（4 + 2 = 6）", () => {
        const items: WeakTagSourceItem[] = [
            ...Array.from({ length: 4 }, (_, i) => ({
                id: `q-${i}`,
                subjectId: "sub-math",
                subjectName: "数学",
                masteryProbability: null,
                tags: [{ name: "三位数乘一位数（连续进位）", tagSet: "qingdao", isSystem: true }],
                practiceRecordCount: 0,
                recentResults: [],
            })),
            ...Array.from({ length: 2 }, (_, i) => ({
                id: `d-${i}`,
                subjectId: "sub-math",
                subjectName: "数学",
                masteryProbability: null,
                tags: [{ name: "三位数乘一位数 (连续进位)", tagSet: "default", isSystem: false }],
                practiceRecordCount: 0,
                recentResults: [],
            })),
        ];

        const result = buildWeakTags(items, { masteryThreshold: 50 });
        expect(result).toHaveLength(1);
        expect(result[0].tag).toBe("三位数乘一位数（连续进位）");
        expect(result[0].tagSet).toBe("qingdao");
        expect(result[0].total).toBe(6);
        expect(result[0].unmastered).toBe(6);
    });
});

describe("question-type 别名规范化", () => {
    it("把口算/笔算/竖式/列式计算统一为 calculation，应用/解决问题统一为 solution", () => {
        for (const alias of ["口算", "口算题", "笔算", "笔算题", "竖式", "竖式计算", "列式计算", "脱式计算", "混合运算", "估算"]) {
            expect(normalizeQuestionType(alias)).toBe("calculation");
        }
        for (const alias of ["应用", "应用题", "解决问题", "综合应用题", "问答题"]) {
            expect(normalizeQuestionType(alias)).toBe("solution");
        }
    });
});
