/**
 * 将错题试卷导出为 Word (.doc) 文件：
 * 学生卷在前（A4 竖版、按题留空白作答区），答案与讲评要点另起一页（打印撕开即可）。
 */
import type { ExamPaperDetail } from "@/types/api";

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function formatTextBlock(text: string | null | undefined): string {
    if (!text) return "";
    return escapeHtml(text.trim()).replace(/\r?\n/g, "<br>");
}

function blankHeightPt(questionType: string | null | undefined, answerSpacePx: number | null | undefined): number {
    if (typeof answerSpacePx === "number" && answerSpacePx >= 40) {
        return Math.min(Math.round(answerSpacePx * 0.75), 220);
    }
    if (questionType === "solution" || questionType === "reading" || questionType === "writing") {
        return 84;
    }
    if (questionType === "calculation") {
        return 56;
    }
    return 32;
}

/** 生成与 Word 兼容的 HTML 文档字符串（纯函数，便于测试） */
export function buildExamWordHtml(paper: Pick<ExamPaperDetail, "title" | "createdAt" | "questions">, formattedDate: string): string {
    const readyQuestions = paper.questions.filter((q) => q.status === "ready");
    const css = `@page{size:A4 portrait;margin:1.6cm}
body{font-family:"SimSun","Songti SC",serif;font-size:11.5pt;line-height:1.5;color:#111}
h1{text-align:center;font-size:16pt;letter-spacing:1.5pt;margin:0 0 4pt}
.meta{text-align:center;font-size:10pt;color:#555;margin-bottom:14pt}
.q{font-size:11.5pt;line-height:1.65;margin-bottom:4pt}
.ans-page{page-break-before:always}
.ans-title{font-size:13pt;font-weight:bold;margin:0 0 10pt;border-bottom:1px dashed #bbb;padding-bottom:6pt}
.ans-item{font-size:10.5pt;line-height:1.7;margin-bottom:8pt}
.ans-label{color:#555}`;

    const studentBody = readyQuestions.map((q, idx) => {
        const height = blankHeightPt(q.questionType, q.answerSpacePx);
        return `<div class="q"><b>${idx + 1}.</b> ${formatTextBlock(q.questionText)}</div><div style="height:${height}pt"></div>`;
    }).join("\n");

    const answerBody = readyQuestions.map((q, idx) => {
        const ans = formatTextBlock(q.answerText) || "（略）";
        const analysis = q.analysis ? `<br><span class="ans-label">解析：</span>${formatTextBlock(q.analysis)}` : "";
        return `<div class="ans-item"><b>${idx + 1}.</b> ${ans}${analysis}</div>`;
    }).join("\n");

    return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset="utf-8"><style>${css}</style></head>
<body>
<h1>${escapeHtml(paper.title)}</h1>
<div class="meta">${escapeHtml(formattedDate)} · 共 ${readyQuestions.length} 题</div>
${studentBody}
<div class="ans-page">
<div class="ans-title">答案与解析（家长讲评用）</div>
${answerBody}
</div>
</body></html>`;
}

/** 触发浏览器下载 Word (.doc) 文件 */
export function downloadExamAsWord(paper: Pick<ExamPaperDetail, "title" | "createdAt" | "questions">, formattedDate: string): void {
    const html = buildExamWordHtml(paper, formattedDate);
    const blob = new Blob(["\ufeff", html], { type: "application/msword;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeTitle = paper.title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 60) || "exam";
    link.href = url;
    link.download = `${safeTitle}.doc`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}
