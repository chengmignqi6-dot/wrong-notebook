"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, GraduationCap, SlidersHorizontal } from "lucide-react";
import { NotebookSelector } from "@/components/notebook-selector";
import { PaperGroupSelect } from "@/components/paper-group-select";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/contexts/LanguageContext";
import { useWorkbench } from "@/contexts/WorkbenchContext";
import type { Notebook } from "@/types/api";

export interface ImportContextValue {
    notebookId: string;
    gradeSemester: string;
    paperLevel: string;
    source: string;
}

const STORAGE_KEY = "wrong-notebook:import-context:v1";

/** 读取并持久化录入前统一预选上下文，年级始终自动跟随首页设定的孩子当前年级 */
export function useImportContext(initialNotebookId?: string | null) {
    const { currentGradeSemester } = useWorkbench();
    const [context, setContext] = useState<ImportContextValue>({
        notebookId: initialNotebookId || "",
        gradeSemester: currentGradeSemester || "",
        paperLevel: "",
        source: "",
    });
    const [hydrated, setHydrated] = useState(false);

    useEffect(() => {
        try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw) as Partial<ImportContextValue>;
                // eslint-disable-next-line react-hooks/set-state-in-effect -- 客户端初始化从 localStorage 恢复上次录入上下文
                setContext((prev) => ({
                    notebookId: initialNotebookId || parsed.notebookId || prev.notebookId,
                    gradeSemester: currentGradeSemester || prev.gradeSemester,
                    paperLevel: typeof parsed.paperLevel === "string" ? parsed.paperLevel : "",
                    source: typeof parsed.source === "string" ? parsed.source : "",
                }));
            }
        } catch {
            // 忽略隐私模式或损坏的本地存储
        } finally {
            setHydrated(true);
        }
    }, [initialNotebookId, currentGradeSemester]);

    // 始终保持录入上下文年级与首页设定的孩子当前年级同步
    useEffect(() => {
        if (currentGradeSemester && context.gradeSemester !== currentGradeSemester) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- 同步全局单入口年级，避免页面间年级不一致
            setContext((prev) => ({ ...prev, gradeSemester: currentGradeSemester }));
        }
    }, [currentGradeSemester, context.gradeSemester]);

    useEffect(() => {
        if (!hydrated) return;
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
                notebookId: context.notebookId,
                paperLevel: context.paperLevel,
                source: context.source,
            }));
        } catch {
            // 忽略存储配额限制
        }
    }, [context.notebookId, context.paperLevel, context.source, hydrated]);

    const update = (patch: Partial<ImportContextValue>) => {
        setContext((prev) => ({ ...prev, ...patch }));
    };

    return { context, update };
}

interface ImportContextBarProps {
    value: ImportContextValue;
    onChange: (patch: Partial<ImportContextValue>) => void;
    /** 锁定错题本（在错题本详情页内添加错题时为 true） */
    lockedNotebook?: Notebook | null;
    /** 预留给首页传入已加载的错题本列表 */
    notebooks?: Notebook[];
    disabled?: boolean;
    /** 嵌入首页录题面板时隐藏外层卡片阴影 */
    compact?: boolean;
}

/** 录入前统一上下文栏：年级自动锁定跟随首页设置，只需确认错题本、卷别与来源 */
export function ImportContextBar({ value, onChange, lockedNotebook, disabled, compact }: ImportContextBarProps) {
    const { t } = useLanguage();
    const { currentGradeSemester } = useWorkbench();

    const body = (
        <div className="space-y-3">
            {!compact && (
                <div className="flex items-center gap-2 text-[14px] font-semibold tracking-[-0.01em] text-foreground">
                    <SlidersHorizontal className="h-4 w-4 text-primary" />
                    <span>{t.app.importContextTitle}</span>
                    <span className="text-[12px] font-normal text-muted-foreground">{t.app.importContextHint}</span>
                </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                    <Label className="text-[12px] text-muted-foreground">{t.notebooks.title}</Label>
                    {lockedNotebook ? (
                        <div className="flex h-10 items-center gap-2 rounded-xl border border-border/80 bg-secondary/50 px-3 text-[14px] text-foreground">
                            <BookOpen className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            <span className="truncate">{lockedNotebook.name}</span>
                        </div>
                    ) : (
                        <NotebookSelector
                            value={value.notebookId}
                            onChange={(id) => onChange({ notebookId: id })}
                        />
                    )}
                </div>

                <div className="space-y-1.5">
                    <Label className="text-[12px] text-muted-foreground">{t.editor.gradeSemester}</Label>
                    <Link
                        href="/"
                        className="flex h-10 items-center justify-between gap-2 rounded-xl border border-primary/20 bg-accent/55 px-3 text-[13px] font-medium text-accent-foreground transition-colors hover:bg-accent"
                        title={t.workbench.childGradeLockedTip}
                    >
                        <span className="flex min-w-0 items-center gap-1.5">
                            <GraduationCap className="h-4 w-4 shrink-0" />
                            <span className="truncate">
                                {currentGradeSemester || t.workbench.childGradeUnset}
                            </span>
                        </span>
                        <span className="shrink-0 text-[11px] opacity-75">
                            {t.workbench.childGradeLockedTip}
                        </span>
                    </Link>
                </div>

                <div className="space-y-1.5">
                    <Label className="text-[12px] text-muted-foreground">{t.editor.paperLevel}</Label>
                    <PaperGroupSelect
                        value={value.paperLevel}
                        onChange={(paperLevel) => onChange({ paperLevel })}
                        allowUnspecified
                        disabled={disabled}
                    />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="import-ctx-source" className="text-[12px] text-muted-foreground">{t.upload.sourceLabel}</Label>
                    <Input
                        id="import-ctx-source"
                        value={value.source}
                        onChange={(event) => onChange({ source: event.target.value })}
                        placeholder={t.upload.sourcePlaceholder}
                        maxLength={200}
                        disabled={disabled}
                    />
                </div>
            </div>
        </div>
    );

    if (compact) {
        return <div className="rounded-[16px] bg-secondary/45 p-4">{body}</div>;
    }

    return (
        <Card className="border-border/80 shadow-apple">
            <CardContent className="p-4">{body}</CardContent>
        </Card>
    );
}
