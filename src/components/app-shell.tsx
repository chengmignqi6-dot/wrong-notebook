"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { LogOut, GraduationCap, Shield } from "lucide-react";
import { AdminViewAsBanner } from "@/components/admin/admin-view-as-banner";
import { EulaUpgradeDialog } from "@/components/eula/eula-upgrade-dialog";
import { ImportTasksIndicator } from "@/components/import-tasks/import-tasks-indicator";
import { SettingsDialog } from "@/components/settings-dialog";
import { TelemetryNoticeBanner } from "@/components/telemetry-notice-banner";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { useWorkbench } from "@/contexts/WorkbenchContext";
import { APP_BRAND, WORKBENCH_NAV_ITEMS, isBarePath } from "@/lib/app-navigation";
import { useEulaGate } from "@/lib/hooks/use-eula-gate";
import { usePageTelemetry } from "@/lib/hooks/use-page-telemetry";
import { useSetupRedirect } from "@/lib/hooks/use-setup-redirect";
import { cn } from "@/lib/utils";

/** 学习机级全局导航外壳：桌面/平板左侧竖排 4 模块图标导航 + Apple 极简毛玻璃顶栏，手机底部 4 格大触控标签栏 */
export function AppShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname() || "/";
    const { t } = useLanguage();
    const { currentGradeSemester } = useWorkbench();
    const { data: session, status } = useSession();
    const isAdmin = session?.user?.role === "admin";
    const isBare = isBarePath(pathname);
    useSetupRedirect(isAdmin && !isBare);
    usePageTelemetry(pathname, status === "authenticated");
    // 协议升级后管理员必须重新同意；/setup 等无导航页面同样拦截，普通用户不受影响
    const eulaGate = useEulaGate(isAdmin && status === "authenticated");
    const gate = eulaGate.pending && eulaGate.status
        ? <EulaUpgradeDialog status={eulaGate.status} onAccept={eulaGate.accept} />
        : null;

    if (isBare || status === "unauthenticated") {
        return <>{children}{gate}</>;
    }

    const userName = session?.user?.name || session?.user?.email || "";

    return (
        <div className="min-h-screen bg-background text-foreground md:flex">
            {/* 桌面/iPad 平板：Apple HIG 风格极简毛玻璃侧边栏（兼容 iPad 全面屏安全区与大触控热区） */}
            <aside className="pl-safe pt-safe pb-safe hidden md:sticky md:top-0 md:flex md:h-dvh md:w-[88px] md:shrink-0 md:flex-col md:items-center md:border-r md:border-border/70 md:bg-sidebar/90 md:px-2.5 md:py-5 md:backdrop-blur-xl print:hidden">
                <Link href="/" prefetch={true} className="mb-6 flex flex-col items-center gap-1.5 text-center" title={t.pageTitle.base}>
                    <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-[14px] bg-primary shadow-[0_2px_10px_rgba(238,90,42,0.22)] ring-1 ring-black/5">
                        <Image src={APP_BRAND.iconSrc} alt="" width={36} height={36} className="rounded-[10px]" priority unoptimized />
                    </div>
                    <span className="text-[11px] font-semibold tracking-tight text-foreground/90">{t.nav.workbenchBrand}</span>
                </Link>

                <nav className="flex w-full flex-1 flex-col gap-2">
                    {WORKBENCH_NAV_ITEMS.map((item) => {
                        const active = item.match(pathname);
                        const Icon = item.icon;
                        return (
                            <Link
                                key={item.key}
                                href={item.href}
                                prefetch={true}
                                className={cn(
                                    "flex min-h-[58px] w-full flex-col items-center justify-center gap-1 rounded-[16px] px-1.5 py-2 text-[11px] font-medium transition-all duration-200 active:scale-[0.97]",
                                    active
                                        ? "bg-sidebar-primary text-sidebar-primary-foreground font-semibold shadow-[0_4px_12px_rgba(38,36,31,0.12)]"
                                        : "text-muted-foreground hover:bg-secondary/80 hover:text-foreground"
                                )}
                                aria-current={active ? "page" : undefined}
                            >
                                <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.2 : 1.85} />
                                <span className="leading-tight tracking-[-0.01em]">{t.nav[item.key]}</span>
                            </Link>
                        );
                    })}
                </nav>

                <div className="mt-auto flex w-full flex-col items-center gap-1.5 border-t border-border/70 pt-3">
                    {isAdmin && (
                        <Button asChild variant="ghost" size="icon" className="h-10 w-10 rounded-full text-foreground" title={t.nav.admin}>
                            <Link href="/admin" prefetch={true}>
                                <Shield className="h-[18px] w-[18px]" />
                                <span className="sr-only">{t.nav.admin}</span>
                            </Link>
                        </Button>
                    )}
                    <ThemeToggle />
                    <SettingsDialog />
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10 rounded-full text-muted-foreground hover:text-destructive"
                        onClick={() => signOut({ callbackUrl: "/login" })}
                        title={t.app.logout}
                    >
                        <LogOut className="h-[18px] w-[18px]" />
                        <span className="sr-only">{t.app.logout}</span>
                    </Button>
                </div>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
                {/* 顶部 Apple 毛玻璃轻量工具条 */}
                <header className="pt-safe sticky top-0 z-40 border-b border-border/70 bg-card/80 backdrop-blur-xl supports-[backdrop-filter]:bg-card/70 print:hidden">
                    <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 md:px-6 lg:px-8">
                        <Link href="/" prefetch={true} className="flex shrink-0 items-center gap-2 md:hidden">
                            <Image src={APP_BRAND.iconSrc} alt="" width={30} height={30} className="rounded-[10px]" priority unoptimized />
                            <span className="text-[15px] font-semibold tracking-tight">{t.nav.workbenchBrand}</span>
                        </Link>
                        <span className="hidden text-[13px] font-medium tracking-[-0.01em] text-muted-foreground md:inline">
                            {t.workbench.tagline}
                        </span>

                        <div className="ml-auto flex items-center gap-2">
                            {currentGradeSemester && (
                                <Link
                                    href="/"
                                    prefetch={true}
                                    title={t.workbench.childGradeLockedTip}
                                    className="hidden items-center gap-1.5 rounded-full border border-primary/20 bg-accent/70 px-3 py-1 text-[12px] font-medium text-accent-foreground transition-colors hover:bg-accent sm:inline-flex"
                                >
                                    <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                                    <span>{currentGradeSemester}</span>
                                </Link>
                            )}
                            {userName && (
                                <span className="hidden max-w-44 items-center gap-2 truncate rounded-full border border-border/70 bg-background/70 px-2.5 py-1 text-[12px] text-muted-foreground sm:flex">
                                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/12 text-[11px] font-semibold text-primary">
                                        {userName.slice(0, 1).toUpperCase()}
                                    </span>
                                    <span className="truncate font-medium text-foreground">{userName}</span>
                                </span>
                            )}
                            <ImportTasksIndicator />
                            <div className="flex items-center gap-1 md:hidden">
                                {isAdmin && (
                                    <Button asChild variant="ghost" size="icon" className="rounded-full text-foreground" title={t.nav.admin}>
                                        <Link href="/admin" prefetch={true}>
                                            <Shield className="h-5 w-5" />
                                            <span className="sr-only">{t.nav.admin}</span>
                                        </Link>
                                    </Button>
                                )}
                                <ThemeToggle />
                                <SettingsDialog />
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="rounded-full text-foreground hover:text-destructive"
                                    onClick={() => signOut({ callbackUrl: "/login" })}
                                    title={t.app.logout}
                                >
                                    <LogOut className="h-5 w-5" />
                                    <span className="sr-only">{t.app.logout}</span>
                                </Button>
                            </div>
                        </div>
                    </div>
                </header>

                <TelemetryNoticeBanner enabled={isAdmin && status === "authenticated" && !eulaGate.pending} />
                <AdminViewAsBanner />

                <div className="flex-1 pb-mobile-nav md:pb-0">{children}</div>
                {gate}
            </div>

            {/* 移动端底部 4 格毛玻璃大触控导航栏 */}
            <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-card/88 backdrop-blur-xl md:hidden print:hidden">
                <div className="grid h-16 grid-cols-4">
                    {WORKBENCH_NAV_ITEMS.map((item) => {
                        const active = item.match(pathname);
                        const Icon = item.icon;
                        return (
                            <Link
                                key={item.key}
                                href={item.href}
                                prefetch={true}
                                className={cn(
                                    "flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                                    active ? "text-primary font-semibold" : "text-muted-foreground"
                                )}
                                aria-current={active ? "page" : undefined}
                            >
                                <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-accent")}>
                                    <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.2 : 1.85} />
                                </span>
                                {t.nav[item.key]}
                            </Link>
                        );
                    })}
                </div>
            </nav>
        </div>
    );
}
