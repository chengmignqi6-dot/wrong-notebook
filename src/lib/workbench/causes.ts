/**
 * 学习工作台公共纯函数：
 * 1. 四大错因分类（计算或书写失误 / 审题偏差 / 方法与思路缺失 / 知识性错误）
 * 2. 掌握度四级刻度映射（薄弱 / 待巩固 / 良好 / 精通）
 */

export type ErrorCauseKey = "calculation" | "reading" | "method" | "knowledge";

export interface MasteryBuckets {
    weak: number;
    pass: number;
    good: number;
    mastered: number;
}

/** 学情画像中可点击、可直达原题的结构化防错经验条目 */
export interface WorkbenchTipItem {
    errorItemId: string;
    /** 提炼出的完整「一句话防错动作」，不截断、可直接照着做 */
    action: string;
    /** 对应原题的完整错因分析，供按需展开回看 */
    detail: string;
    cause: ErrorCauseKey;
    subjectId: string | null;
    tags: string[];
    shortId: string | null;
}

const EXPLICIT_ACTION_PATTERN = /(?:防错提醒|防错动作|防错经验|易错动作|易错提醒|避坑提醒|避坑动作|下次注意|解题提醒|改进建议|建议)[：:]\s*([^\n]+)/;
const ACTIONABLE_SENTENCE_PATTERN = /(先[^。！？\n]{2,20}再|务必|切记|注意|检查|验算|对齐|进位|退位|圈出|画图|倒推|按顺序|不要把|别忘)/;

const CAUSE_FALLBACK_ACTIONS: Record<ErrorCauseKey, (tag?: string) => string> = {
    calculation: (tag) => tag
        ? `做「${tag}」时列清竖式数位并标出进退位，算完立刻逆运算验算一遍。`
        : "列清竖式数位并随手标出进退位，算完每一空立刻逆运算检查。",
    reading: (tag) => tag
        ? `做「${tag}」前先圈出数字、单位和最后问句，确认题目要求再列式。`
        : "动笔前先圈出已知条件、单位和问题关键词，避免看漏或答偏。",
    method: (tag) => tag
        ? `遇到「${tag}」先画图或分步列出中间量，理清先后顺序再代入数字。`
        : "先用画图或分步法理清数量关系和先后顺序，再开始列式计算。",
    knowledge: (tag) => tag
        ? `先回看「${tag}」的课本概念与换算/运算规则，再做 2 道基础题巩固。`
        : "先对照课本把核心概念与规则讲顺，再用同类基础题稳固一遍。",
};

/**
 * 从某道错题的 mistakeAnalysis 流水账中提炼一句真正可执行、可迁移的「一句话防错动作」：
 * 1. 优先提取显式的「防错提醒 / 易错动作 / 建议：…」整句（完整保留，不截断）
 * 2. 其次查找包含明确可执行动作词的句子
 * 3. 若整段仅为单题流水账，则按知识点与主因生成一条通用防错动作，原题流水账留作可展开详情
 */
export function extractPreventionAction(
    mistakeAnalysis: string,
    cause: ErrorCauseKey,
    primaryTag?: string,
): string {
    const cleaned = mistakeAnalysis
        .replace(/^【主因[：:][^】]+】\s*/, "")
        .replace(/\s+/g, " ")
        .trim();
    if (!cleaned) {
        return CAUSE_FALLBACK_ACTIONS[cause](primaryTag);
    }

    const explicitMatch = cleaned.match(EXPLICIT_ACTION_PATTERN);
    if (explicitMatch?.[1]) {
        const extracted = explicitMatch[1].trim();
        if (extracted.length >= 6) {
            return extracted;
        }
    }

    // 拆句寻找带明确行动指令的短句（避免选入过长的流水账讲解）
    const sentences = cleaned
        .split(/(?<=[。！？；;])/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 8 && s.length <= 68);
    const actionable = sentences.find(
        (s) => ACTIONABLE_SENTENCE_PATTERN.test(s) && !/^(?:学生|第[一二三四五六七八九十\d]+(?:空|列|步|题)|错误在)/.test(s),
    );
    if (actionable) {
        return actionable;
    }

    return CAUSE_FALLBACK_ACTIONS[cause](primaryTag);
}

/**
 * 将错题的错因分析文本与作答状态归类到四大主因。
 * 优先级：显式主因标签 > 知识性错误 > 审题偏差 > 方法与思路缺失 > 计算或书写失误。
 */
export function classifyErrorCause(input: {
    mistakeAnalysis?: string | null;
    mistakeStatus?: string | null;
    questionType?: string | null;
}): ErrorCauseKey {
    const text = (input.mistakeAnalysis || "").trim();
    if (/知识性错误|概念|进率|定义|公式记忆|公式混淆|未建立|不懂|不会/.test(text)) {
        return "knowledge";
    }
    if (/审题偏差|审题|看错|漏看|误读|问法|关键词|单位换算遗漏|答句/.test(text)) {
        return "reading";
    }
    if (/方法与思路缺失|思路|方法|分类讨论|画图|线段图|模型|策略|步骤缺失|无从下手/.test(text)) {
        return "method";
    }
    if (/计算或书写失误|计算|进位|退位|补0|补 0|口诀|抄错|笔误|粗心|书写|算错/.test(text)) {
        return "calculation";
    }
    if (input.mistakeStatus === "cannot_solve") {
        return "method";
    }
    return "calculation";
}

/** 从掌握概率（0~1）与掌握状态映射到小猿 T6 四级掌握刻度 */
export function classifyMasteryBucket(input: {
    masteryProbability?: number | null;
    masteryLevel?: number | null;
}): keyof MasteryBuckets {
    const prob = input.masteryProbability;
    if (typeof prob === "number" && Number.isFinite(prob)) {
        if (prob >= 0.85) return "mastered";
        if (prob >= 0.7) return "good";
        if (prob >= 0.4) return "pass";
        return "weak";
    }
    if ((input.masteryLevel ?? 0) >= 2) return "mastered";
    if ((input.masteryLevel ?? 0) === 1) return "pass";
    return "weak";
}

/** 根据已练习次数计算闯关等级索引（0~3） */
export function computeWorkbenchLevelIndex(completedCount: number): 0 | 1 | 2 | 3 {
    if (completedCount >= 18) return 3;
    if (completedCount >= 10) return 2;
    if (completedCount >= 4) return 1;
    return 0;
}
