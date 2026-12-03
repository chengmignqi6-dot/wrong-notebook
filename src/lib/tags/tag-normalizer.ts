/**
 * 知识点标签规范化与标准库归并工具（前后端共用）：
 * 1. normalizeTagKey：统一全半角括号/斜杠/间隔号/连字符并去除多余空格，避免同一知识点因标点空格差异分裂。
 * 2. matchCanonicalSystemTag：将 AI 或手工输入的标签变体收敛到标准标签库中的唯一条目。
 */

/**
 * 生成用于等价归并的规范化 key：
 * - 统一全角括号 （）
 * - 统一斜杠 /、间隔号 ·、减号 －
 * - 去除所有空白字符，ASCII 转小写
 */
export function normalizeTagKey(name: string): string {
    return name
        .trim()
        .replace(/\(/g, "（")
        .replace(/\)/g, "）")
        .replace(/[／]/g, "/")
        .replace(/[•・‧∙⋅]/g, "·")
        .replace(/[−—–-]/g, "－")
        .replace(/[，]/g, ",")
        .replace(/\s+/g, "")
        .toLowerCase();
}

/**
 * 去掉括号内尾部的「·细分说明」得到基础标签 key。
 * 例：「三位数乘一位数（中间有 0 · 进位）」→ 「三位数乘一位数（中间有0）」
 * 例：「间隔问题（上楼 / 锯木头 / 敲钟 · 段数－1）」→ 「间隔问题（上楼/锯木头/敲钟）」
 */
export function extractTagBaseKey(name: string): string {
    const key = normalizeTagKey(name);
    const match = key.match(/^(.+?)（([^（）]+)）$/);
    if (!match) return key;
    const [, prefix, inner] = match;
    if (!inner.includes("·")) return key;
    const mainInner = inner.split("·")[0]?.trim();
    if (!mainInner) return prefix;
    return `${prefix}（${mainInner}）`;
}

/** 提取「主题前缀（括号前）」与「括号内关键词集合」 */
function splitTopicAndKeywords(name: string): { prefix: string; keywords: string[] } {
    const key = normalizeTagKey(name);
    const match = key.match(/^(.+?)（([^（）]+)）$/);
    if (!match) {
        return { prefix: key, keywords: [] };
    }
    const [, prefix, inner] = match;
    const keywords = inner
        .split(/[\/·、,与和及]/)
        .map((token) => token.trim())
        .filter((token) => token.length >= 2);
    return { prefix, keywords };
}

/**
 * 在标准系统标签候选列表中寻找与 inputName 对应的唯一规范标签。
 * 匹配优先级：
 * 1. 原名精确相等
 * 2. normalizeTagKey 相等（消除空格、全半角标点差异）
 * 3. extractTagBaseKey 相等（去掉「·进位」「·数量级」「·整十数」「·段数－1」等细分后缀后命中标准标签）
 * 4. 同主题前缀 + 括号内关键词重叠最高（如「间隔问题（锯木头 / 敲钟 · 逆向）」→「间隔问题（上楼/锯木头/敲钟）」）
 */
export function matchCanonicalSystemTag<T extends { id: string; name: string }>(
    inputName: string,
    systemTags: T[],
): T | null {
    const trimmed = inputName.trim();
    if (!trimmed || systemTags.length === 0) return null;

    // 1. 精确匹配
    const exact = systemTags.find((tag) => tag.name === trimmed);
    if (exact) return exact;

    const inputKey = normalizeTagKey(trimmed);

    // 2. 标点/空白规范化匹配
    const normalizedMatch = systemTags.find((tag) => normalizeTagKey(tag.name) === inputKey);
    if (normalizedMatch) return normalizedMatch;

    // 3. 去掉「·细分后缀」后匹配
    const inputBase = extractTagBaseKey(trimmed);
    const baseMatch = systemTags.find((tag) => normalizeTagKey(tag.name) === inputBase);
    if (baseMatch) return baseMatch;

    // 4. 同主题前缀（长度 >= 2）且括号内核心关键词重叠匹配
    const { prefix: inputPrefix, keywords: inputKeywords } = splitTopicAndKeywords(trimmed);
    if (inputPrefix.length >= 2 && inputKeywords.length > 0) {
        let bestTag: T | null = null;
        let bestScore = 0;
        let tied = false;

        for (const tag of systemTags) {
            const { prefix, keywords } = splitTopicAndKeywords(tag.name);
            if (prefix !== inputPrefix || keywords.length === 0) continue;
            let overlap = 0;
            for (const kw of inputKeywords) {
                if (keywords.some((sysKw) => sysKw === kw || sysKw.includes(kw) || kw.includes(sysKw))) {
                    overlap++;
                }
            }
            if (overlap > bestScore) {
                bestScore = overlap;
                bestTag = tag;
                tied = false;
            } else if (overlap > 0 && overlap === bestScore) {
                tied = true;
            }
        }
        if (bestTag && bestScore > 0 && !tied) {
            return bestTag;
        }
    }

    return null;
}

/**
 * 判断两个展示名中哪一个更适合作为规范展示名（优先系统标签/非 default 体系、其次更简洁无多余空格）。
 */
export function pickPreferredTagDisplay(
    current: { name: string; tagSet?: string; isSystem?: boolean },
    candidate: { name: string; tagSet?: string; isSystem?: boolean },
): { name: string; tagSet?: string; isSystem?: boolean } {
    if (candidate.isSystem && !current.isSystem) return candidate;
    if (current.isSystem && !candidate.isSystem) return current;
    const candNonDefault = Boolean(candidate.tagSet && candidate.tagSet !== "default");
    const currNonDefault = Boolean(current.tagSet && current.tagSet !== "default");
    if (candNonDefault && !currNonDefault) return candidate;
    if (currNonDefault && !candNonDefault) return current;
    // 更紧凑（空格少）优先
    const candSpaces = (candidate.name.match(/\s/g) ?? []).length;
    const currSpaces = (current.name.match(/\s/g) ?? []).length;
    if (candSpaces < currSpaces) return candidate;
    return current;
}
