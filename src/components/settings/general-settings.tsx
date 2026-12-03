"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, SlidersHorizontal } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AiConsentSetting } from "@/components/settings/ai-consent-setting";
import { DuplicateThresholdSetting } from "@/components/settings/duplicate-threshold-setting";
import { GeogebraPreferenceSetting } from "@/components/settings/geogebra-preference-setting";
import { ImportPreferenceSetting } from "@/components/settings/import-preference-setting";
import { MasteryThresholdSetting } from "@/components/settings/mastery-threshold-setting";
import { MobileNavPreferenceSetting } from "@/components/settings/mobile-nav-preference-setting";
import { PaperGroupSettings } from "@/components/settings/paper-group-settings";
import { QuestionGradeSetting } from "@/components/settings/question-grade-setting";
import { SvgAnimationPreferenceSetting } from "@/components/settings/svg-animation-preference-setting";
import { useLanguage } from "@/contexts/LanguageContext";

/** 第一层日常偏好：默认只露语言；低频个人学习偏好与卷别分组默认折叠，避免干扰日常使用 */
export function GeneralSettings() {
    const { t, language, setLanguage } = useLanguage();
    const [showMore, setShowMore] = useState(false);
    const copy = t.settings.layered.morePrefs;

    return (
        <div className="space-y-4 rounded-lg border bg-muted/30 p-4">
            <div className="space-y-2">
                <Label>{t.settings?.language || "Language"}</Label>
                <Select value={language} onValueChange={(val: 'zh' | 'en') => setLanguage(val)}>
                    <SelectTrigger>
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="zh">中文 (Chinese)</SelectItem>
                        <SelectItem value="en">English</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            <div className="border-t pt-3">
                <button
                    type="button"
                    onClick={() => setShowMore((prev) => !prev)}
                    aria-expanded={showMore}
                    className="flex w-full items-center justify-between gap-2 rounded-md py-1 text-left transition-colors hover:text-primary"
                >
                    <span className="flex items-center gap-2 text-sm font-medium">
                        <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
                        {copy.title}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <span>{showMore ? copy.collapse : copy.expand}</span>
                        {showMore ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </span>
                </button>
                <p className="mt-1 text-xs text-muted-foreground">{copy.desc}</p>

                {showMore && (
                    <div className="mt-4 space-y-4">
                        <PaperGroupSettings />
                        <QuestionGradeSetting />
                        <ImportPreferenceSetting />
                        <MasteryThresholdSetting />
                        <DuplicateThresholdSetting />
                        <SvgAnimationPreferenceSetting />
                        <GeogebraPreferenceSetting />
                        <MobileNavPreferenceSetting />
                        <AiConsentSetting />
                    </div>
                )}
            </div>
        </div>
    );
}
