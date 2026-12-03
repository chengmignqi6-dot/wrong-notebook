/**
 * 识别与导入过程的阶段进度与预计剩余时间估算（前后端共用）。
 * 目标：让孩子和家长都能直观看到当前进行到哪一步、大约还需要等多久，超时时给出安抚提示而非负数或卡死。
 */

export type ImportEtaStage =
    | "reading"
    | "converting"
    | "compressing"
    | "uploading"
    | "splitting"
    | "analyzing"
    | "processing"
    | "saving";

interface StageProfile {
    /** 对应面向用户的三步流程索引（0: 准备图片, 1: AI 识题解析, 2: 整理保存） */
    stepIndex: 0 | 1 | 2;
    /** 该阶段起始百分比 */
    basePercent: number;
    /** 该阶段随时间推移可平滑推进的最高百分比 */
    maxPercent: number;
    /** 典型总预计耗时（秒，从单题开始算起） */
    typicalTotalSeconds: number;
}

const STAGE_PROFILES: Record<ImportEtaStage, StageProfile> = {
    reading: { stepIndex: 0, basePercent: 6, maxPercent: 12, typicalTotalSeconds: 18 },
    converting: { stepIndex: 0, basePercent: 10, maxPercent: 18, typicalTotalSeconds: 20 },
    compressing: { stepIndex: 0, basePercent: 16, maxPercent: 24, typicalTotalSeconds: 18 },
    uploading: { stepIndex: 0, basePercent: 24, maxPercent: 35, typicalTotalSeconds: 16 },
    splitting: { stepIndex: 1, basePercent: 32, maxPercent: 78, typicalTotalSeconds: 22 },
    analyzing: { stepIndex: 1, basePercent: 40, maxPercent: 86, typicalTotalSeconds: 18 },
    processing: { stepIndex: 2, basePercent: 86, maxPercent: 94, typicalTotalSeconds: 18 },
    saving: { stepIndex: 2, basePercent: 92, maxPercent: 98, typicalTotalSeconds: 18 },
};

export interface ImportEtaSummary {
    stepIndex: 0 | 1 | 2;
    percent: number;
    /** 预计剩余秒数；null 表示已超出常规耗时，需要展示安抚文案 */
    remainingSeconds: number | null;
}

/** 计算单题/分题任务的平滑进度与预计剩余秒数 */
export function estimateSingleTaskEta(stage: ImportEtaStage, elapsedSeconds: number): ImportEtaSummary {
    const profile = STAGE_PROFILES[stage];
    const safeElapsed = Math.max(0, Math.floor(elapsedSeconds));

    // 在当前阶段区间内按耗时渐进平滑推进，避免进度条死停在 50% 让人以为卡死
    const span = profile.maxPercent - profile.basePercent;
    const ratio = Math.min(1, safeElapsed / Math.max(profile.typicalTotalSeconds, 1));
    const smoothOffset = Math.round(span * (1 - Math.exp(-2.2 * ratio)));
    const percent = Math.min(profile.maxPercent, profile.basePercent + smoothOffset);

    if (stage === "saving" || stage === "processing") {
        return { stepIndex: profile.stepIndex, percent, remainingSeconds: 3 };
    }

    const remaining = profile.typicalTotalSeconds - safeElapsed;
    if (remaining <= 2) {
        return { stepIndex: profile.stepIndex, percent, remainingSeconds: null };
    }

    return {
        stepIndex: profile.stepIndex,
        percent,
        remainingSeconds: remaining,
    };
}

/** 计算多题批次解析的预计剩余秒数（按每题平均耗时或默认 12 秒/题） */
export function estimateBatchRemainingSeconds(
    activeCount: number,
    doneCount: number,
    elapsedSeconds: number,
): number | null {
    if (activeCount <= 0) return 0;
    const avgPerItem = doneCount > 0 && elapsedSeconds > 2
        ? Math.min(30, Math.max(6, elapsedSeconds / doneCount))
        : 12;
    // 后台通常有并发，按 1.5 倍吞吐折算更贴近真实等待感
    const estimated = Math.round((activeCount * avgPerItem) / 1.5);
    return Math.max(3, estimated);
}

/** 将预计剩余秒数格式化为面向孩子和家长的温和中文/英文提示 */
export function formatEtaText(remainingSeconds: number | null, language: "zh" | "en"): string {
    if (remainingSeconds === null) {
        return language === "zh"
            ? "马上就好，AI 正在细心核对中…"
            : "Almost done, AI is double-checking…";
    }
    if (remainingSeconds <= 5) {
        return language === "zh" ? "预计还需约 5 秒" : "About 5s left";
    }
    if (remainingSeconds < 60) {
        return language === "zh"
            ? `预计还需约 ${remainingSeconds} 秒`
            : `About ${remainingSeconds}s left`;
    }
    const mins = Math.max(1, Math.round(remainingSeconds / 60));
    return language === "zh"
        ? `预计还需约 ${mins} 分钟`
        : `About ${mins} min left`;
}
