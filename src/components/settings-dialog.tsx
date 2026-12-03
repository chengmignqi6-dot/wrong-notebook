"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ChevronRight, Database, GraduationCap, Info, Loader2, Settings, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AboutSettings } from "@/components/settings/about-settings";
import { AccountSettings } from "@/components/settings/account-settings";
import { AdvancedSettingsPanel } from "@/components/settings/advanced-settings-panel";
import { DataBackupSettings } from "@/components/settings/data-backup-settings";
import { GeneralSettings } from "@/components/settings/general-settings";
import { TextbookScopeSummary } from "@/components/settings/textbook-scope-summary";
import { useLanguage } from "@/contexts/LanguageContext";
import { useQuestionNumbering } from "@/contexts/QuestionNumberingContext";
import { useTimeZone } from "@/contexts/TimeZoneContext";
import { apiClient } from "@/lib/api-client";
import { validateAiConfig } from "@/lib/ai-config-validation";
import { DEFAULT_TIME_ZONE } from "@/lib/date-time";
import { DEFAULT_QUESTION_NUMBERING, isQuestionNumbering } from "@/lib/seq-no/seq-no-format";
import { toast } from "@/lib/feedback";
import { frontendLogger } from "@/lib/frontend-logger";
import { trackEvent } from "@/lib/telemetry/client";
import type { SettingsSection } from "@/lib/telemetry/schema";
import type { AppConfig } from "@/types/api";

interface SettingsTabProps {
    value: string;
    icon: ReactNode;
    label: string;
}

function SettingsTab({ value, icon, label }: SettingsTabProps) {
    return (
        <TabsTrigger value={value} className="shrink-0 gap-1.5 px-3 text-xs sm:text-sm">
            {icon}
            <span className="whitespace-nowrap">{label}</span>
        </TabsTrigger>
    );
}

/**
 * 分层设置对话框：
 * - 第一层（家长日常）：孩子年级学期与账号、教材版本摘要、数据备份导出、关于（仅 3 个清晰页签）
 * - 第二层（高级 / 管理员，默认收起）：AI 提供商、提示词、部署级系统参数、用户管理、带前置解锁确认的危险操作
 */
