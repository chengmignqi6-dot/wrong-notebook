"use client";

import { useMemo, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useWorkbench } from "@/contexts/WorkbenchContext";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTagStats } from "@/lib/hooks/use-tag-stats";
import { DEFAULT_TAG_SET, getTagSetName, useTagSets } from "@/lib/hooks/use-tag-sets";
import { TagUsageStats } from "./tag-usage-stats";
import { StandardTags } from "./standard-tags";
import { CustomTags } from "./custom-tags";

/** 知识点页签：自动默认选中孩子当前在用的教材标签体系，支持切换查看使用频率、标准标签库与自定义标签 */
export function TagManagement() {
    const { t } = useLanguage();
    const { notebooks } = useWorkbench();
    const tagSets = useTagSets();
    const [manualTagSet, setManualTagSet] = useState<string | null>(null);

    // 优先锁定孩子当前错题本中最常用的教材体系（如青岛版 qingdao），无需每次手动切换下拉框
    const preferredTagSet = useMemo(() => {
        const counts = new Map<string, number>();
        for (const nb of notebooks) {
            if (!nb.tagSet) continue;
            const weight = (nb._count?.errorItems || 0) + 1;
            counts.set(nb.tagSet, (counts.get(nb.tagSet) ?? 0) + weight);
        }
        const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
        if (top && tagSets.includes(top)) return top;
        return DEFAULT_TAG_SET;
    }, [notebooks, tagSets]);

    const tagSet = manualTagSet ?? preferredTagSet;
    const { stats, loading } = useTagStats(tagSet);

    return (
        <div className="space-y-4">
            {tagSets.length > 1 && (
                <div className="flex flex-wrap items-center gap-3">
                    <Label htmlFor="tag-management-tagset">{t.notebooks?.dialog?.tagSetLabel || "Tag System"}</Label>
                    <Select value={tagSet} onValueChange={setManualTagSet}>
                        <SelectTrigger id="tag-management-tagset" className="w-full sm:w-[220px]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            {tagSets.map((ts) => (
                                <SelectItem key={ts} value={ts}>{getTagSetName(t.notebooks?.dialog, ts)}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            )}
            <TagUsageStats stats={stats} loading={loading} />
            <Tabs defaultValue="standard" className="w-full">
                <TabsList className="mb-4">
                    <TabsTrigger value="standard">{t.tags?.tabs?.standard || "Standard Tags"}</TabsTrigger>
                    <TabsTrigger value="custom">{t.tags?.tabs?.custom || "Custom Tags"}</TabsTrigger>
                </TabsList>
                {/* 切换体系时重新挂载，清空按学科缓存的标签数据 */}
                <TabsContent value="standard" className="space-y-4"><StandardTags key={tagSet} tagSet={tagSet} stats={stats} /></TabsContent>
                <TabsContent value="custom"><CustomTags key={tagSet} tagSet={tagSet} /></TabsContent>
            </Tabs>
        </div>
    );
}
