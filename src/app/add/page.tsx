"use client";

import { useState, Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Camera, FileUp, PenLine, Sparkles } from "lucide-react";
import { BatchImportPanel } from "@/components/batch-import-panel";
import { CorrectionEditor } from "@/components/correction-editor";
import { DirectTextEditor } from "@/components/direct-text-editor";
import { FileImportPanel } from "@/components/file-import/file-import-panel";
import { ImageCropper } from "@/components/image-cropper";
import { ImportContextBar, useImportContext } from "@/components/import-context-bar";
import { ImportResultBanner } from "@/components/import-result-banner";
import { PendingImportTask } from "@/components/import-tasks/pending-import-task";
import { QuestionPartsBar } from "@/components/question-parts-bar";
import { QuestionSaveError } from "@/components/question-save-error";
import { TextInputZone } from "@/components/text-input-zone";
import { UploadZone } from "@/components/upload-zone";
import { PageHeader } from "@/components/ui/page-header";
import { PageLoading } from "@/components/ui/page-loading";
import { ProgressFeedback } from "@/components/ui/progress-feedback";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useLanguage } from "@/contexts/LanguageContext";
import { apiClient } from "@/lib/api-client";
import { frontendLogger } from "@/lib/frontend-logger";
import { usePageTitle } from "@/lib/page-title";
import { MAX_QUESTION_PARTS, useQuestionImport } from "@/lib/hooks/use-question-import";
import { useStoredChoice } from "@/lib/hooks/use-stored-choice";
import { HOME_INPUT_MODES, INPUT_MODE_STORAGE_KEY } from "@/lib/ui-preferences";
import type { HomeInputMode } from "@/lib/ui-preferences";
import type { Notebook } from "@/types/api";

interface DirectEntry {
    questionText: string;
    answerText: string;
    analysis: string;
    wrongAnswerText: string;
    mistakeAnalysis: string;
    mistakeStatus: string;
    knowledgePoints: string[];
    subjectId: string;
    gradeSemester?: string;
    paperLevel?: string;
}

