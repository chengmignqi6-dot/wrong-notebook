"use client";

import { useState } from "react";
import { CalendarClock, ChevronDown, GraduationCap, Loader2, Sparkles } from "lucide-react";
import { useNotebookScopeLabels } from "@/components/notebook-scope-label";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTimeZone } from "@/contexts/TimeZoneContext";
import { useWorkbench } from "@/contexts/WorkbenchContext";
import { getApiErrorMessage } from "@/lib/error-message";
import { toast } from "@/lib/feedback";
import { getNaturalSemesterKey, resolveStageAndLevel, type EducationStageKey } from "@/lib/grade-calculator";
import { gradesForStage } from "@/lib/grade-options";
import { cn } from "@/lib/utils";

const STAGES: EducationStageKey[] = ["primary", "junior_high", "senior_high", "university"];

/** 首页唯一的孩子学习年级单入口：设定后全局围绕该年级运转，并随寒暑假自动升级 */
export function ChildGradePicker() {
    const { t } = useLanguage();
    const { stageLabel } = useNotebookScopeLabels();
    const { timeZone } = useTimeZone();
    const { currentGradeSemester, currentStage, autoPromote, nextPromotion, setChildGrade } = useWorkbench();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);

    const naturalSem = getNaturalSemesterKey(new Date(), timeZone);
    const [stage, setStage] = useState<EducationStageKey>("primary");
    const [gradeName, setGradeName] = useState<string>("三年级");
    const [semester, setSemester] = useState<"上" | "下">(naturalSem === "1st" ? "上" : "下");

    const openPicker = () => {
        if (currentGradeSemester) {
            const parsed = resolveStageAndLevel(currentGradeSemester);
            if (parsed) {
                const list = gradesForStage(parsed.educationStage);
                setStage(parsed.educationStage);
                setGradeName(list[parsed.gradeLevel - 1] || list[0] || "三年级");
                setSemester(parsed.semesterKey === "1st" ? "上" : "下");
            }
        } else {
            setStage(currentStage || "primary");
            setGradeName("三年级");
            setSemester(naturalSem === "1st" ? "上" : "下");
        }
        setOpen(true);
    };

    const handleStageSelect = (nextStage: EducationStageKey) => {
        setStage(nextStage);
        const list = gradesForStage(nextStage);
        if (!list.includes(gradeName)) {
            setGradeName(list[0] || "");
        }
    };

    const handleConfirm = async () => {
        const value = `${gradeName}${semester}`;
        setSaving(true);
        try {
            const res = await setChildGrade(value);
            if (res) {
                const hint = res.autoPromote && res.nextPromotion
                    ? t.workbench.childGradeAutoHint
                        .replace("{month}", String(res.nextPromotion.promoteMonth))
                        .replace("{next}", res.nextPromotion.nextGradeSemester)
                    : t.workbench.childGradeFixedHint;
                toast.success(
                    t.workbench.childGradeSaved
                        .replace("{grade}", res.gradeSemester)
                        .replace("{hint}", hint),
                );
                setOpen(false);
            }
        } catch (error) {
            toast.error(getApiErrorMessage(error) || t.common.error);
        } finally {
            setSaving(false);
        }
    };

    const grades = gradesForStage(stage);
    const promoteText = autoPromote && nextPromotion
        ? t.workbench.childGradeAutoHint
            .replace("{month}", String(nextPromotion.promoteMonth))
            .replace("{next}", nextPromotion.nextGradeSemester)
        : currentGradeSemester
            ? t.workbench.childGradeFixedHint
            : null;

    return (
        <>
            <button
                type="button"
                onClick={openPicker}
                className={cn(
                    "group inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-left transition-all duration-200 active:scale-[0.98]",
                    currentGradeSemester
                        ? "border-primary/25 bg-card text-foreground shadow-[0_1px_3px_rgba(38,36,31,0.05)] hover:border-primary/50 hover:bg-accent/40"
                        : "border-primary bg-primary text-primary-foreground shadow-[0_4px_14px_rgba(238,90,42,0.25)] hover:bg-primary/92",
                )}
            >
                <span
                    className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                        currentGradeSemester ? "bg-accent text-primary" : "bg-white/20 text-white",
                    )}
                >
                    <GraduationCap className="h-4 w-4" />
                </span>
                <span className="flex flex-col leading-tight">
                    <span className="text-[13px] font-semibold tracking-[-0.01em]">
                        {currentGradeSemester || t.workbench.childGradeUnset}
                    </span>
                    {promoteText && (
                        <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                            <CalendarClock className="h-3 w-3" />
                            {promoteText}
                        </span>
                    )}
                </span>
                <ChevronDown className={cn("h-3.5 w-3.5 opacity-60 transition-transform group-hover:translate-y-0.5", !currentGradeSemester && "text-white opacity-90")} />
            </button>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="rounded-[24px] sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">
                            {t.workbench.childGradeDialogTitle}
                        </DialogTitle>
                        <DialogDescription className="text-[13px] leading-relaxed">
                            {t.workbench.childGradeDialogDesc}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        {/* 学段切换（Apple 分段控件风格） */}
                        <div className="grid grid-cols-4 gap-1 rounded-[14px] bg-secondary/80 p-1">
                            {STAGES.map((st) => (
                                <button
                                    key={st}
                                    type="button"
                                    onClick={() => handleStageSelect(st)}
                                    className={cn(
                                        "rounded-[10px] py-2 text-[13px] font-medium transition-all",
                                        stage === st
                                            ? "bg-card text-foreground shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                                            : "text-muted-foreground hover:text-foreground",
                                    )}
                                >
                                    {stageLabel(st)}
                                </button>
                            ))}
                        </div>

                        {/* 年级网格 */}
                        <div className="grid grid-cols-3 gap-2">
                            {grades.map((g) => (
                                <button
                                    key={g}
                                    type="button"
                                    onClick={() => setGradeName(g)}
                                    className={cn(
                                        "rounded-[14px] border px-3 py-2.5 text-[14px] font-medium transition-all active:scale-[0.98]",
                                        gradeName === g
                                            ? "border-primary bg-accent/80 font-semibold text-accent-foreground shadow-xs"
                                            : "border-border/80 bg-card text-foreground hover:border-foreground/25 hover:bg-secondary/50",
                                    )}
                                >
                                    {g}
                                </button>
                            ))}
                        </div>

                        {/* 上/下学期选择 */}
                        <div className="grid grid-cols-2 gap-2">
                            {(["上", "下"] as const).map((sem) => {
                                const isNatural = (sem === "上" && naturalSem === "1st") || (sem === "下" && naturalSem === "2nd");
                                return (
                                    <button
                                        key={sem}
                                        type="button"
                                        onClick={() => setSemester(sem)}
                                        className={cn(
                                            "flex items-center justify-center gap-1.5 rounded-[14px] border px-3 py-2.5 text-[14px] font-medium transition-all",
                                            semester === sem
                                                ? "border-primary bg-primary text-primary-foreground shadow-xs"
                                                : "border-border/80 bg-card text-foreground hover:bg-secondary/50",
                                        )}
                                    >
                                        <span>{sem === "上" ? t.settings.account.firstSemester : t.settings.account.secondSemester}</span>
                                        {isNatural && (
                                            <Sparkles className="h-3.5 w-3.5 opacity-80" />
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        <p className="rounded-[12px] bg-secondary/60 px-3.5 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
                            {((semester === "上" && naturalSem === "1st") || (semester === "下" && naturalSem === "2nd"))
                                ? t.workbench.childGradeAutoToast
                                : t.workbench.childGradeFixedHint}
                        </p>
                    </div>

                    <DialogFooter className="gap-2">
                        <Button variant="outline" className="rounded-full" onClick={() => setOpen(false)}>
                            {t.common.cancel}
                        </Button>
                        <Button className="rounded-full px-6" onClick={handleConfirm} disabled={saving || !gradeName}>
                            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                            {t.common.save}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