export function SettingsDialog() {
    const { setTimeZone } = useTimeZone();
    const { setNumbering } = useQuestionNumbering();
    const { data: session } = useSession();
    const isAdmin = session?.user?.role === 'admin';
    const userId = session?.user?.id ?? '';
    const userEmail = session?.user?.email ?? '';
    const { t } = useLanguage();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [showAdvanced, setShowAdvanced] = useState(false);
    const dialogContentRef = useRef<HTMLDivElement>(null);
    const [saving, setSaving] = useState(false);
    const [loading, setLoading] = useState(false);
    const [config, setConfig] = useState<AppConfig>({ aiProvider: 'minimax' });

    const fetchSettings = useCallback(async () => {
        setLoading(true);
        try {
            setConfig(await apiClient.get<AppConfig>("/api/settings"));
        } catch (error) {
            frontendLogger.error('[SettingsDialog]', 'Failed to fetch settings', { error });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (open) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- 打开设置弹窗时拉取最新配置
            fetchSettings();
        }
    }, [open, fetchSettings]);

    const handleOpenChange = (nextOpen: boolean) => {
        setOpen(nextOpen);
        // 每次关闭后回到第一层日常设置，避免下次家长一打开直接面对技术参数或危险操作
        if (!nextOpen) setShowAdvanced(false);
    };

    const handleSaveSettings = async (section: SettingsSection) => {
        const validationError = validateAiConfig(config, t);
        if (validationError) {
            toast.error(validationError);
            return;
        }

        setSaving(true);
        try {
            const updated = await apiClient.post<AppConfig>("/api/settings", config);
            setConfig(updated);
            setTimeZone(updated.timeZone || DEFAULT_TIME_ZONE);
            setNumbering(isQuestionNumbering(updated.questionNumbering) ? updated.questionNumbering : DEFAULT_QUESTION_NUMBERING);
            toast.success(t.settings?.messages?.saved || "Settings saved");
            trackEvent("settings_changed", { section });
            // 保存成功后滚动到顶部，方便关闭对话框
            dialogContentRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (error) {
            frontendLogger.error('[SettingsDialog]', 'Failed to save settings', { error });
            toast.error(t.settings?.messages?.saveFailed || "Failed to save");
        } finally {
            setSaving(false);
        }
    };

    const saveButton = (label: string, section: SettingsSection) => (
        <Button onClick={() => handleSaveSettings(section)} disabled={saving} className="w-full">
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {label}
        </Button>
    );

    const layered = t.settings.layered;

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full text-foreground">
                    <Settings className="h-5 w-5" />
                    <span className="sr-only">{t.settings?.title || "Settings"}</span>
                </Button>
            </DialogTrigger>
            <DialogContent ref={dialogContentRef} className="w-[calc(100vw-2rem)] sm:max-w-[900px] max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{t.settings?.title || "Settings"}</DialogTitle>
                    <DialogDescription>
                        {showAdvanced
                            ? (isAdmin ? layered.advanced.adminDesc : layered.advanced.userDesc)
                            : layered.dailyDesc}
                    </DialogDescription>
                </DialogHeader>

                {showAdvanced ? (
                    <AdvancedSettingsPanel
                        isAdmin={isAdmin}
                        config={config}
                        setConfig={setConfig}
                        loading={loading}
                        saving={saving}
                        onSave={handleSaveSettings}
                        renderSaveButton={saveButton}
                        onBack={() => {
                            setShowAdvanced(false);
                            dialogContentRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        onNavigate={(path) => {
                            handleOpenChange(false);
                            router.push(path);
                        }}
                    />
                ) : (
                    <div className="space-y-4">
                        <Tabs defaultValue="daily" className="w-full">
                            <TabsList className="sticky top-0 z-10 flex h-auto w-full max-w-full justify-start gap-1 overflow-x-auto bg-card py-1 sm:justify-center">
                                <SettingsTab value="daily" icon={<GraduationCap className="h-4 w-4" />} label={layered.tabs.daily} />
                                <SettingsTab value="backup" icon={<Database className="h-4 w-4" />} label={layered.tabs.backup} />
                                <SettingsTab value="about" icon={<Info className="h-4 w-4" />} label={t.settings?.tabs?.about || "About"} />
                            </TabsList>

                            <TabsContent value="daily" className="space-y-4 py-4">
                                <AccountSettings />
                                <TextbookScopeSummary onNavigate={() => handleOpenChange(false)} />
                                <GeneralSettings />
                            </TabsContent>

                            <TabsContent value="backup" className="space-y-4 py-4">
                                <DataBackupSettings isAdmin={isAdmin} userId={userId} userEmail={userEmail} />
                            </TabsContent>

                            <TabsContent value="about" className="space-y-4 py-4">
                                <AboutSettings />
                            </TabsContent>
                        </Tabs>

                        {/* 仅在主动寻找时进入的高级/管理员入口，与家长日常设置物理隔离 */}
                        <div className="border-t pt-4">
                            <button
                                type="button"
                                onClick={() => {
                                    setShowAdvanced(true);
                                    dialogContentRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className="flex w-full items-center justify-between gap-3 rounded-lg border border-dashed border-border/90 bg-muted/20 px-4 py-3 text-left transition-colors hover:border-foreground/25 hover:bg-muted/45"
                            >
                                <div className="flex items-center gap-3">
                                    <ShieldAlert className="h-4 w-4 shrink-0 text-muted-foreground" />
                                    <div className="space-y-0.5">
                                        <p className="text-sm font-medium text-foreground">
                                            {isAdmin ? layered.advancedEntry.adminTitle : layered.advancedEntry.userTitle}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {isAdmin ? layered.advancedEntry.adminDesc : layered.advancedEntry.userDesc}
                                        </p>
                                    </div>
                                </div>
                                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                            </button>
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
