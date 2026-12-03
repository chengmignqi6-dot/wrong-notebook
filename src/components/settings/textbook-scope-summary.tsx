"use client";

import Link from "next/link";
import { BookMarked, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { useWorkbench } from "@/contexts/WorkbenchContext";
import { getTagSetName } from "@/lib/hooks/use-tag-sets";
import { DEFAULT_TAG_SET } from "@/lib/hooks/use-tag-sets";

interface TextbookScopeSummaryProps {
    /** 跳转页面前关闭设置弹窗 */
    onNavigate?: () => void;
}

/** 第一层日常设置中的「教材版本与错题本」摘要卡：直观展示各学科当前使用的教材标签体系 */
export function TextbookScopeSummary({ onNavigate }: TextbookScopeSummaryProps) {
    const { t } = useLanguage();
    const { notebooks } = useWorkbench();
    const copy = t.settings.layered.textbook;

    return (
        <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                    <h4 className="flex items-center gap-2 text-sm font-semibold">
                        <BookMarked className="h-4 w-4 text-primary" />
                        {copy.title}
                    </h4>
                    <p className="text-xs text-muted-foreground">{copy.desc}</p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" asChild onClick={onNavigate}>
                        <Link href="/stats?tab=curriculum" className="gap-1.5">
                            <span>{copy.viewCurriculum}</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                    </Button>
                    <Button variant="outline" size="sm" asChild onClick={onNavigate}>
                        <Link href="/notebooks">{copy.manageNotebooks}</Link>
                    </Button>
                </div>
            </div>

            {notebooks.length === 0 ? (
                <p className="text-xs text-muted-foreground">{copy.empty}</p>
            ) : (
                <ul className="divide-y rounded-md border bg-background/70">
                    {notebooks.map((nb) => {
                        const tagSet = nb.tagSet || DEFAULT_TAG_SET;
                        const tagSetLabel = getTagSetName(t.notebooks?.dialog, tagSet);
                        return (
                            <li key={nb.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                                <span className="font-medium">{nb.name}</span>
                                <Badge variant="secondary" className="font-normal">
                                    {tagSetLabel}
                                </Badge>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
