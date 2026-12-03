"use client";

import { useEffect, useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { useLanguage } from "@/contexts/LanguageContext";
import { apiClient } from "@/lib/api-client";
import { toast } from "@/lib/feedback";
import { frontendLogger } from "@/lib/frontend-logger";

interface RenameNotebookDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    currentName: string;
    currentTagSet?: string | null;
    onRename: (name: string, tagSet?: string) => Promise<void>;
}

export function RenameNotebookDialog({ open, onOpenChange, currentName, currentTagSet, onRename }: RenameNotebookDialogProps) {
    const [name, setName] = useState(currentName);
    const [tagSet, setTagSet] = useState(currentTagSet || "default");
    const [availableTagSets, setAvailableTagSets] = useState<string[]>(["default"]);
    const [loading, setLoading] = useState(false);
    const { t } = useLanguage();

    // 外部名称或教材体系变化时同步输入框：在渲染时比较，避免 effect 中多渲染一次
    const [prevCurrentName, setPrevCurrentName] = useState(currentName);
    if (currentName !== prevCurrentName) {
        setPrevCurrentName(currentName);
        setName(currentName);
    }
    const normalizedTagSet = currentTagSet || "default";
    const [prevTagSet, setPrevTagSet] = useState(normalizedTagSet);
    if (normalizedTagSet !== prevTagSet) {
        setPrevTagSet(normalizedTagSet);
        setTagSet(normalizedTagSet);
    }

    useEffect(() => {
        if (!open) return;
        apiClient.get<{ tagSets: string[] }>("/api/tags?tagSetsOnly=true")
            .then((data) => {
                if (data.tagSets?.length) setAvailableTagSets(data.tagSets);
            })
            .catch(() => {});
    }, [open]);

    const handleRename = async () => {
        if (!name.trim()) {
            toast.warning(t.notebooks?.renameDialog?.enterName || "Please enter notebook name");
            return;
        }

        setLoading(true);
        try {
            await onRename(name.trim(), tagSet);
            onOpenChange(false);
        } catch (error) {
            frontendLogger.error('[RenameNotebook]', 'Failed to rename notebook', { error });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t.notebooks?.renameDialog?.title || "Rename Notebook"}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                    <div className="space-y-2">
                        <Label htmlFor="rename-name">{t.notebooks?.renameDialog?.nameLabel || "New Name"}</Label>
                        <Input
                            id="rename-name"
                            placeholder={t.notebooks?.renameDialog?.placeholder || "Enter new notebook name"}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && handleRename()}
                        />
                    </div>
                    {availableTagSets.length > 1 && (
                        <div className="space-y-2">
                            <Label htmlFor="rename-tagset">{t.notebooks.dialog.tagSetLabel}</Label>
                            <Select value={tagSet} onValueChange={setTagSet}>
                                <SelectTrigger id="rename-tagset">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {availableTagSets.map((ts) => (
                                        <SelectItem key={ts} value={ts}>
                                            {ts === "default"
                                                ? (t.notebooks.dialog.tagSetDefault || "Built-in")
                                                : (t.notebooks.dialog.tagSetNames?.[ts] || ts)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                        {t.common.cancel}
                    </Button>
                    <Button onClick={handleRename} disabled={loading || !name.trim()}>
                        {loading ? (t.notebooks?.renameDialog?.renaming || "Renaming...") : (t.notebooks?.renameDialog?.rename || "Rename")}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
