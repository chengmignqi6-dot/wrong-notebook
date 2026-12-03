/**
 * AI 生成与人工保存内容的事实验算与错答清洗：
 * 1. 对解析/错因分析中的纯算术等式做递归下降求值验算，发现如 128+128+128=374 等计算错误时拦截保存。
 * 2. 清洗 wrongAnswerText：过滤空白占位词，以及把原题题干当成「错误解答原文」塞入的情况。
 * 前后端共用，不依赖 eval / Function。
 */

export interface ArithmeticMismatch {
    field: "analysis" | "mistakeAnalysis";
    expression: string;
    lhs: string;
    rhs: string;
    expected: number;
    actual: number;
}

const EPSILON = 1e-6;

/** 纯算术表达式递归下降解析器：支持 + - * / ^、括号、一元正负号、小数 */
function evaluateArithmetic(expr: string): number | null {
    const cleaned = expr.replace(/\s+/g, "");
    if (!cleaned || cleaned.length > 120) return null;
    // 只允许数字、小数点与基本运算符，任何字母/变量/未知符号直接放弃
    if (!/^[0-9.+\-*/^()]+$/.test(cleaned)) return null;

    let pos = 0;

    function peek(): string {
        return cleaned[pos] ?? "";
    }

    function parseExpression(): number | null {
        let left = parseTerm();
        if (left === null) return null;
        while (peek() === "+" || peek() === "-") {
            const op = cleaned[pos++];
            const right = parseTerm();
            if (right === null) return null;
            left = op === "+" ? left + right : left - right;
        }
        return left;
    }

    function parseTerm(): number | null {
        let left = parsePower();
        if (left === null) return null;
        while (peek() === "*" || peek() === "/") {
            const op = cleaned[pos++];
            const right = parsePower();
            if (right === null) return null;
            if (op === "/") {
                if (Math.abs(right) < 1e-12) return null;
                left = left / right;
            } else {
                left = left * right;
            }
        }
        return left;
    }

    function parsePower(): number | null {
        const base = parseUnary();
        if (base === null) return null;
        if (peek() === "^") {
            pos++;
            const exp = parseUnary();
            if (exp === null || !Number.isInteger(exp) || Math.abs(exp) > 12) return null;
            return Math.pow(base, exp);
        }
        return base;
    }

    function parseUnary(): number | null {
        if (peek() === "+") {
            pos++;
            return parseUnary();
        }
        if (peek() === "-") {
            pos++;
            const v = parseUnary();
            return v === null ? null : -v;
        }
        return parsePrimary();
    }

    function parsePrimary(): number | null {
        if (peek() === "(") {
            pos++;
            const val = parseExpression();
            if (val === null || peek() !== ")") return null;
            pos++;
            return val;
        }
        const start = pos;
        let dotCount = 0;
        while (pos < cleaned.length && ((cleaned[pos] >= "0" && cleaned[pos] <= "9") || cleaned[pos] === ".")) {
            if (cleaned[pos] === ".") dotCount++;
            pos++;
        }
        if (pos === start || dotCount > 1) return null;
        const numStr = cleaned.slice(start, pos);
        if (numStr === ".") return null;
        const val = Number(numStr);
        return Number.isFinite(val) ? val : null;
    }

    const result = parseExpression();
    if (result === null || pos !== cleaned.length || !Number.isFinite(result)) {
        return null;
    }
    return result;
}

