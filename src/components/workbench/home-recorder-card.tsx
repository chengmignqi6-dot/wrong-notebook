"use client";

import { useEffect } from "react";
import { Camera, ChevronUp, FileUp, PenLine, Sparkles } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ProgressFeedback } from "@/components/ui/progress-feedback";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useLanguage } from "@/contexts/LanguageContext";
import { useWorkbench } from "@/contexts/WorkbenchContext";
import { MAX_QUESTION_PARTS, useQuestionImport } from "@/lib/hooks/use-question-import";
import { useStoredChoice } from "@/lib/hooks/use-stored-choice";
import { HOME_INPUT_MODES, INPUT_MODE_STORAGE_KEY, type HomeInputMode } from "@/lib/ui-preferences";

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

interface HomeRecorderCardProps {
    expanded: boolean;
    onExpandedChange: (next: boolean) => void;
    preferredNotebookId?: string;
    onRecorded?: () => void;
}

/** 工作台首页嵌入式录题面板：直接支持拍照/多图、文字解析、文件导入与手动录入，年级自动跟随首页设置 */
export function HomeRecorderCard({ expanded, onExpandedChange, preferredNotebookId, onRecorded }: HomeRecorderCardProps) {
    const { t } = useLanguage();
    const { notebooks, currentGradeSemester } = useWorkbench();
    const [inputMode, setInputMode] = useStoredChoice<HomeInputMode>(INPUT_MODE_STORAGE_KEY, HOME_INPUT_MODES, "image");
    const { context: importCtx, update: updateImportCtx } = useImportContext(preferredNotebookId);

    // 当首页切换科目 Tab 时，同步默认录入错题本
    useEffect(() => {
        if (preferredNotebookId && importCtx.notebookId !== preferredNotebookId) {
            updateImportCtx({ notebookId: preferredNotebookId });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅响应首页学科切换同步目标错题本
    }, [preferredNotebookId]);

    const effectiveNotebookId = importCtx.notebookId || preferredNotebookId || notebooks[0]?.id || null;
    const targetNotebook = effectiveNotebookId ? notebooks.find((n) => n.id === effectiveNotebookId) : undefined;
    const effectiveGrade = currentGradeSemester || importCtx.gradeSemester || null;

    const flow = useQuestionImport({
        logPrefix: "[HomeRecorder]",
        analyzeSubjectId: effectiveNotebookId,
        importSubjectId: effectiveNotebookId,
        textNotebook: targetNotebook && { id: targetNotebook.id, name: targetNotebook.name },
        gradeSemester: effectiveGrade,
        paperLevel: importCtx.paperLevel || null,
        source: importCtx.source.trim() || null,
    });

    // 有新入库结果时自动通知首页刷新统计
    useEffect(() => {
        if (flow.lastImported) {
            onRecorded?.();
        }
    }, [flow.lastImported, onRecorded]);

    const handleDirectSave = async (data: DirectEntry): Promise<void> => {
        flow.setAnalysisStep("saving");
        await flow.saveQuestion({
            ...data,
            gradeSemester: effectiveGrade || data.gradeSemester,
            wrongAnswerText: data.wrongAnswerText || null,
            mistakeAnalysis: data.mistakeAnalysis || null,
            mistakeStatus: data.mistakeStatus || "unknown",
            originalImageUrl: "",
        });
        flow.setAnalysisStep("idle");
        onRecorded?.();
    };

    const inputModes = [
        { value: "image" as const, icon: Camera, label: t.app?.uploadImage || "Take Photo" },
        { value: "text" as const, icon: Sparkles, label: t.app?.manualInput || "Manual Input" },
        { value: "file" as const, icon: FileUp, label: t.app?.fileImport || "Import File" },
        { value: "direct" as const, icon: PenLine, label: t.app?.directInput || "Manual Entry" },
    ];

    const showBody = expanded || flow.step === "review" || Boolean(flow.batchImages) || Boolean(flow.pendingTask) || flow.parts.length > 0;

    return (
        <section id="home-recorder" className="space-y-4">
            <ProgressFeedback status={flow.analysisStep} completed={flow.completedStages} />
            <QuestionSaveError message={flow.saveError} onDismiss={flow.dismissSaveError} />

            {showBody && (
                <Card className="overflow-hidden border border-border/80 bg-card shadow-apple animate-in fade-in slide-in-from-top-2 duration-200">
                    <CardContent className="p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-accent text-primary">
                                    <Camera className="h-5 w-5" />
                                </span>
                                <div>
                                    <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-foreground">
                                        {t.workbench.homeRecordTitle}
                                    </h2>
                                    <p className="text-[13px] text-muted-foreground">
                                        {t.app.importContextHint}
                                    </p>
                                </div>
                            </div>
                            <Button
                                variant="secondary"
                                className="rounded-full px-4"
                                onClick={() => onExpandedChange(false)}
                            >
                                <ChevronUp className="h-4 w-4" />
                                {t.workbench.homeRecordCollapse}
                            </Button>
                        </div>

                        <div className="mt-5 space-y-4 border-t border-border/70 pt-5">
                            {flow.step === "upload" && (
                                <>
                                    <ImportContextBar
                                        value={{ ...importCtx, notebookId: effectiveNotebookId || "" }}
                                        onChange={updateImportCtx}
                                        notebooks={notebooks}
                                        disabled={flow.isBusy}
                                        compact
                                    />

                                    <SegmentedControl options={inputModes} value={inputMode} onChange={setInputMode} />

                                    {flow.pendingTask && (
                                        <PendingImportTask task={flow.pendingTask} onRefresh={flow.refreshPendingTask} onDismiss={flow.dismissPendingTask} />
                                    )}

                                    {flow.lastImported && (
                                        <ImportResultBanner imported={flow.lastImported} onDismiss={flow.dismissImported} />
                                    )}

                                    {flow.batchImages ? (
                                        <BatchImportPanel
                                            images={flow.batchImages}
                                            subjectId={effectiveNotebookId}
                                            gradeSemester={effectiveGrade}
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
                                        <FileImportPanel defaultNotebookId={effectiveNotebookId || undefined} />
                                    ) : (
                                        <DirectTextEditor
                                            onSubmit={handleDirectSave}
                                            defaultNotebookId={effectiveNotebookId || undefined}
                                            defaultNotebookName={targetNotebook?.name}
                                            isSaving={flow.analysisStep === "saving"}
                                        />
                                    )}
                                </>
                            )}

                            {flow.step === "review" && flow.parsedData && (
                                <CorrectionEditor
                                    initialData={{
                                        ...flow.parsedData,
                                        gradeSemester: effectiveGrade || flow.parsedData.gradeSemester,
                                        paperLevel: importCtx.paperLevel || undefined,
                                        source: importCtx.source.trim() || flow.parsedData.source,
                                    }}
                                    onSave={flow.saveReviewed}
                                    onCancel={flow.cancelReview}
                                    imagePreview={flow.currentImage}
                                    initialSubjectId={effectiveNotebookId || undefined}
                                    aiTimeout={flow.aiTimeout}
                                />
                            )}
                        </div>
                    </CardContent>
                </Card>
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
        </section>
    );
}
