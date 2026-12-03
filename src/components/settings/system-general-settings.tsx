"use client";

import type { Dispatch, SetStateAction } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FigureReviewSetting } from "@/components/settings/figure-review-setting";
import { QuestionNumberingSetting } from "@/components/settings/question-numbering-setting";
import { TimeZoneSetting } from "@/components/settings/time-zone-setting";
import { useLanguage } from "@/contexts/LanguageContext";
import { useQuestionNumbering } from "@/contexts/QuestionNumberingContext";
import { useTimeZone } from "@/contexts/TimeZoneContext";
import type { AppConfig } from "@/types/api";

/** AI 识别超时的允许范围（秒） */
const MIN_TIMEOUT_SECONDS = 120;
const MAX_TIMEOUT_SECONDS = 600;

interface SystemGeneralSettingsProps {
    config: AppConfig;
    setConfig: Dispatch<SetStateAction<AppConfig>>;
    disabled: boolean;
}

/** 高级/管理员区：部署级全局系统参数（应用时区、题目编号方式、AI 配图校正、AI 分析超时） */
export function SystemGeneralSettings({ config, setConfig, disabled }: SystemGeneralSettingsProps) {
    const { t } = useLanguage();
    const { timeZone } = useTimeZone();
    const { numbering } = useQuestionNumbering();
    const setTimeoutSeconds = (seconds: number) =>
        setConfig((prev) => ({ ...prev, timeouts: { ...prev.timeouts, analyze: seconds * 1000 } }));

    return (
        <div className="space-y-4 rounded-lg border bg-muted/30 p-4">
            <TimeZoneSetting
                value={config.timeZone ?? timeZone}
                onChange={(value) => setConfig((current) => ({ ...current, timeZone: value }))}
                disabled={disabled}
            />

            <QuestionNumberingSetting
                value={config.questionNumbering ?? numbering}
                onChange={(value) => setConfig((current) => ({ ...current, questionNumbering: value }))}
                disabled={disabled}
            />

            <FigureReviewSetting
                value={config.figureReview === true}
                onChange={(value) => setConfig((current) => ({ ...current, figureReview: value }))}
                disabled={disabled}
            />

            <div className="space-y-2 border-t pt-4">
                <Label>{t.settings?.general?.timeoutLabel || "AI Analysis Timeout (Seconds)"}</Label>
                <Input
                    type="number"
                    value={config.timeouts?.analyze ? config.timeouts.analyze / 1000 : ""}
                    disabled={disabled}
                    onChange={(e) => {
                        // 输入时不限制范围，失去焦点时再校正
                        const val = e.target.value === "" ? 0 : parseInt(e.target.value, 10);
                        setTimeoutSeconds(Number.isNaN(val) ? 0 : val);
                    }}
                    onBlur={() => {
                        const current = (config.timeouts?.analyze || 0) / 1000;
                        const safe = Math.min(MAX_TIMEOUT_SECONDS, Math.max(MIN_TIMEOUT_SECONDS, current));
                        if (safe !== current) setTimeoutSeconds(safe);
                    }}
                    min={MIN_TIMEOUT_SECONDS}
                    max={MAX_TIMEOUT_SECONDS}
                />
                <p className="text-xs text-muted-foreground">
                    {t.settings?.general?.timeoutDesc || "Increase this value if you experience frequent timeouts during AI analysis."}
                </p>
            </div>
        </div>
    );
}