/** 将一段可能含 LaTeX / 全角符号的文本标准化为便于抽取纯算术等式的字符串 */
function normalizeTextForArithmetic(text: string): string {
    return text
        // 去掉竖式/代码块围栏但保留内容
        .replace(/```[\w-]*\n?/g, "\n")
        // 展开简单 \frac{a}{b}、\dfrac{a}{b}、\tfrac{a}{b}
        .replace(/\\[dt]?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, "(($1)/($2))")
        // 展开指数 ^{n}
        .replace(/\^\s*\{([^{}]+)\}/g, "^($1)")
        // 去掉 \left、\right 与公式定界符
        .replace(/\\(?:left|right)\b/g, "")
        .replace(/\\text\s*\{([^{}]*)\}/g, "$1")
        .replace(/\\mbox\s*\{([^{}]*)\}/g, "$1")
        .replace(/\\mathrm\s*\{([^{}]*)\}/g, "$1")
        // 运算符统一
        .replace(/\\times/g, "*")
        .replace(/\\cdot/g, "*")
        .replace(/\\div/g, "/")
        .replace(/[×✕]/g, "*")
        .replace(/÷/g, "/")
        .replace(/＋/g, "+")
        .replace(/[－−]/g, "-")
        .replace(/＝/g, "=")
        .replace(/（/g, "(")
        .replace(/）/g, ")")
        .replace(/\$\$|\\\[|\\\]|\\\(|\\\)|\$/g, " ");
}

// 单位词（若等式两侧出现不同的明确单位，如 1分米 = 10厘米，视为单位换算而非纯算术等式）
const UNIT_REGEX = /^(?:千米|公里|米|分米|厘米|毫米|吨|千克|公斤|克|小时|时|分钟|分|秒|天|日|周|年|月|元|角|分|平方米|平方分米|平方厘米|公顷|升|毫升|km|cm|mm|dm|kg|mg|ml|m|g|t|h|s|L)\b/i;

// 错因分析中明确归因给学生误算的前置上下文
const STUDENT_ERROR_CONTEXT = /(?:学生|孩子|当时|原作答|作答|错解|错误地?|误|错)(?:[^，。；;\n]{0,10})(?:写成|算成|算作|写为|填了|填成|答成|做成了?|计算为|列式为|得数|答案[是为]?)|(?:误写成|误算成|误算为|错写成|错算成|错算为|当时作答|竖式得数)\s*[：:]?\s*$/;

// 明确表示「正确答案/正确推导」的前置上下文（命中时即使在 mistakeAnalysis 也绝不允许算错）
const CORRECT_ASSERTION_CONTEXT = /(?:正确(?:应为|结果|积|和|差|商|答案|计算|算法|是)?|应为|应算|应该|实际|所以|因此|因为|即|可得|得出)\s*[：:为是]?\s*$/;

// 匹配连续等式链（不跨行）：贪婪捕获等号右侧完整算式链，避免把 "307*2*4 = 307*8" 截断为 "307*2*4 = 307"
const ARITHMETIC_CHAIN = /(?<![A-Za-z0-9_.])([0-9(][0-9.+\-*/^() \t]{0,80}[0-9)]|[0-9])\s*=\s*([0-9(][0-9.+\-*/^() \t=]{0,160}[0-9)]|[0-9])(?![A-Za-z0-9_])/g;

function hasArithmeticOperator(expr: string): boolean {
    // 排除仅开头负号的单数字（如 -5）
    return /[+\-*/^]/.test(expr.replace(/^\s*[+-]/, ""));
}

function roundDisplay(n: number): number {
    return Math.round(n * 1e6) / 1e6;
}

/**
 * 验算一段文本中的所有纯算术等式，返回所有左右不等的错误列表。
 */
export function verifyArithmeticExpressions(
    text: string | null | undefined,
    options: { field?: "analysis" | "mistakeAnalysis"; allowStudentErrorAttribution?: boolean } = {},
): ArithmeticMismatch[] {
    if (!text || !text.trim()) return [];

    const field = options.field ?? "analysis";
    const allowStudentError = options.allowStudentErrorAttribution ?? (field === "mistakeAnalysis");
    const normalized = normalizeTextForArithmetic(text);
    const mismatches: ArithmeticMismatch[] = [];
    const seen = new Set<string>();

    let match: RegExpExecArray | null;
    ARITHMETIC_CHAIN.lastIndex = 0;

    while ((match = ARITHMETIC_CHAIN.exec(normalized)) !== null) {
        const fullMatch = match[0];
        const matchStart = match.index;
        const matchEnd = matchStart + fullMatch.length;

        // 跳过带余数表达（如 10 / 3 = 3 ... 1 或 10 / 3 = 3 余 1）
        const trailing = normalized.slice(matchEnd, matchEnd + 16);
        if (/^\s*(?:\.{2,}|…+|余)/.test(trailing)) continue;

        // 跳过比例/比值或近似等号前后紧邻
        const leadingChar = matchStart > 0 ? normalized[matchStart - 1] : "";
        if (leadingChar === ":" || leadingChar === "：" || leadingChar === "≈") continue;

        // 跳过两侧紧跟单位的单位换算（如 1分米 = 10厘米、320厘米 = 32分米）
        const trailingUnit = trailing.trimStart().match(UNIT_REGEX)?.[0];

        const segments = fullMatch.split("=").map((s) => s.trim());
        if (segments.length < 2) continue;

        // 至少有一段包含真实算术运算符（排除单数 = 单数、单位换算等）
        if (!segments.some(hasArithmeticOperator)) {
            if (trailingUnit) continue;
            // 即便是纯数字 1 = 10 也通常是单位换算中单位被夹在中间；不带运算符的忽略
            continue;
        }

        // 检查前置上下文（用于 mistakeAnalysis 中区分「引用学生错算」与「AI 自己算错」）
        const beforeContext = normalized.slice(Math.max(0, matchStart - 28), matchStart).trimEnd();
        const isStudentAttributed =
            allowStudentError
            && STUDENT_ERROR_CONTEXT.test(beforeContext)
            && !CORRECT_ASSERTION_CONTEXT.test(beforeContext);

        for (let i = 0; i < segments.length - 1; i++) {
            const lhs = segments[i];
            const rhs = segments[i + 1];
            const lhsVal = evaluateArithmetic(lhs);
            const rhsVal = evaluateArithmetic(rhs);
            if (lhsVal === null || rhsVal === null) continue;

            if (Math.abs(lhsVal - rhsVal) > EPSILON) {
                if (isStudentAttributed) continue;
                const exprStr = `${lhs} = ${rhs}`;
                const dedupeKey = `${field}:${exprStr}`;
                if (seen.has(dedupeKey)) continue;
                seen.add(dedupeKey);
                mismatches.push({
                    field,
                    expression: exprStr,
                    lhs,
                    rhs,
                    expected: roundDisplay(lhsVal),
                    actual: roundDisplay(rhsVal),
                });
            }
        }
    }

    return mismatches;
}

/** 一次校验题目的解析与错因分析字段 */
export function validateQuestionArithmetic(fields: {
    analysis?: string | null;
    mistakeAnalysis?: string | null;
}): ArithmeticMismatch[] {
    return [
        ...verifyArithmeticExpressions(fields.analysis, {
            field: "analysis",
            allowStudentErrorAttribution: false,
        }),
        ...verifyArithmeticExpressions(fields.mistakeAnalysis, {
            field: "mistakeAnalysis",
            allowStudentErrorAttribution: true,
        }),
    ];
}

const EMPTY_WRONG_ANSWER_PLACEHOLDERS = new Set([
    "无",
    "暂无",
    "未作答",
    "未记录",
    "没有",
    "空",
    "空白",
    "不会",
    "不会做",
    "无作答",
    "无错误解答",
    "未填写",
    "none",
    "null",
    "n/a",
    "-",
    "—",
    "--",
]);

/** 归一化题干/错答文本以便判断是否把题干误塞进错误解答原文 */
function normalizeForStemComparison(text: string): string {
    return text
        // 去掉开头的题号（如 "1."、"8. "、"(1)"、"①"）
        .replace(/^\s*(?:\d+[.．、)）]|[（(]\d+[)）]|[①-⑳])\s*/, "")
        // 去掉常见指令前缀
        .replace(/^(?:题目|题干|原题)[：:]\s*/, "")
        // 去掉 LaTeX 定界符与空格、标点、填空横线/空括号
        .replace(/\$\$|\\\[|\\\]|\\\(|\\\)|\$/g, "")
        .replace(/_{2,}/g, "")
        .replace(/[（(]\s*[)）]/g, "")
        .replace(/[\s，,。\.；;：:！!？?、"'“”‘’`~|]/g, "")
        .toLowerCase();
}

