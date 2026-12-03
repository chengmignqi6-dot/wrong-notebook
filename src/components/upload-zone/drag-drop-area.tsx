"use client";

import type { HTMLAttributes, InputHTMLAttributes } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, UploadCloud } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface DragDropAreaProps {
    getRootProps: () => HTMLAttributes<HTMLElement>;
    getInputProps: () => InputHTMLAttributes<HTMLInputElement>;
    isDragActive: boolean;
    isAnalyzing: boolean;
}

/** 拖拽/点击上传区域 */
export function DragDropArea({ getRootProps, getInputProps, isDragActive, isAnalyzing }: DragDropAreaProps) {
    const { t, language } = useLanguage();
    const analyzingHint = language === "en"
        ? "Usually takes 10–20s; you can keep browsing other pages."
        : "通常只需 10~20 秒，识别中也可以先看别的页面。";

    return (
        <Card
            {...getRootProps()}
            className={`group cursor-pointer rounded-[18px] border-2 border-dashed shadow-none transition-all hover:border-primary/60 hover:bg-accent/35 ${isDragActive ? "border-primary bg-accent/55" : "border-border bg-card/80"
                }`}
        >
            <CardContent className="flex flex-col items-center justify-center gap-3.5 px-5 py-6 text-center sm:flex-row sm:py-5 sm:text-left">
                <input {...getInputProps()} />
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-primary transition-transform group-hover:scale-105">
                    {isAnalyzing ? (
                        <Loader2 className="h-6 w-6 animate-spin" />
                    ) : (
                        <UploadCloud className="h-6 w-6" />
                    )}
                </div>
                <div className="min-w-0 space-y-0.5">
                    <h3 className="text-[15px] font-semibold tracking-tight text-foreground">
                        {isAnalyzing ? t.app.analyzing : t.upload.analyze}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                        {isAnalyzing ? analyzingHint : t.app.dragDrop}
                    </p>
                    {!isAnalyzing && (
                        <p className="text-xs text-muted-foreground/85">
                            {t.upload.support}
                        </p>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
