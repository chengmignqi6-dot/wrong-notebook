"use client";

import { Atom, BookOpen, BookText, ChevronRight, FlaskConical, Globe, Landmark, Languages, Leaf, Microscope, Scale, Sigma } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { NotebookScopeLabel } from "@/components/notebook-scope-label";
import { resolveNotebookScope } from "@/lib/notebook-scope";
import type { NotebookSubject } from "@/lib/notebook-scope";

interface NotebookCardProps {
    name: string;
    stage?: string | null;
    subjectKey?: string | null;
    errorCount: number;
    onClick: () => void;
    itemLabel?: string;
}

/** 各学科的图标与护眼低饱和柔和配色，统一暖纸视觉氛围 */
const SUBJECT_STYLE: Record<NotebookSubject, { icon: LucideIcon; className: string }> = {
    math: { icon: Sigma, className: "bg-[#FCEBE3] text-[#D84E24] dark:bg-[#F27244]/15 dark:text-[#FFA382]" },
    english: { icon: Languages, className: "bg-[#E7F4EE] text-[#268462] dark:bg-[#3BB388]/15 dark:text-[#7CD6B4]" },
    chinese: { icon: BookText, className: "bg-[#FBECEB] text-[#C44D46] dark:bg-[#E46C55]/15 dark:text-[#F4A193]" },
    science: { icon: Microscope, className: "bg-[#EFEDF8] text-[#6B62A6] dark:bg-[#9D96CC]/15 dark:text-[#C5C0E8]" },
    physics: { icon: Atom, className: "bg-[#FAF1DE] text-[#B87D1E] dark:bg-[#E5B24C]/15 dark:text-[#F4CE7C]" },
    chemistry: { icon: FlaskConical, className: "bg-[#E6F2F4] text-[#2F7D8A] dark:bg-[#7DB2D1]/15 dark:text-[#A9D1E8]" },
    biology: { icon: Leaf, className: "bg-[#EDF5E6] text-[#4E8534] dark:bg-[#8CC47A]/15 dark:text-[#B3DEA5]" },
    history: { icon: Landmark, className: "bg-[#F9EFE3] text-[#B66A2B] dark:bg-[#D99580]/15 dark:text-[#EDBA9E]" },
    geography: { icon: Globe, className: "bg-[#E8F1F6] text-[#3B7699] dark:bg-[#7DB2D1]/15 dark:text-[#A9D1E8]" },
    politics: { icon: Scale, className: "bg-[#F9EAE6] text-[#BA4B39] dark:bg-[#E46C55]/15 dark:text-[#F4A193]" },
};

const DEFAULT_STYLE = { icon: BookOpen, className: "bg-accent text-accent-foreground" };

export function NotebookCard({ name, stage, subjectKey, errorCount, onClick, itemLabel = "items" }: NotebookCardProps) {
    const scope = resolveNotebookScope({ name, stage, subjectKey });
    const { icon: Icon, className: iconClass } = scope.subject ? SUBJECT_STYLE[scope.subject] : DEFAULT_STYLE;

    return (
        <div
            role="link"
            tabIndex={0}
            className="group relative flex cursor-pointer items-center gap-4 rounded-[20px] border border-border/80 bg-card p-5 shadow-apple transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/15 hover:shadow-apple-hover active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={onClick}
            onKeyDown={(e) => {
                if (e.key === "Enter") onClick();
            }}
        >
            <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] ${iconClass}`}>
                <Icon className="h-6 w-6" />
            </div>

            <div className="min-w-0 flex-1">
                <h3 className="truncate text-[16px] font-semibold tracking-[-0.015em] text-foreground">{name}</h3>
                <p className="mt-1 flex items-center gap-1.5 text-[13px] text-muted-foreground">
                    <span className="font-semibold tabular-nums text-foreground">{errorCount}</span>
                    {itemLabel}
                    <span className="text-border">·</span>
                    <NotebookScopeLabel notebook={{ name, stage, subjectKey }} className="truncate" />
                </p>
            </div>

            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5" />
        </div>
    );
}
