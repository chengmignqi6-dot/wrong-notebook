"use client";

import { ClipboardPaste, Loader2, Monitor } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";

interface PasteButtonProps {
    onPaste: () => void;
    isAnalyzing: boolean;
}

/** 剪贴板粘贴按钮 */
export function PasteButton({ onPaste, isAnalyzing }: PasteButtonProps) {
    const { t } = useLanguage();

    return (
        <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onPaste}
            disabled={isAnalyzing}
            title={t.upload.pasteDesc}
            className="w-full sm:w-auto"
        >
            <ClipboardPaste className="h-4 w-4" />
            {t.upload.paste}
        </Button>
    );
}

interface ScreenshotButtonProps {
    onScreenshot: () => void;
    isAnalyzing: boolean;
    isScreenshotting: boolean;
}

/** 屏幕截图按钮 */
export function ScreenshotButton({ onScreenshot, isAnalyzing, isScreenshotting }: ScreenshotButtonProps) {
    const { t } = useLanguage();

    return (
        <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onScreenshot}
            disabled={isAnalyzing || isScreenshotting}
            title={t.upload.screenshotDesc}
            className="w-full sm:w-auto"
        >
            {isScreenshotting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
                <Monitor className="h-4 w-4" />
            )}
            {isScreenshotting ? t.common.pleaseWait : t.upload.screenshot}
        </Button>
    );
}
