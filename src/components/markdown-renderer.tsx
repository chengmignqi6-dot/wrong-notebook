import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import remarkGfm from 'remark-gfm';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { prepareMarkdownMath } from '@/lib/markdown-math';
import { expandVerticalPrompts, parseVerticalBlock } from '@/lib/markdown-vertical';

/** 由下划线组成的分隔线（如 ____）：题目中的作答横线，而非 --- / *** 分隔线 */
function isWritingLine(source: string): boolean {
    return /^_[_ \t]*$/.test(source.trim());
}

/** 小学数位对齐标签（从个位向左：个、十、百、千、万） */
const DIGIT_PLACE_LABELS = ['个', '十', '百', '千', '万', '十万'];

/** 判断该行是否适合按「纯数字数位方格」排布（加减乘竖式的数字/占位行） */
function isGridAlignableValue(value: string): boolean {
    return /^[\d.\s?□]+$/.test(value) && /\d/.test(value);
}

/** 竖式算式专用渲染组件：小学数位对齐方格纸 + 左侧清晰运算符列 + 加粗运算横线 */
function VerticalArithmeticBlock({ raw }: { raw: string }) {
    const { lines, width } = parseVerticalBlock(raw);
    if (lines.length === 0) return null;

    const rowLines = lines.filter((line) => line.kind === 'row');
    // 全为纯数字/占位符且不含小数点与厂字除法时，启用逐位方格对齐与「千/百/十/个」数位提示
    const useDigitGrid =
        rowLines.length >= 2 &&
        rowLines.every((line) => isGridAlignableValue(line.value) && !line.value.includes('.'));
    const digitColumns = Math.max(width, 2);
    const showPlaceHeader = useDigitGrid && digitColumns <= DIGIT_PLACE_LABELS.length;
    const lastRuleIdx = (() => {
        for (let i = lines.length - 1; i >= 0; i--) {
            if (lines[i].kind === 'rule') return i;
        }
        return -1;
    })();

    return (
        <div
            className="my-3.5 inline-block rounded-2xl border border-border/80 bg-[#FAF7F1] px-4 py-3.5 shadow-apple dark:bg-secondary/45"
            data-testid="vertical-arithmetic"
        >
            {useDigitGrid ? (
                <div className="font-mono tabular-nums">
                    {showPlaceHeader && (
                        <div className="mb-1 flex items-center gap-2">
                            <span className="w-6 shrink-0" aria-hidden="true" />
                            <div
                                className="grid"
                                style={{ gridTemplateColumns: `repeat(${digitColumns}, 2rem)` }}
                            >
                                {Array.from({ length: digitColumns }, (_, colIdx) => {
                                    const placeIdx = digitColumns - 1 - colIdx;
                                    return (
                                        <span
                                            key={colIdx}
                                            className="text-center text-[11px] font-sans font-medium text-muted-foreground/80"
                                        >
                                            {DIGIT_PLACE_LABELS[placeIdx] ?? ''}
                                        </span>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                    <div className="space-y-0.5">
                        {lines.map((line, idx) => {
                            if (line.kind === 'rule') {
                                return (
                                    <div
                                        key={idx}
                                        className="my-1.5 border-t-2 border-foreground/75"
                                    />
                                );
                            }
                            const chars = line.value.replace(/\s+/g, '').split('');
                            const padded = [
                                ...Array.from({ length: Math.max(0, digitColumns - chars.length) }, () => ''),
                                ...chars,
                            ];
                            const isResultRow = lastRuleIdx >= 0 && idx > lastRuleIdx;
                            return (
                                <div key={idx} className="flex items-center gap-2">
                                    <span className="inline-flex h-8 w-6 shrink-0 items-center justify-center text-[17px] font-semibold text-primary">
                                        {line.operator}
                                    </span>
                                    <div
                                        className={`grid overflow-hidden rounded-lg border border-border/55 ${isResultRow ? 'bg-primary/[0.06] font-bold text-foreground' : 'bg-card/85 text-foreground'}`}
                                        style={{ gridTemplateColumns: `repeat(${digitColumns}, 2rem)` }}
                                    >
                                        {padded.map((ch, cIdx) => (
                                            <span
                                                key={cIdx}
                                                className={`inline-flex h-8 w-8 items-center justify-center text-[18px] leading-none ${cIdx > 0 ? 'border-l border-dashed border-border/55' : ''}`}
                                            >
                                                {ch}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ) : (
                <div
                    className="font-mono text-[17px] leading-8 tabular-nums"
                    style={{ minWidth: `${Math.max(width + 2, 5)}ch` }}
                >
                    {lines.map((line, idx) =>
                        line.kind === 'rule' ? (
                            <div key={idx} className="my-1.5 border-t-2 border-foreground/75" />
                        ) : (
                            <div key={idx} className="flex items-baseline justify-between gap-3">
                                <span className="inline-block w-5 shrink-0 text-left font-semibold text-primary">
                                    {line.operator}
                                </span>
                                <span className="flex-1 text-right tracking-[0.14em]">{line.value}</span>
                            </div>
                        ),
                    )}
                </div>
            )}
        </div>
    );
}

/** 从 pre 的唯一子元素提取 ```vertical 代码块源码 */
function extractVerticalCodeText(children: React.ReactNode): string | null {
    const child = Array.isArray(children) ? children[0] : children;
    if (!React.isValidElement<{ className?: string; children?: React.ReactNode }>(child)) {
        return null;
    }
    if (!child.props.className?.includes('language-vertical')) {
        return null;
    }
    const raw = child.props.children;
    if (typeof raw === 'string') return raw;
    if (Array.isArray(raw)) return raw.map((part) => (typeof part === 'string' ? part : '')).join('');
    return null;
}

interface MarkdownRendererProps {
    content?: string | null;
    className?: string;
}

export function MarkdownRenderer({ content, className = '' }: MarkdownRendererProps) {
    // 公式片段先保护起来，只整理公式以外的文字（见 markdown-math.ts），再展开显式竖式题块
    const processedContent = expandVerticalPrompts(prepareMarkdownMath(content));

    return (
        <div className={`markdown-content min-w-0 overflow-x-auto text-[16px] leading-[1.9] tracking-[0.01em] text-foreground [&_.katex]:text-[1.06em] ${className}`}>
            <ReactMarkdown
                remarkPlugins={[remarkMath, remarkGfm]}
                rehypePlugins={[rehypeKatex]}
                components={{
                    // 面向小学生独立阅读的温和层级：字大、行距松、避免生硬横线
                    h1: ({ node, ...props }) => <h1 className="mt-5 mb-3 text-xl font-bold tracking-tight" {...props} />,
                    h2: ({ node, ...props }) => <h2 className="mt-4 mb-2.5 text-lg font-bold tracking-tight" {...props} />,
                    h3: ({ node, ...props }) => <h3 className="mt-3.5 mb-2 text-[16px] font-semibold" {...props} />,
                    p: ({ node, ...props }) => <p className="mb-3.5 leading-[1.9] last:mb-0" {...props} />,
                    ul: ({ node, ...props }) => <ul className="mb-3.5 list-disc list-inside space-y-2 last:mb-0" {...props} />,
                    ol: ({ node, ...props }) => <ol className="mb-3.5 list-decimal list-inside space-y-2 last:mb-0" {...props} />,
                    li: ({ node, ...props }) => <li className="ml-2 leading-[1.85]" {...props} />,
                    blockquote: ({ node, ...props }) => (
                        <blockquote className="my-3.5 rounded-xl border-l-[3px] border-primary/50 bg-accent/45 px-4 py-3 text-[15px] leading-[1.85] text-foreground/90 not-italic" {...props} />
                    ),
                    // react-markdown 10 不再传 inline：code 统一按行内样式，代码块样式由 pre 提供并重置内部 code
                    code: ({ node, className, ...props }) => (
                        <code className={`rounded-md bg-secondary/80 px-1.5 py-0.5 font-mono text-[14px] ${className ?? ''}`} {...props} />
                    ),
                    pre: ({ node, children, ...props }) => {
                        const verticalRaw = extractVerticalCodeText(children);
                        if (verticalRaw !== null) {
                            return <VerticalArithmeticBlock raw={verticalRaw} />;
                        }
                        return (
                            <pre className="my-3.5 overflow-x-auto rounded-xl bg-secondary/70 p-4 font-mono text-sm leading-relaxed [&>code]:rounded-none [&>code]:bg-transparent [&>code]:p-0" {...props}>
                                {children}
                            </pre>
                        );
                    },
                    table: ({ node, ...props }) => (
                        <div className="my-4 overflow-x-auto rounded-xl border border-border/80 bg-card">
                            <table className="min-w-full border-collapse text-[15px] tabular-nums" {...props} />
                        </div>
                    ),
                    th: ({ node, ...props }) => (
                        <th className="border-b border-r border-border/70 bg-secondary/65 px-3.5 py-2.5 text-left font-semibold last:border-r-0" {...props} />
                    ),
                    td: ({ node, ...props }) => (
                        <td className="border-b border-r border-border/60 px-3.5 py-2.5 last:border-r-0 [tr:last-child_&]:border-b-0" {...props} />
                    ),
                    // 单独成行的 ____ 在 Markdown 中是分隔线，题目里实为作答横线；普通分隔线改为极轻的柔和过渡，不再用生硬灰线
                    hr: ({ node, ...props }) => {
                        const start = node?.position?.start.offset;
                        const end = node?.position?.end.offset;
                        const source = typeof start === 'number' && typeof end === 'number'
                            ? processedContent.slice(start, end)
                            : '';
                        return isWritingLine(source)
                            ? <hr className="writing-line mt-10 mb-4 border-0 border-t border-foreground/70" {...props} />
                            : <div className="my-4 h-px bg-gradient-to-r from-transparent via-border/60 to-transparent" aria-hidden="true" />;
                    },
                    strong: ({ node, ...props }) => <strong className="font-bold" {...props} />,
                    em: ({ node, ...props }) => <em className="italic" {...props} />,
                }}
            >
                {processedContent}
            </ReactMarkdown>
        </div>
    );
}
