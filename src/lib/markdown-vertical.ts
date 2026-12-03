/**
 * 竖式计算解析与格式化工具（前后端共用）。
 * 支持两种来源：
 * 1. 显式 ```vertical ... ``` 代码块（可含加减乘除与多行中间积）
 * 2. 题干中显式要求「用竖式计算 / 列竖式计算 / 竖式计算」的四则算式自动生成竖式展示块
 */

export interface VerticalLine {
    kind: "rule" | "row";
    operator: string;
    value: string;
    raw: string;
}

export interface VerticalBlockData {
    lines: VerticalLine[];
    width: number;
}

const RULE_LINE = /^[-─━_=]{2,}$/;
const OPERATOR_PREFIX = /^([+\-×÷*\/＋－])\s*(.+)$/;

function normalizeVerticalOperator(op: string): string {
    switch (op) {
        case "+":
        case "＋":
            return "+";
        case "-":
        case "－":
        case "−":
            return "−";
        case "*":
        case "×":
            return "×";
        case "/":
        case "÷":
            return "÷";
        default:
            return op;
    }
}

/**
 * 解析 ```vertical ... ``` 块内容为结构化行数据，便于右对齐竖式渲染。
 */
export function parseVerticalBlock(raw: string): VerticalBlockData {
    const rawLines = raw
        .replace(/\r\n/g, "\n")
        .split("\n")
        .map((line) => line.trimEnd())
        .filter((line) => line.trim().length > 0);

    const lines: VerticalLine[] = [];
    let maxValWidth = 0;

    for (const rawLine of rawLines) {
        const trimmed = rawLine.trim();
        if (RULE_LINE.test(trimmed)) {
            lines.push({ kind: "rule", operator: "", value: "", raw: trimmed });
            continue;
        }
        const opMatch = trimmed.match(OPERATOR_PREFIX);
        if (opMatch) {
            const operator = normalizeVerticalOperator(opMatch[1]);
            const value = opMatch[2].trim();
            maxValWidth = Math.max(maxValWidth, value.length);
            lines.push({ kind: "row", operator, value, raw: trimmed });
        } else {
            maxValWidth = Math.max(maxValWidth, trimmed.length);
            lines.push({ kind: "row", operator: "", value: trimmed, raw: trimmed });
        }
    }

    return {
        lines,
        width: Math.max(maxValWidth, 3),
    };
}

/**
 * 把 ```vertical ... ``` 块压缩为单行纯文本算式，供列表卡片摘要使用（避免暴露代码块标记或横线）。
 */
export function summarizeVerticalBlock(raw: string): string {
    const { lines } = parseVerticalBlock(raw);
    const rows = lines.filter((line) => line.kind === "row");
    if (rows.length === 0) return "";
    if (rows.length === 1) return `${rows[0].operator}${rows[0].value}`.trim();

    const firstRuleIdx = lines.findIndex((line) => line.kind === "rule");
    const lastRuleIdx = (() => {
        for (let i = lines.length - 1; i >= 0; i--) {
            if (lines[i].kind === "rule") return i;
        }
        return -1;
    })();

    const operands = firstRuleIdx > 0
        ? lines.slice(0, firstRuleIdx).filter((line) => line.kind === "row")
        : rows.slice(0, 2);
    const resultRow = lastRuleIdx >= 0
        ? lines.slice(lastRuleIdx + 1).find((line) => line.kind === "row")
        : undefined;

    if (operands.length >= 2) {
        const lhs = operands
            .map((row, idx) => (idx === 0 ? row.value : `${row.operator || "+"} ${row.value}`))
            .join(" ");
        return resultRow ? `${lhs} = ${resultRow.value}` : `${lhs} =`;
    }
    return rows.map((row) => `${row.operator}${row.value}`).join(" ");
}

// 匹配「用竖式计算。 328＋172＝」或「列竖式计算：288×4＝」等显式竖式题干
const VERTICAL_PROMPT_PATTERN = /(用竖式计算|列竖式计算|竖式计算)([。：:，,\s]*)(?:（[^）]*）|\([^)]*\))?[。：:\s]*(\$?\d+(?:\.\d+)?\s*(?:[＋+－−\-×*÷\/]|\\times|\\div)\s*\d+(?:\.\d+)?\s*[＝=]?\$?(?:[，,、；;\s]+\$?\d+(?:\.\d+)?\s*(?:[＋+－−\-×*÷\/]|\\times|\\div)\s*\d+(?:\.\d+)?\s*[＝=]?\$?)*)/g;

const SINGLE_ARITHMETIC_EXPR = /\$?(\d+(?:\.\d+)?)\s*([＋+－−\-×*÷\/]|\\times|\\div)\s*(\d+(?:\.\d+)?)\s*[＝=]?\$?/g;

/**
 * 若文本包含显式的「用竖式计算 / 列竖式计算」提示且尚未包含 ```vertical 代码块，
 * 将其中识别到的四则运算式附带转换为 ```vertical 竖式块，供 MarkdownRenderer 统一渲染。
 */
export function expandVerticalPrompts(content: string): string {
    if (!content || content.includes("```vertical") || !content.includes("竖式")) {
        return content;
    }

    return content.replace(VERTICAL_PROMPT_PATTERN, (fullMatch, _keyword, _punct, exprList: string) => {
        const blocks: string[] = [];
        let m: RegExpExecArray | null;
        SINGLE_ARITHMETIC_EXPR.lastIndex = 0;
        while ((m = SINGLE_ARITHMETIC_EXPR.exec(exprList)) !== null) {
            const left = m[1];
            const rawOp = m[2] === "\\times" ? "×" : m[2] === "\\div" ? "÷" : m[2];
            const op = normalizeVerticalOperator(rawOp);
            const right = m[3];
            // 除法竖式通常使用厂字形，这里加减乘用标准上下对齐竖式；除法也以清晰格式呈现
            if (op === "÷") {
                blocks.push(["```vertical", `${left} ÷ ${right}`, "-----", "```"].join("\n"));
            } else {
                const ruleLen = Math.max(left.length, right.length) + 2;
                blocks.push([
                    "```vertical",
                    left,
                    `${op} ${right}`,
                    "-".repeat(ruleLen),
                    "```",
                ].join("\n"));
            }
        }
        if (blocks.length === 0) return fullMatch;
        return `${fullMatch.trimEnd()}\n\n${blocks.join("\n\n")}`;
    });
}