/**
 * 清洗「错误解答原文」：
 * - 空白或“无/未作答/未记录”等占位词 → 返回 null
 * - 内容与题干高度重合（AI 没有识别到真实错答而把题干塞了进去）→ 返回 null
 */
export function sanitizeWrongAnswerText(
    wrongAnswerText: string | null | undefined,
    questionText: string | null | undefined,
): string | null {
    if (!wrongAnswerText) return null;
    const trimmed = wrongAnswerText.trim();
    if (!trimmed) return null;
    if (EMPTY_WRONG_ANSWER_PLACEHOLDERS.has(trimmed.toLowerCase())) {
        return null;
    }

    if (questionText && questionText.trim()) {
        const normWrong = normalizeForStemComparison(trimmed);
        const normQuestion = normalizeForStemComparison(questionText);
        if (!normWrong) return null;

        // 1. 归一化后完全一致（例如 AI 原样复制了题干）
        if (normWrong === normQuestion) {
            return null;
        }

        // 2. 题干较长时，若 wrongAnswerText 是题干的主体子串或完全包裹题干但几乎没有额外的学生解答
        if (normQuestion.length >= 6) {
            if (normQuestion.includes(normWrong) && normWrong.length / normQuestion.length >= 0.8) {
                return null;
            }
            if (normWrong.includes(normQuestion)) {
                const extraLen = normWrong.length - normQuestion.length;
                if (extraLen <= Math.max(2, Math.floor(normQuestion.length * 0.1))) {
                    return null;
                }
            }
        }
    }

    return trimmed;
}

/** 将算术验算错误格式化为简明提示文案（用于 API 错误详情与前端 toast） */
export function formatArithmeticMismatchHint(mismatches: ArithmeticMismatch[], lang: "zh" | "en" = "zh"): string {
    return mismatches
        .slice(0, 3)
        .map((m) =>
            lang === "en"
                ? `${m.expression} (expected ${m.expected})`
                : `${m.expression}（应为 ${m.expected}）`,
        )
        .join(lang === "en" ? "; " : "；");
}
