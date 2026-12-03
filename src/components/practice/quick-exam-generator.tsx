"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarRange, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLanguage } from "@/contexts/LanguageContext";
import { useWorkbench } from "@/contexts/WorkbenchContext";
import { apiClient } from "@/lib/api-client";
import { getApiErrorMessage } from "@/lib/error-message";
import { toast } from "@/lib/feedback";

type DateRangeOption = "today" | "yesterday" | "last7days" | "last30days" | "custom";

const ALL_NOTEBOOKS = "__all__";

/** 按时间段一键汇总错题生成新练习卷（无需先逐题举一反三） */
export function QuickExamGenerator() {
    const { t, language } = useLanguage();
    const { notebooks } = useWorkbench();
    const router = useRouter();
    const [notebookId, setNotebookId] = useState(ALL_NOTEBOOKS);
    const [dateRange, setDateRange] = useState<DateRangeOption>("today");
    const [createdFrom, setCreatedFrom] = useState("");
    const [createdTo, setCreatedTo] = useState("");
    const [mode, setMode] = useState<"generate" | "original">("generate");
    const [submitting, setSubmitting] = useState(false);

    const rangeOptions: Array<{ value: DateRangeOption; label: string }> = [
        { value: "today", label: t.exam.dateRanges.today },
        { value: "yesterday", label: t.exam.dateRanges.yesterday },
        { value: "last7days", label: t.exam.dateRanges.last7days },
        { value: "last30days", label: t.exam.dateRanges.last30days },
        { value: "custom", label: t.exam.dateRanges.custom },
    ];

    const handleGenerate = async () => {
        if (dateRange === "custom" && !createdFrom && !createdTo) {
            toast.warning(t.exam.dateRangeCustomHint);
            return;
        }
        setSubmitting(true);
        try {
            const paper = await apiClient.post<{ id: string }>("/api/exams", {
                ...(notebookId !== ALL_NOTEBOOKS ? { subjectIds: [notebookId] } : {}),
                dateRange,
                ...(dateRange === "custom" && createdFrom ? { createdFrom } : {}),
                ...(dateRange === "custom" && createdTo ? { createdTo } : {}),
                scope: "all",
                count: 50,
                mode,
                ...(mode === "generate" ? { difficulty: "medium" } : {}),
                language,
            });
            router.push(`/exams/${paper.id}`);
        } catch (error) {
            const msg = getApiErrorMessage(error);
            toast.error(msg === "NO_SOURCE_ITEMS" ? t.exam.noSource : (msg || t.common.error));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Card className="border-border/80 bg-card shadow-apple">
            <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-[17px]">
                    <CalendarRange className="h-5 w-5 text-primary" />
                    {t.practice.quickExamTitle}
                </CardTitle>
                <CardDescription className="text-[13px]">{t.practice.quickExamDesc}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="space-y-2">
                    <Label className="text-[12px] text-muted-foreground">{t.exam.dateRangeLabel}</Label>
                    <div className="flex flex-wrap gap-2">
                        {rangeOptions.map((opt) => (
                            <button
                                key={opt.value}
                                type="button"
                                aria-pressed={dateRange === opt.value}
                                onClick={() => setDateRange(opt.value)}
                                className={`rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-all duration-150 ${
                                    dateRange === opt.value
                                        ? "border-foreground bg-foreground text-background shadow-apple"
                                        : "border-border/80 bg-secondary/50 text-foreground hover:bg-secondary"
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </div>

                {dateRange === "custom" && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="quick-exam-from" className="text-xs text-muted-foreground">{t.exam.dateFrom}</Label>
                            <Input id="quick-exam-from" type="date" value={createdFrom} onChange={(e) => setCreatedFrom(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="quick-exam-to" className="text-xs text-muted-foreground">{t.exam.dateTo}</Label>
                            <Input id="quick-exam-to" type="date" value={createdTo} onChange={(e) => setCreatedTo(e.target.value)} />
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                        <Label className="text-xs text-muted-foreground">{t.exam.notebooks}</Label>
                        <Select value={notebookId} onValueChange={setNotebookId}>
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ALL_NOTEBOOKS}>{t.exam.scopes.all}</SelectItem>
                                {notebooks.map((nb) => (
                                    <SelectItem key={nb.id} value={nb.id}>{nb.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1.5">
                        <Label className="text-xs text-muted-foreground">{t.exam.modeLabel}</Label>
                        <div className="grid h-10 grid-cols-2 items-center gap-1 rounded-xl bg-secondary/80 p-1">
                            <button
                                type="button"
                                aria-pressed={mode === "generate"}
                                onClick={() => setMode("generate")}
                                className={`h-full rounded-lg px-2 text-sm transition-all duration-150 ${mode === "generate" ? "bg-card font-semibold text-foreground shadow-[0_1px_3px_rgba(38,36,31,0.08)]" : "text-muted-foreground hover:text-foreground"}`}
                            >
                                {t.exam.modes.generate}
                            </button>
                            <button
                                type="button"
                                aria-pressed={mode === "original"}
                                onClick={() => setMode("original")}
                                className={`h-full rounded-lg px-2 text-sm transition-all duration-150 ${mode === "original" ? "bg-card font-semibold text-foreground shadow-[0_1px_3px_rgba(38,36,31,0.08)]" : "text-muted-foreground hover:text-foreground"}`}
                            >
                                {t.exam.modes.original}
                            </button>
                        </div>
                    </div>
                </div>

                <Button onClick={handleGenerate} disabled={submitting} className="h-10 w-full sm:w-auto sm:px-6">
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    {submitting ? t.exam.creating : t.practice.quickExamSubmit}
                </Button>
            </CardContent>
        </Card>
    );
}
