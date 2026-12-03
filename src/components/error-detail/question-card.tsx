"use client";

import { useRef, useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { MarkdownEditor } from "@/components/markdown-editor";
import { PinyinToolbar } from "@/components/pinyin-toolbar";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { RegenerateFigureButton } from "@/components/regenerate-figure-button";
import { ReplaceQuestionImageButton } from "@/components/replace-question-image-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLanguage } from "@/contexts/LanguageContext";
import { EditButton, SaveCancelButtons, SectionHeader } from "./edit-controls";
import { CropFromOriginalImageButton } from "./crop-from-original-image-button";
import { FigureScaleEditor } from "./figure-scale-editor";
import { QuestionMetadata } from "./question-metadata";
import { QuestionTags } from "./question-tags";
import { ToggleImage } from "./toggle-image";
import type { ErrorItemDetail, UpdateErrorItem } from "./types";
import { useEditableField } from "./use-editable-field";

interface QuestionCardProps {
    item: ErrorItemDetail;
    educationStage?: string;
    /** 保存字段到服务端并合并到页面状态，失败时抛出 */
    saveFields: (fields: Partial<ErrorItemDetail>) => Promise<void>;
    /** 只合并到页面状态（服务端已更新） */
    onUpdate: UpdateErrorItem;
    reload: () => Promise<void>;
    onEnlarge: (src: string) => void;
}

/** 题目卡片：题干与配图、知识点标签、题目信息和原图 */
export function QuestionCard({ item, educationStage, saveFields, onUpdate, reload, onEnlarge }: QuestionCardProps) {
    const { t } = useLanguage();
    const [showImage, setShowImage] = useState(false);
    const question = useEditableField({
        read: () => item.questionText,
        save: (questionText) => saveFields({ questionText }),
        logLabel: 'question',
    });
    const questionTextRef = useRef<HTMLTextAreaElement>(null);

    const hasOriginalImage = Boolean(item.originalImageUrl);

    return (
        <Card>
            <CardHeader>
                <SectionHeader
                    title={<CardTitle>{t.detail.question}</CardTitle>}
                    actions={!question.editing && (
                        <div className="flex items-center gap-1.5">
                            {hasOriginalImage && (
                                <Button
                                    type="button"
                                    variant={showImage ? "secondary" : "outline"}
                                    size="sm"
                                    onClick={() => setShowImage((prev) => !prev)}
                                    className="h-8 rounded-full px-3 text-xs"
                                    data-testid="quick-original-image-toggle"
                                >
                                    <ImageIcon className="h-3.5 w-3.5" />
                                    <span>{showImage ? (t.replaceImage?.hide || "Hide original image") : (t.replaceImage?.view || "View original image")}</span>
                                </Button>
                            )}
                            <EditButton onClick={question.start} ariaLabel={`${t.common?.edit || "Edit"} ${t.detail.question}`} />
                        </div>
                    )}
                />
            </CardHeader>
            <CardContent className="space-y-4">
                {question.editing ? (
                    <div className="space-y-3">
                        <MarkdownEditor value={question.value} onChange={question.setValue} textareaRef={questionTextRef} placeholder="Enter question text..." rows={8} className="w-full font-mono text-sm" />
                        <PinyinToolbar value={question.value} onChange={question.setValue} textareaRef={questionTextRef} subject={item.subject?.name} />
                        <SaveCancelButtons onSave={question.submit} onCancel={question.cancel} />
                    </div>
                ) : (
                    <div className={showImage && hasOriginalImage ? "grid gap-5 lg:grid-cols-12 lg:items-start" : "space-y-4"}>
                        <div className={showImage && hasOriginalImage ? "space-y-4 lg:col-span-7" : "space-y-4"}>
                            <MarkdownRenderer content={item.questionText} />
                            <FigureScaleEditor
                                key={`${item.id}-${item.figureScale ?? 100}-${item.figureAlign ?? "center"}-${item.figureSource ?? "svg"}`}
                                svg={item.figureSvg}
                                image={item.figureImage}
                                source={item.figureSource}
                                scale={item.figureScale}
                                align={item.figureAlign}
                                onSave={(figureScale, figureAlign) => saveFields({ figureScale, figureAlign })}
                                onSaveSource={(figureSource) => saveFields({ figureSource })}
                            />
                        </div>
                        {showImage && item.originalImageUrl && (
                            <div
                                className="space-y-2.5 rounded-2xl border border-border/80 bg-secondary/35 p-3 lg:col-span-5"
                                data-testid="quick-original-image-pane"
                            >
                                <img
                                    src={item.originalImageUrl}
                                    alt={t.detail.originalProblem || "Original Problem"}
                                    onClick={() => onEnlarge(item.originalImageUrl!)}
                                    className="max-h-96 w-full cursor-zoom-in rounded-xl border border-border/60 bg-white object-contain"
                                />
                                <div className="flex flex-wrap items-center gap-2">
                                    <CropFromOriginalImageButton
                                        errorItemId={item.id}
                                        imageUrl={item.originalImageUrl}
                                        onDone={(originalImageUrl) => { onUpdate({ originalImageUrl }); setShowImage(true); }}
                                    />
                                    <ReplaceQuestionImageButton
                                        errorItemId={item.id}
                                        hasImage={true}
                                        onDone={(originalImageUrl) => { onUpdate({ originalImageUrl }); setShowImage(true); }}
                                    />
                                    <RegenerateFigureButton errorItemId={item.id} originalImageUrl={item.originalImageUrl} onDone={onUpdate} />
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <QuestionTags item={item} educationStage={educationStage} onChanged={reload} />
                <QuestionMetadata item={item} onChanged={reload} />

                {!showImage && (
                    <div className="pt-1">
                        <ToggleImage
                            src={item.originalImageUrl}
                            alt={t.detail.originalProblem || "Original Problem"}
                            showLabel={t.replaceImage?.view || "View original image"}
                            hideLabel={t.replaceImage?.hide || "Hide original image"}
                            variant="outline"
                            visible={false}
                            onVisibleChange={setShowImage}
                            onEnlarge={onEnlarge}
                            actions={<>
                                {item.originalImageUrl && (
                                    <CropFromOriginalImageButton
                                        errorItemId={item.id}
                                        imageUrl={item.originalImageUrl}
                                        onDone={(originalImageUrl) => { onUpdate({ originalImageUrl }); setShowImage(true); }}
                                    />
                                )}
                                <ReplaceQuestionImageButton
                                    errorItemId={item.id}
                                    hasImage={!!item.originalImageUrl}
                                    onDone={(originalImageUrl) => { onUpdate({ originalImageUrl }); setShowImage(true); }}
                                />
                                {item.originalImageUrl && <RegenerateFigureButton errorItemId={item.id} originalImageUrl={item.originalImageUrl} onDone={onUpdate} />}
                            </>}
                        />
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
