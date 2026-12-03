import type { LucideIcon } from "lucide-react";
import { BarChart3, BookOpen, CalendarCheck, FileText, Home, LibraryBig, PlusCircle, Sparkles } from "lucide-react";
import type { translations } from "@/lib/translations";
import { DEFAULT_MOBILE_NAV_FOURTH, isMobileNavFourth, type MobileNavFourth } from "@/lib/mobile-nav";

/** 导航项 key：对应 translations 中 t.nav 的翻译 key */
export type NavKey = keyof typeof translations.en.nav;

export interface NavItem {
    key: NavKey;
    href: string;
    icon: LucideIcon;
    match: (pathname: string) => boolean;
}

/** 登录、注册与打印页不显示导航 */
export const BARE_PATHS: RegExp[] = [/^\/login/, /^\/register/, /^\/setup/, /^\/print-preview/, /^\/exams\/[^/]+\/print/];

/** 4 模块极简学习机主导航（今日工作台含录题 / 错题本 / 练卷 / 学情） */
export const WORKBENCH_NAV_ITEMS: NavItem[] = [
    { key: "workbench", href: "/", icon: Home, match: (p) => p === "/" || p.startsWith("/review") || p.startsWith("/add") || p.startsWith("/import-tasks") || p.startsWith("/import-batches") },
    { key: "notebooks", href: "/notebooks", icon: BookOpen, match: (p) => p.startsWith("/notebooks") || p.startsWith("/error-items") },
    { key: "exams", href: "/exams", icon: FileText, match: (p) => p.startsWith("/exams") || p.startsWith("/practice") || p.startsWith("/banks") },
    { key: "stats", href: "/stats", icon: BarChart3, match: (p) => p.startsWith("/stats") || p.startsWith("/tags") },
];

/** 保留旧版完整导航项列表以兼容历史路由高亮与偏好设置 */
export const NAV_ITEMS: NavItem[] = [
    { key: "home", href: "/", icon: PlusCircle, match: (p) => p === "/" },
    {
        key: "notebooks",
        href: "/notebooks",
        icon: BookOpen,
        match: (p) => p.startsWith("/notebooks") || p.startsWith("/error-items"),
    },
    { key: "practice", href: "/practice", icon: Sparkles, match: (p) => p.startsWith("/practice") },
    { key: "review", href: "/review", icon: CalendarCheck, match: (p) => p.startsWith("/review") },
    { key: "stats", href: "/stats", icon: BarChart3, match: (p) => p.startsWith("/stats") || p.startsWith("/tags") },
    { key: "exams", href: "/exams", icon: FileText, match: (p) => p.startsWith("/exams") },
    { key: "banks", href: "/banks", icon: LibraryBig, match: (p) => p.startsWith("/banks") },
];

/** 按个人偏好生成手机底部标签栏；第 4 个入口默认为试卷。 */
export function getMobileNavItems(fourth: MobileNavFourth = DEFAULT_MOBILE_NAV_FOURTH): NavItem[] {
    const fourthItem = fourth === "review" ? NAV_ITEMS[3] : NAV_ITEMS[5];
    return [NAV_ITEMS[0], NAV_ITEMS[1], NAV_ITEMS[2], fourthItem, NAV_ITEMS[4]];
}

/** 默认手机底部标签栏。 */
export const MOBILE_NAV_ITEMS: NavItem[] = getMobileNavItems();

export { DEFAULT_MOBILE_NAV_FOURTH, isMobileNavFourth };
export type { MobileNavFourth };

/** 品牌配置：fork 项目可替换图标路径 */
export const APP_BRAND = { iconSrc: "/icons/icon.png" } as const;

/** 当前路径是否不显示导航 */
export function isBarePath(pathname: string): boolean {
    return BARE_PATHS.some((pattern) => pattern.test(pathname));
}

/** 返回第一个 match 的导航项 key；无匹配返回 null */
export function findActiveNavKey(pathname: string): NavKey | null {
    const item = NAV_ITEMS.find((nav) => nav.match(pathname));
    return item ? item.key : null;
}
