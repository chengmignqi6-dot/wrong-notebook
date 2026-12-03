"use client";

import { useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import {
    AlertTriangle,
    ArrowLeft,
    BarChart3,
    Bot,
    Lock,
    MessageSquareText,
    Shield,
    SlidersHorizontal,
    Unlock,
    Wand2,
} from "lucide-react";
import { UserManagement } from "@/components/admin/user-management";
import { AiProviderSettings } from "@/components/settings/ai-provider-settings";
import { CnmTagImportSettings } from "@/components/settings/cnm-tag-import-settings";
import { DangerZoneSettings } from "@/components/settings/danger-zone-settings";
import { DebugLogSettings } from "@/components/settings/debug-log-settings";
import { DeleteAccountSettings } from "@/components/settings/delete-account-settings";
import { PromptSettings } from "@/components/settings/prompt-settings";
import { SystemGeneralSettings } from "@/components/settings/system-general-settings";
import { TelemetrySettings } from "@/components/settings/telemetry/telemetry-settings";
import { TtsSettings } from "@/components/settings/tts-settings";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLanguage } from "@/contexts/LanguageContext";
import type { SettingsSection } from "@/lib/telemetry/schema";
import type { AppConfig } from "@/types/api";

interface AdvancedSettingsPanelProps {
    isAdmin: boolean;
    config: AppConfig;
    setConfig: Dispatch<SetStateAction<AppConfig>>;
    loading: boolean;
    saving: boolean;
    onSave: (section: SettingsSection) => Promise<void>;
    renderSaveButton: (label: string, section: SettingsSection) => ReactNode;
    onBack: () => void;
    onNavigate: (path: string) => void;
}

/** 危险操作前置门禁：需主动勾选确认风险后才解锁展示破坏性按钮（叠加单项二次确认） */
function DangerZoneGate({ isAdmin }: { isAdmin: boolean }) {
    const { t } = useLanguage();
    const copy = t.settings.layered.dangerGate;
    const [acknowledged, setAcknowledged] = useState(false);
    const [unlocked, setUnlocked] = useState(false);

    if (!unlocked) {
        return (
            <div className="space-y-4 rounded-lg border border-destructive/35 bg-destructive/5 p-5">
                <div className="flex items-start gap-3">
                    <Lock className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
                    <div className="space-y-1">
                        <h4 className="text-sm font-semibold text-destructive">{copy.title}</h4>
                        <p className="text-xs leading-relaxed text-muted-foreground">{copy.desc}</p>
                    </div>
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-md border bg-background/80 p-3 text-xs">
                    <Checkbox
                        checked={acknowledged}
                        onCheckedChange={(checked) => setAcknowledged(checked === true)}
                        className="mt-0.5"
                    />
                    <span className="leading-relaxed text-foreground">{copy.acknowledge}</span>
                </label>

                <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={!acknowledged}
                    onClick={() => setUnlocked(true)}
                    className="gap-1.5"
                >
                    <Unlock className="h-4 w-4" />
                    {copy.unlock}
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                <span className="flex items-center gap-1.5 font-medium">
                    <Unlock className="h-3.5 w-3.5" />
                    {copy.unlockedHint}
                </span>
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                        setUnlocked(false);
                        setAcknowledged(false);
                    }}
                >
                    <Lock className="mr-1 h-3 w-3" />
                    {copy.relock}
                </Button>
            </div>
            <DangerZoneSettings isAdmin={isAdmin} />
            <DeleteAccountSettings isAdmin={isAdmin} />
        </div>
    );
}

