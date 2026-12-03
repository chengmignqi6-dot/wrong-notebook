/**
 * 三大克制 Aha-Moment 里程碑判定与状态辅助（前后端共用纯函数 + 可选浏览器去重）。
 * 只覆盖三个情绪峰值节点：
 * 1. 今日复习全部完成
 * 2. 第一个知识点/错题从「薄弱」变「精通」
 * 3. 连续学习满 7 天
 */

export const STREAK_MILESTONE_DAYS = 7;

export interface MilestoneSnapshot {
    /** 连续学习是否已满 7 天 */
    streak7Reached: boolean;
    /** 距离满 7 天还差几天（已满则为 0） */
    streakDaysRemaining: number;
    /** 是否已经达成至少 1 道题 / 知识点从薄弱练到精通 */
    firstMasteryReached: boolean;
    /** 今日到期复习是否已全部清空（且错题本非空） */
    todayReviewCleared: boolean;
}

export function evaluateMilestones(input: {
    currentStreak: number;
    masteredCount: number;
    totalMistakes: number;
    dueReviewCount: number;
}): MilestoneSnapshot {
    const safeStreak = Math.max(0, Math.floor(input.currentStreak));
    const safeMastered = Math.max(0, Math.floor(input.masteredCount));
    return {
        streak7Reached: safeStreak >= STREAK_MILESTONE_DAYS,
        streakDaysRemaining: Math.max(0, STREAK_MILESTONE_DAYS - safeStreak),
        firstMasteryReached: safeMastered >= 1,
        todayReviewCleared: input.totalMistakes > 0 && input.dueReviewCount === 0,
    };
}

/** 生成家长学情小结卡的一句话成长评语（克制、基于真实数字、不浮夸） */
export function buildParentSummaryNote(input: {
    language: "zh" | "en";
    currentStreak: number;
    masteredCount: number;
    solidCount: number;
    totalMistakes: number;
    topWeakTagName?: string;
    weakTagCount: number;
}): string {
    const { language, currentStreak, masteredCount, solidCount, totalMistakes, topWeakTagName, weakTagCount } = input;
    if (language === "en") {
        if (currentStreak >= STREAK_MILESTONE_DAYS && masteredCount >= 1) {
            return `${currentStreak}-day study streak reached with ${masteredCount} mastered item${masteredCount > 1 ? "s" : ""}. Steady daily review is paying off.`;
        }
        if (currentStreak >= STREAK_MILESTONE_DAYS) {
            return `${currentStreak}-day streak reached — a steady daily review habit is taking shape.`;
        }
        if (masteredCount >= 1 && topWeakTagName) {
            return `${masteredCount} item${masteredCount > 1 ? "s" : ""} moved to mastered; next focus is "${topWeakTagName}".`;
        }
        if (totalMistakes > 0 && weakTagCount === 0) {
            return `All ${solidCount} tracked items are in solid or mastered state.`;
        }
        if (topWeakTagName) {
            return `Focusing on "${topWeakTagName}" next — small daily sessions reduce weak spots faster than cramming.`;
        }
        return "Record a few mistakes or complete a review session to start tracking progress.";
    }

    if (currentStreak >= STREAK_MILESTONE_DAYS && masteredCount >= 1) {
        return `已连续学习 ${currentStreak} 天，并把 ${masteredCount} 道错题练到精通，每天一点点正在稳稳见效。`;
    }
    if (currentStreak >= STREAK_MILESTONE_DAYS) {
        return `已连续坚持 ${currentStreak} 天，稳定的复习节奏已经跑出来了。`;
    }
    if (masteredCount >= 1 && topWeakTagName) {
        return `已有 ${masteredCount} 道错题从薄弱练到精通；接下来盯紧「${topWeakTagName}」，薄弱点会越刷越少。`;
    }
    if (masteredCount >= 1) {
        return `已有 ${masteredCount} 道错题从薄弱练到精通，继续保持每天少量巩固。`;
    }
    if (totalMistakes > 0 && weakTagCount === 0) {
        return `当前薄弱知识点已清空，共 ${solidCount} 道题进入稳固与精通状态。`;
    }
    if (topWeakTagName) {
        return `当前首要突破点是「${topWeakTagName}」（共 ${weakTagCount} 个薄弱点待清零），每天巩固几道就能看到下降。`;
    }
    return "录几道错题或完成一轮复习后，这里会持续记录孩子的稳步变化。";
}

const SEEN_STORAGE_PREFIX = "wn-aha-seen:";

/** 记录某项一次性里程碑是否在当前浏览器已触发过（防重复打扰；无浏览器环境时安全返回 false） */
export function hasSeenAhaMilestone(key: string): boolean {
    if (typeof window === "undefined") return false;
    try {
        return window.localStorage.getItem(`${SEEN_STORAGE_PREFIX}${key}`) === "1";
    } catch {
        return false;
    }
}

export function markAhaMilestoneSeen(key: string): void {
    if (typeof window === "undefined") return;
    try {
        window.localStorage.setItem(`${SEEN_STORAGE_PREFIX}${key}`, "1");
    } catch {
        // 隐私模式或存储受限时静默忽略
    }
}
