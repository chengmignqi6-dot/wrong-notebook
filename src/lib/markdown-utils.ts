import { remark } from 'remark';
import stripMarkdown from 'strip-markdown';
import { frontendLogger } from "@/lib/frontend-logger";
import { summarizeVerticalBlock } from "@/lib/markdown-vertical";

const TABLE_SEPARATOR_ROW = /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?$/;

/** 将 Markdown 管道表格转为可读的紧凑纯文本，彻底去掉 | 和 --- 语法 */
function formatMarkdownTablesToText(input: string): string {
    if (!input.includes('|')) return input;

    const lines = input.replace(/\r\n/g, '\n').split('\n');
    const output: string[] = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i].trim();
        const nextLine = lines[i + 1]?.trim() ?? '';
        const looksLikeTableStart = line.includes('|') && (
            TABLE_SEPARATOR_ROW.test(nextLine)
            || (line.startsWith('|') && line.endsWith('|') && (line.match(/\|/g)?.length ?? 0) >= 2)
        );

        if (!looksLikeTableStart) {
            output.push(lines[i]);
            i++;
            continue;
        }

        const rowSummaries: string[] = [];
        while (i < lines.length) {
            const current = lines[i].trim();
            if (!current || !current.includes('|')) break;
            if (TABLE_SEPARATOR_ROW.test(current)) {
                i++;
                continue;
            }
            const cells = current
                .replace(/^\|/, '')
                .replace(/\|$/, '')
                .split('|')
                .map((cell) => cell.trim())
                .filter((cell) => cell.length > 0 && !/^:?-{2,}:?$/.test(cell));
            if (cells.length >= 2) {
                rowSummaries.push(`${cells[0]}：${cells.slice(1).join('、')}`);
            } else if (cells.length === 1) {
                rowSummaries.push(cells[0]);
            }
            i++;
        }

        if (rowSummaries.length > 0) {
            output.push(rowSummaries.join('；'));
        }
    }

    return output.join('\n');
}

/**
 * Clean markdown content to plain text.
 * Note: This function is synchronous and uses remark.processSync.
 */
export function cleanMarkdown(content: string): string {
    if (!content) return "";

    try {
        // 0. 预处理竖式代码块、围栏代码块与 Markdown 管道表格，避免列表卡片暴露 ```vertical、|、--- 等源码
        let text = content
            .replace(/```vertical\s*\n([\s\S]*?)```/gi, (_m, body: string) => summarizeVerticalBlock(body))
            .replace(/```[\w-]*\s*\n([\s\S]*?)```/g, (_m, body: string) => body.trim())
            // 处理偶发未闭合的代码块围栏，防止卡片露出 ```vertical / ```latex
            .replace(/```[a-zA-Z0-9_-]*/g, '');
        text = formatMarkdownTablesToText(text);

        // 1. First, handle custom LaTeX-like escape sequences that remark might not catch or handle as we want
        // Specifically, handle escaped underscores manually before markdown stripping
        // because we want "\_" to become "_" (plain text underscore), not removed entirely
        text = text.replace(/\\_/g, '_');

        // 保护连续下划线（题目填空横线如 ____），避免 strip-markdown 把多个 _ 当作斜体/粗体标记剥离
        const blankTokens: string[] = [];
        text = text.replace(/_{2,}/g, (match) => {
            const idx = blankTokens.length;
            blankTokens.push(match);
            return `@@BLANK${idx}@@`;
        });

        // 2. Use remark to strip markdown formatting
        const file = remark().use(stripMarkdown).processSync(text);
        text = String(file).replace(/@@BLANK(\d+)@@/g, (_m, idx: string) => blankTokens[Number(idx)] ?? '____');

        // 3. Post-processing: specific cleanups for this app
        // Remove common LaTeX commands & residual Markdown syntax so raw markup never leaks to cards
        text = text
            // Layout commands
            .replace(/\\left/g, '')
            .replace(/\\right/g, '')
            .replace(/\\begin\{.*?\}/g, '')
            .replace(/\\end\{.*?\}/g, '')
            .replace(/\\(?:q?quad|,|;|!)/g, ' ')
            // 保留 \text{} / \mathrm{} / \mathbf{} / \overline{} 中的可读内容
            .replace(/\\(?:text|mbox|mathrm|mathbf|textbf|textit|overline|underline)\{([^{}]*)\}/g, '$1')
            // Math structures (Simple recursive patterns are not supported in JS regex, so we handle basic cases)
            .replace(/\\(?:d|t)?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '$1/$2')
            .replace(/\\sqrt\s*\{([^{}]+)\}/g, '√$1')
            .replace(/\^\{([^{}]+)\}/g, '^$1')
            .replace(/_\{([^{}]+)\}/g, '_$1')
            // Symbols map
            // \leq、\geq 要在 \le、\ge 之前替换；符号命令后不能紧跟字母，避免误替换更长的命令
            .replace(/\\leq?(?![a-zA-Z])/g, '≤')
            .replace(/\\geq?(?![a-zA-Z])/g, '≥')
            .replace(/\\times(?![a-zA-Z])/g, '×')
            .replace(/\\div(?![a-zA-Z])/g, '÷')
            .replace(/\\cdot(?![a-zA-Z])/g, '·')
            .replace(/\\neq?(?![a-zA-Z])/g, '≠')
            .replace(/\\approx(?![a-zA-Z])/g, '≈')
            .replace(/\\equiv(?![a-zA-Z])/g, '≡')
            .replace(/\\pm(?![a-zA-Z])/g, '±')
            .replace(/\\infty(?![a-zA-Z])/g, '∞')
            .replace(/\\(?:circ|degree)(?![a-zA-Z])/g, '°')
            .replace(/\\triangle(?![a-zA-Z])/g, '△')
            .replace(/\\angle(?![a-zA-Z])/g, '∠')
            .replace(/\\perp(?![a-zA-Z])/g, '⊥')
            .replace(/\\parallel(?![a-zA-Z])/g, '∥')
            .replace(/\\because(?![a-zA-Z])/g, '∵')
            .replace(/\\therefore(?![a-zA-Z])/g, '∴')
            .replace(/\\(?:l|c)?dots(?![a-zA-Z])/g, '…')
            // 去掉成对或残留的 LaTeX 定界符（\(、\)、\[、\]、$）
            .replace(/\\\(|\\\)|\\\[|\\\]/g, '')
            // Explicitly remove math delimiters ($)
            .replace(/\$/g, '')
            // Cleanup residual Markdown emphasis / heading markers that strip-markdown missed around math placeholders
            .replace(/(?:^|\n)\s{0,3}#{1,6}\s+/g, '\n')
            .replace(/\*\*([^*\n]+)\*\*/g, '$1')
            .replace(/~~([^~\n]+)~~/g, '$1')
            // Cleanup remaining backslashes
            .replace(/\\/g, '')
            .replace(/[ \t]{2,}/g, ' ')
            .trim();

        return text;
    } catch (error) {
        frontendLogger.error('[Markdown]', 'Failed to strip markdown', { error });
        // Fallback to original content if stripping fails
        return content;
    }
}