/** 第二层：高级与管理员设置（默认收起，需主动点击入口才会进入） */
export function AdvancedSettingsPanel({
    isAdmin,
    config,
    setConfig,
    loading,
    saving,
    onSave,
    renderSaveButton,
    onBack,
    onNavigate,
}: AdvancedSettingsPanelProps) {
    const { t } = useLanguage();
    const copy = t.settings.layered.advanced;
    const defaultTab = isAdmin ? "ai" : "danger";

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2.5">
                <div className="space-y-0.5">
                    <p className="text-sm font-semibold">{isAdmin ? copy.adminTitle : copy.userTitle}</p>
                    <p className="text-xs text-muted-foreground">{isAdmin ? copy.adminDesc : copy.userDesc}</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={onBack} className="gap-1.5">
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {copy.backToDaily}
                </Button>
            </div>

            {isAdmin ? (
                <Tabs defaultValue={defaultTab} className="w-full">
                    <TabsList className="sticky top-0 z-10 flex h-auto w-full max-w-full justify-start gap-1 overflow-x-auto bg-card py-1 sm:justify-center">
                        <TabsTrigger value="ai" className="shrink-0 gap-1.5 px-2.5 text-xs sm:text-sm">
                            <Bot className="h-4 w-4" />
                            <span>{t.settings?.tabs?.ai || "AI Provider"}</span>
                        </TabsTrigger>
                        <TabsTrigger value="prompts" className="shrink-0 gap-1.5 px-2.5 text-xs sm:text-sm">
                            <MessageSquareText className="h-4 w-4" />
                            <span>{t.settings?.tabs?.prompts || "Prompts"}</span>
                        </TabsTrigger>
                        <TabsTrigger value="system" className="shrink-0 gap-1.5 px-2.5 text-xs sm:text-sm">
                            <SlidersHorizontal className="h-4 w-4" />
                            <span>{copy.systemTab}</span>
                        </TabsTrigger>
                        <TabsTrigger value="admin" className="shrink-0 gap-1.5 px-2.5 text-xs sm:text-sm">
                            <Shield className="h-4 w-4" />
                            <span>{t.settings?.tabs?.admin || "User Management"}</span>
                        </TabsTrigger>
                        <TabsTrigger value="danger" className="shrink-0 gap-1.5 px-2.5 text-xs sm:text-sm">
                            <AlertTriangle className="h-4 w-4" />
                            <span>{t.settings?.tabs?.danger || "Danger"}</span>
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="ai" className="space-y-4 py-4">
                        <AiProviderSettings
                            config={config}
                            setConfig={setConfig}
                            loading={loading}
                            saving={saving}
                            onSave={() => onSave("ai")}
                        />
                        {!loading && (
                            <TtsSettings
                                config={config}
                                setConfig={setConfig}
                                saving={saving}
                                onSave={() => onSave("tts")}
                            />
                        )}
                    </TabsContent>

                    <TabsContent value="prompts" className="space-y-4 py-4">
                        <PromptSettings
                            config={config}
                            onUpdate={(type, value) =>
                                setConfig((prev) => ({ ...prev, prompts: { ...prev.prompts, [type]: value } }))
                            }
                        />
                        {renderSaveButton(t.settings?.prompts?.save || "Save Prompt Settings", "prompts")}
                    </TabsContent>

                    <TabsContent value="system" className="space-y-4 py-4">
                        <SystemGeneralSettings config={config} setConfig={setConfig} disabled={loading || saving} />
                        {renderSaveButton(t.settings?.save || "Save Settings", "general")}
                    </TabsContent>

                    <TabsContent value="admin" className="space-y-4 py-4">
                        <Button
                            variant="outline"
                            className="w-full justify-start gap-2"
                            onClick={() => onNavigate("/admin")}
                        >
                            <BarChart3 className="h-4 w-4" />
                            {t.admin?.dashboard?.title || "Admin Dashboard"}
                        </Button>
                        <Button
                            variant="outline"
                            className="w-full justify-start gap-2"
                            onClick={() => onNavigate("/setup")}
                        >
                            <Wand2 className="h-4 w-4" />
                            {t.setup.rerun}
                        </Button>
                        <TelemetrySettings />
                        <DebugLogSettings />
                        <CnmTagImportSettings />
                        <div className="border-t pt-4">
                            <UserManagement />
                        </div>
                    </TabsContent>

                    <TabsContent value="danger" className="space-y-4 py-4">
                        <DangerZoneGate isAdmin={isAdmin} />
                    </TabsContent>
                </Tabs>
            ) : (
                <div className="py-2">
                    <DangerZoneGate isAdmin={false} />
                </div>
            )}
        </div>
    );
}
