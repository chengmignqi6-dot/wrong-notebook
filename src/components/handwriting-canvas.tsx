"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, Hand, PenTool, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";

type PaperStyle = "lines" | "grid" | "blank";

interface StrokePoint {
    x: number;
    y: number;
    pressure?: number;
}

interface Stroke {
    tool: "pen" | "eraser";
    color: string;
    width: number;
    points: StrokePoint[];
}

interface HandwritingCanvasProps {
    /** 每次笔画结束后导出白底 PNG data URL；画布为空时回调 null */
    onChange: (dataUrl: string | null) => void;
    disabled?: boolean;
    height?: number;
}

const CANVAS_BG = "#FFFFFF";
const PEN_COLORS = [
    { key: "ink", value: "#1E1D1A", label: "墨黑" },
    { key: "blue", value: "#1D4ED8", label: "宝蓝" },
    { key: "red", value: "#DC2626", label: "朱红" },
] as const;

/** iPad 学习机级拟真手写画板：支持 Apple Pencil 防误触、压感顺滑笔迹、横竖屏自适应重绘与白底 PNG 导出 */
export function HandwritingCanvas({ onChange, disabled = false, height = 360 }: HandwritingCanvasProps) {
    const { t } = useLanguage();
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const strokesRef = useRef<Stroke[]>([]);
    const activeStrokeRef = useRef<Stroke | null>(null);
    const activePointerIdRef = useRef<number | null>(null);
    const [tool, setTool] = useState<"pen" | "eraser">("pen");
    const [penColor, setPenColor] = useState<string>(PEN_COLORS[0].value);
    const [paperStyle, setPaperStyle] = useState<PaperStyle>("lines");
    const [pencilOnly, setPencilOnly] = useState(false);
    const [strokeCount, setStrokeCount] = useState(0);

    const redraw = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        const cssWidth = canvas.clientWidth || 600;
        const cssHeight = height;
        if (canvas.width !== Math.round(cssWidth * dpr) || canvas.height !== Math.round(cssHeight * dpr)) {
            canvas.width = Math.round(cssWidth * dpr);
            canvas.height = Math.round(cssHeight * dpr);
        }
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.fillStyle = CANVAS_BG;
        ctx.fillRect(0, 0, cssWidth, cssHeight);

        // 拟真纸纹（横线 / 方格 / 空白）
        if (paperStyle === "lines") {
            ctx.strokeStyle = "#EFECE4";
            ctx.lineWidth = 1;
            for (let y = 40; y < cssHeight; y += 40) {
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(cssWidth, y);
                ctx.stroke();
            }
        } else if (paperStyle === "grid") {
            ctx.strokeStyle = "#F1EDE4";
            ctx.lineWidth = 1;
            for (let y = 28; y < cssHeight; y += 28) {
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(cssWidth, y);
                ctx.stroke();
            }
            for (let x = 28; x < cssWidth; x += 28) {
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, cssHeight);
                ctx.stroke();
            }
        }

        const drawStroke = (stroke: Stroke) => {
            const pts = stroke.points;
            if (pts.length === 0) return;
            ctx.strokeStyle = stroke.tool === "eraser" ? CANVAS_BG : stroke.color;
            ctx.lineWidth = stroke.width;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            if (pts.length === 1) {
                ctx.lineTo(pts[0].x + 0.1, pts[0].y + 0.1);
            } else if (pts.length === 2) {
                ctx.lineTo(pts[1].x, pts[1].y);
            } else {
                // 使用二次贝塞尔中点平滑插值，让 iPad / Apple Pencil 书写更自然流畅
                for (let i = 1; i < pts.length - 1; i++) {
                    const midX = (pts[i].x + pts[i + 1].x) / 2;
                    const midY = (pts[i].y + pts[i + 1].y) / 2;
                    ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
                }
                const last = pts[pts.length - 1];
                ctx.lineTo(last.x, last.y);
            }
            ctx.stroke();
        };

        for (const stroke of strokesRef.current) drawStroke(stroke);
        if (activeStrokeRef.current) drawStroke(activeStrokeRef.current);
        ctx.restore();
    }, [height, paperStyle]);

    const exportImage = useCallback(() => {
        if (strokesRef.current.length === 0) {
            onChange(null);
            return;
        }
        const canvas = canvasRef.current;
        if (!canvas) return;
        onChange(canvas.toDataURL("image/png"));
    }, [onChange]);

    // 监听 iPad 横竖屏旋转、分屏尺寸调整，保持笔迹高清不拉伸
    useEffect(() => {
        redraw();
        const canvas = canvasRef.current;
        if (!canvas || typeof ResizeObserver === "undefined") {
            const handleResize = () => redraw();
            window.addEventListener("resize", handleResize);
            return () => window.removeEventListener("resize", handleResize);
        }
        const observer = new ResizeObserver(() => redraw());
        observer.observe(canvas);
        return () => observer.disconnect();
    }, [redraw]);

    const getPoint = (event: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
        const rect = event.currentTarget.getBoundingClientRect();
        return {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
            pressure: event.pressure,
        };
    };

    const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (disabled) return;
        // iPad Apple Pencil 防掌托误触：开启「仅手写笔」时忽略手指/手掌触控
        if (pencilOnly && event.pointerType === "touch") return;
        // 已有活跃笔迹（如 Apple Pencil 正在落笔）时忽略额外手掌触点
        if (activePointerIdRef.current !== null && activePointerIdRef.current !== event.pointerId) return;

        // 一旦检测到真实 Apple Pencil，自动忽略并发触摸
        event.preventDefault();
        activePointerIdRef.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);

        const baseWidth = tool === "eraser" ? 22 : 2.6;
        const pressureBoost = event.pointerType === "pen" && event.pressure > 0
            ? Math.min(Math.max(0.75 + event.pressure * 0.9, 0.8), 1.65)
            : 1;

        activeStrokeRef.current = {
            tool,
            color: penColor,
            width: baseWidth * (tool === "eraser" ? 1 : pressureBoost),
            points: [getPoint(event)],
        };
        redraw();
    };

    const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (disabled || !activeStrokeRef.current) return;
        if (activePointerIdRef.current !== event.pointerId) return;
        event.preventDefault();
        activeStrokeRef.current.points.push(getPoint(event));
        redraw();
    };

    const finishStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
        if (activePointerIdRef.current !== null && activePointerIdRef.current !== event.pointerId) return;
        activePointerIdRef.current = null;
        if (!activeStrokeRef.current) return;
        strokesRef.current = [...strokesRef.current, activeStrokeRef.current];
        activeStrokeRef.current = null;
        setStrokeCount(strokesRef.current.length);
        redraw();
        exportImage();
    };

    const handleUndo = () => {
        if (strokesRef.current.length === 0) return;
        strokesRef.current = strokesRef.current.slice(0, -1);
        setStrokeCount(strokesRef.current.length);
        redraw();
        exportImage();
    };

    const handleClear = () => {
        strokesRef.current = [];
        activeStrokeRef.current = null;
        activePointerIdRef.current = null;
        setStrokeCount(0);
        redraw();
        onChange(null);
    };

    const paperStyles: Array<{ key: PaperStyle; label: string }> = [
        { key: "lines", label: t.workbench.paperStyleLines },
        { key: "grid", label: t.workbench.paperStyleGrid },
        { key: "blank", label: t.workbench.paperStyleBlank },
    ];

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                        type="button"
                        size="sm"
                        variant={tool === "pen" ? "default" : "outline"}
                        className="min-h-[40px] rounded-full px-3.5"
                        onClick={() => setTool("pen")}
                        disabled={disabled}
                    >
                        <PenTool className="h-3.5 w-3.5" />
                        {t.exam.onlineMode.penTool}
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant={tool === "eraser" ? "default" : "outline"}
                        className="min-h-[40px] rounded-full px-3.5"
                        onClick={() => setTool("eraser")}
                        disabled={disabled}
                    >
                        <Eraser className="h-3.5 w-3.5" />
                        {t.exam.onlineMode.eraserTool}
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant={pencilOnly ? "secondary" : "outline"}
                        className={`min-h-[40px] rounded-full px-3.5 ${pencilOnly ? "border border-primary/40 bg-accent text-accent-foreground" : ""}`}
                        onClick={() => setPencilOnly((v) => !v)}
                        disabled={disabled}
                    >
                        <Hand className="h-3.5 w-3.5" />
                        {pencilOnly ? t.workbench.pencilOnlyOn : t.workbench.pencilOnlyOff}
                    </Button>
                    <div className="ml-0.5 flex h-10 items-center gap-2 rounded-full border border-border/80 bg-card px-2.5">
                        {PEN_COLORS.map((color) => (
                            <button
                                key={color.key}
                                type="button"
                                aria-label={color.label}
                                onClick={() => { setTool("pen"); setPenColor(color.value); }}
                                className={`h-6 w-6 rounded-full transition-transform ${
                                    tool === "pen" && penColor === color.value ? "scale-110 ring-2 ring-primary ring-offset-2" : "opacity-75 hover:opacity-100"
                                }`}
                                style={{ backgroundColor: color.value }}
                            />
                        ))}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    <div className="inline-flex h-10 items-center rounded-full border border-border/80 bg-secondary/70 p-1 text-xs">
                        {paperStyles.map((ps) => (
                            <button
                                key={ps.key}
                                type="button"
                                onClick={() => setPaperStyle(ps.key)}
                                className={`h-8 rounded-full px-3 transition-colors ${
                                    paperStyle === ps.key ? "bg-card font-semibold text-foreground shadow-xs" : "text-muted-foreground"
                                }`}
                            >
                                {ps.label}
                            </button>
                        ))}
                    </div>
                    <Button type="button" size="sm" variant="ghost" className="min-h-[40px] rounded-full" onClick={handleUndo} disabled={disabled || strokeCount === 0}>
                        <RotateCcw className="h-3.5 w-3.5" />
                        {t.exam.onlineMode.undoCanvas}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" className="min-h-[40px] rounded-full" onClick={handleClear} disabled={disabled || strokeCount === 0}>
                        <Trash2 className="h-3.5 w-3.5" />
                        {t.exam.onlineMode.clearCanvas}
                    </Button>
                </div>
            </div>

            <div className="overflow-hidden rounded-[20px] border-2 border-border/80 bg-white shadow-inner">
                <canvas
                    ref={canvasRef}
                    style={{ height: `${height}px` }}
                    className="ipad-canvas-surface block w-full cursor-crosshair"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={finishStroke}
                    onPointerCancel={finishStroke}
                />
            </div>
            <p className="text-[12px] text-muted-foreground">{t.exam.onlineMode.handwritingHint}</p>
        </div>
    );
}