function AddMistakeContent() {
    const { t } = useLanguage();
    usePageTitle(t.pageTitle.addError);
    const searchParams = useSearchParams();
    const initialNotebookId = searchParams.get("notebook");
    const [notebooks, setNotebooks] = useState<Notebook[]>([]);
    const [inputMode, setInputMode] = useStoredChoice<HomeInputMode>(INPUT_MODE_STORAGE_KEY, HOME_INPUT_MODES, "image");
    const { context: importCtx, update: updateImportCtx } = useImportContext(initialNotebookId);

    const targetNotebookId = importCtx.notebookId || initialNotebookId || null;
    const targetNotebook = targetNotebookId ? notebooks.find((n) => n.id === targetNotebookId) : undefined;

    const flow = useQuestionImport({
        logPrefix: "[AddMistake]",
        analyzeSubjectId: targetNotebookId,
        importSubjectId: targetNotebookId,
        textNotebook: targetNotebook && { id: targetNotebook.id, name: targetNotebook.name },
        gradeSemester: importCtx.gradeSemester || null,
        paperLevel: importCtx.paperLevel || null,
        source: importCtx.source.trim() || null,
    });

    useEffect(() => {
        apiClient.get<Notebook[]>("/api/notebooks")
            .then(setNotebooks)
            .catch((err) => frontendLogger.error("[AddMistake]", "Failed to fetch notebooks", { error: err }));
    }, []);

    const handleDirectSave = async (data: DirectEntry): Promise<void> => {
        flow.setAnalysisStep("saving");
        await flow.saveQuestion({
            ...data,
            wrongAnswerText: data.wrongAnswerText || null,
            mistakeAnalysis: data.mistakeAnalysis || null,
            mistakeStatus: data.mistakeStatus || "unknown",
            originalImageUrl: "",
        });
        flow.setAnalysisStep("idle");
    };

    const primaryInputModes = [
        { value: "image" as const, icon: Camera, label: t.app?.uploadImage || "Take Photo" },
        { value: "text" as const, icon: Sparkles, label: t.app?.manualInput || "Manual Input" },
    ];
    const secondaryInputModes = [
        { value: "file" as const, icon: FileUp, label: t.app?.fileImport || "Import File" },
        { value: "direct" as const, icon: PenLine, label: t.app?.directInput || "Manual Entry" },
    ];

    return (
        <main className="min-h-screen">
            <ProgressFeedback status={flow.analysisStep} completed={flow.completedStages} />

            <div className={`mx-auto space-y-6 px-4 py-5 md:px-6 md:py-7 lg:px-8 ${flow.step === "review" ? "max-w-7xl" : "max-w-4xl"}`}>
                <QuestionSaveError message={flow.saveError} onDismiss={flow.dismissSaveError} />
                {flow.step === "upload" && (
                    <>
                        <PageHeader
                            backHref="/"
                            title={t.app.addError}
                            description={t.app.importContextHint}
                        />

                        <div className="space-y-4">
                            <ImportContextBar
                                value={importCtx}
                                onChange={updateImportCtx}
                                notebooks={notebooks}
                                disabled={flow.isBusy}
                            />

                            {/* 高频拍照/文字置于主分段器，低频文件导入/手动录入收为右侧紧凑次级入口 */}
                            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between" data-testid="add-input-mode-bar">
                                <SegmentedControl
                                    options={primaryInputModes}
                                    value={inputMode === "image" || inputMode === "text" ? inputMode : null}
                                    onChange={setInputMode}
                                    className="sm:w-auto sm:min-w-[260px]"
                                />
                                <div className="flex flex-wrap items-center gap-2">
                                    {secondaryInputModes.map((mode) => {
                                        const Icon = mode.icon;
                                        const active = inputMode === mode.value;
                                        return (
                                            <button
                                                key={mode.value}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() => setInputMode(mode.value)}
                                                className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                                                    active
                                                        ? "border-foreground bg-foreground text-background shadow-apple"
                                                        : "border-border/80 bg-card text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                                                }`}
                                            >
                                                <Icon className="h-3.5 w-3.5" />
                                                <span>{mode.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {flow.pendingTask && (
                                <PendingImportTask task={flow.pendingTask} onRefresh={flow.refreshPendingTask} onDismiss={flow.dismissPendingTask} />
                            )}

                            {flow.lastImported && (
                                <ImportResultBanner imported={flow.lastImported} onDismiss={flow.dismissImported} />
                            )}

                            {flow.batchImages ? (
                                <BatchImportPanel
                                    images={flow.batchImages}
                                    subjectId={targetNotebookId}
                                    gradeSemester={importCtx.gradeSemester || null}
                                    paperLevel={importCtx.paperLevel || null}
                                    source={importCtx.source}
                                    onClose={flow.closeBatch}
                                />
                            ) : inputMode === "image" ? (
                                <>
                                    {flow.parts.length > 0 && (
                                        <QuestionPartsBar
                                            parts={flow.parts.map((part) => part.dataUrl)}
                                            busy={flow.isBusy}
                                            onFinish={() => void flow.finishParts()}
                                            onDiscard={flow.discardParts}
                                        />
                                    )}
                                    <UploadZone onImageSelect={flow.selectImage} onImagesSelect={flow.selectImages} isAnalyzing={flow.isBusy} />
                                </>
                            ) : inputMode === "text" ? (
                                <TextInputZone
                                    onSubmit={flow.submitText}
                                    isAnalyzing={flow.isBusy}
                                    defaultNotebookName={targetNotebook?.name}
                                    onCreateBatch={flow.createTextBatch}
                                    creatingBatch={flow.creatingBatch}
                                    onSwitchToFileImport={() => setInputMode("file")}
                                />
                            ) : inputMode === "file" ? (
                                <FileImportPanel defaultNotebookId={targetNotebookId || undefined} />
                            ) : (
                                <DirectTextEditor
                                    onSubmit={handleDirectSave}
                                    defaultNotebookId={targetNotebookId || undefined}
                                    defaultNotebookName={targetNotebook?.name}
                                    isSaving={flow.analysisStep === "saving"}
                                />
                            )}
                        </div>
                    </>
                )}

                {flow.croppingImage && (
                    <ImageCropper
                        imageSrc={flow.croppingImage}
                        open={flow.isCropperOpen}
                        onClose={flow.closeCropper}
                        onRegionsSelected={flow.cropRegions}
                        allowMulti={flow.parts.length === 0}
                        onAutoSplit={flow.parts.length === 0 ? flow.autoSplitImage : undefined}
                        onAddPart={flow.parts.length < MAX_QUESTION_PARTS - 1 ? flow.addPart : undefined}
                        partCount={flow.parts.length}
                    />
                )}

                {flow.step === "review" && flow.parsedData && (
                    <CorrectionEditor
                        initialData={{
                            ...flow.parsedData,
                            gradeSemester: importCtx.gradeSemester || flow.parsedData.gradeSemester,
                            paperLevel: importCtx.paperLevel || undefined,
                            source: importCtx.source.trim() || flow.parsedData.source,
                        }}
                        onSave={flow.saveReviewed}
                        onCancel={flow.cancelReview}
                        imagePreview={flow.currentImage}
                        initialSubjectId={targetNotebookId || undefined}
                        aiTimeout={flow.aiTimeout}
                    />
                )}
            </div>
        </main>
    );
}

export default function AddMistakePage() {
    return (
        <Suspense fallback={<PageLoading />}>
            <AddMistakeContent />
        </Suspense>
    );
}
