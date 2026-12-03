"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, FileJson, FileText, Loader2, PencilLine, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BatchEditDialog } from "@/components/error-list/batch-edit-dialog";
import { ExportQuestionsDialog } from "@/components/error-list/export-questions-dialog";
import { MoveToNotebookDialog } from "@/components/error-list/move-to-notebook-dialog";
import { QuestionSimilarityDialog } from "@/components/question-similarity-dialog";
import { useLanguage } from "@/contexts/LanguageContext";
import { apiClient } from "@/lib/api-client";
import { getApiErrorMessage } from "@/lib/error-message";
import { toast } from "@/lib/feedback";

interface ErrorListSelectionBarProps {
    selectedIds: string[];
    deleting: boolean;
    onCancel: () => void;
    onDelete: () => void;
    /** 批量移动成功后由列表退出多选模式并刷新 */
    onMoved: () => void;
    /** 批量编辑成功后由列表刷新卡片，选中状态保留 */
    onEdited: () => void;
}

export function ErrorListSelectionBar({ selectedIds, deleting, onCancel, onDelete, onMoved, onEdited }: ErrorListSelectionBarProps) {
    const { t, language } = useLanguage();
    const router = useRouter();
    const [exportDialogOpen, setExportDialogOpen] = useState(false);
    const [moveDialogOpen, setMoveDialogOpen] = useState(false);
    const [editDialogOpen, setEditDialogOpen] = useState(false);
    const [creatingExam, setCreatingExam] = useState(false);

    const handleCreateExamFromSelected = async () => {
        if (selectedIds.length === 0) return;
        setCreatingExam(true);
        try {
            const paper = await apiClient.post<{ id: string }>("/api/exams", {
                errorItemIds: selectedIds.slice(0, 50),
                scope: "all",
                count: Math.min(selectedIds.length, 50),
                mode: "generate",
                difficulty: "medium",
                language,
            });
            router.push(`/exams/${paper.id}`);
        } catch (error) {
            toast.error(getApiErrorMessage(error) || t.common.error);
        } finally {
            setCreatingExam(false);
        }
    };

    return (
        <div className="pb-safe fixed bottom-0 left-0 right-0 z-50 border-t bg-card/95 p-4 shadow-lg backdrop-blur">
            <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1 text-sm text-muted-foreground">
                    <p>{t.notebook.selectedCount.replace("{count}", String(selectedIds.length))}</p>
                    <p className="text-xs">{t.questionSimilarity.selectTwo}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button
                        variant="default"
                        onClick={handleCreateExamFromSelected}
                        disabled={selectedIds.length === 0 || creatingExam}
                    >
                        {creatingExam ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
                        {t.practice.quickExamSubmit}
                    </Button>
                    <QuestionSimilarityDialog ids={selectedIds} />
                    <Button
                        variant="outline"
                        onClick={() => setExportDialogOpen(true)}
                        disabled={selectedIds.length === 0}
                    >
                        <FileJson className="mr-2 h-4 w-4" />
                        {t.notebook.exportJson}
                    </Button>
                    <Button
                        variant="outline"
                        onClick={() => setMoveDialogOpen(true)}
                        disabled={selectedIds.length === 0}
                    >
                        <ArrowRightLeft className="mr-2 h-4 w-4" />
                        {t.notebook.moveToNotebook}
                    </Button>
                    <Button
                        variant="outline"
                        onClick={() => setEditDialogOpen(true)}
                        disabled={selectedIds.length === 0}
                    >
                        <PencilLine className="mr-2 h-4 w-4" />
                        {t.notebook.batchEdit}
                    </Button>
                    <Button variant="outline" onClick={onCancel}><X className="mr-2 h-4 w-4" />{t.notebook.cancelSelect}</Button>
                    <Button variant="destructive" onClick={onDelete} disabled={selectedIds.length === 0 || deleting}>
                        <Trash2 className="mr-2 h-4 w-4" />{t.notebook.deleteSelected}
                    </Button>
                </div>
            </div>

            <ExportQuestionsDialog
                open={exportDialogOpen}
                onOpenChange={setExportDialogOpen}
                selectedIds={selectedIds}
            />

            <MoveToNotebookDialog
                ids={selectedIds}
                open={moveDialogOpen}
                onOpenChange={setMoveDialogOpen}
                onMoved={onMoved}
            />

            <BatchEditDialog
                ids={selectedIds}
                open={editDialogOpen}
                onOpenChange={setEditDialogOpen}
                onEdited={onEdited}
            />
        </div>
    );
}
