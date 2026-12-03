"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PageLoading } from "@/components/ui/page-loading";
import { ShortIdLocator } from "@/components/short-id-locator";
import { BookOpen, Plus } from "lucide-react";
import { NotebookCard } from "@/components/notebook-card";
import { CreateNotebookDialog, type CreateNotebookInput } from "@/components/create-notebook-dialog";

import { apiClient } from "@/lib/api-client";

import { useLanguage } from "@/contexts/LanguageContext";
import { useWorkbench } from "@/contexts/WorkbenchContext";
import { usePageTitle } from "@/lib/page-title";
import { toast } from "@/lib/feedback";
import { frontendLogger } from "@/lib/frontend-logger";
import { getApiErrorMessage } from "@/lib/error-message";

export default function NotebooksPage() {
    const router = useRouter();
    const { t } = useLanguage();
    const { notebooks, notebooksLoaded, refreshNotebooks, invalidateWorkbench } = useWorkbench();
    usePageTitle(t.notebooks.title);
    const [dialogOpen, setDialogOpen] = useState(false);

    const fetchNotebooks = useCallback(async () => {
        try {
            await refreshNotebooks();
        } catch (error) {
            frontendLogger.error('[Notebooks]', 'Failed to fetch notebooks', { error });
        }
    }, [refreshNotebooks]);

    useEffect(() => {
        void fetchNotebooks();
    }, [fetchNotebooks]);

    const loading = !notebooksLoaded && notebooks.length === 0;

    const handleCreate = async (input: CreateNotebookInput) => {
        try {
            await apiClient.post("/api/notebooks", input);
            invalidateWorkbench();
            await fetchNotebooks();
        } catch (error) {
            frontendLogger.error('[Notebooks]', 'Failed to create notebook', { error });
            const message = getApiErrorMessage(error) || t.notebooks?.createError || "Failed to create";
            toast.error(message);
        }
    };

    const handleNotebookClick = (id: string) => {
        router.push(`/notebooks/${id}`);
    };

    if (loading) {
        return <PageLoading label={t.common.loading} />;
    }

    return (
        <main className="mx-auto min-h-screen max-w-7xl px-4 py-5 md:px-6 md:py-7 lg:px-8">
            <div className="space-y-6">
                <PageHeader
                    title={t.notebooks?.title || "My Notebooks"}
                    description={t.notebooks?.subtitle || "Manage your mistakes by subject"}
                    actions={
                        notebooks.length > 0 ? (
                            <Button size="sm" onClick={() => setDialogOpen(true)} aria-label={t.notebooks?.create || "New Notebook"}>
                                <Plus className="h-4 w-4" />
                                <span className="hidden sm:inline">{t.notebooks?.create || "New Notebook"}</span>
                            </Button>
                        ) : undefined
                    }
                />

                {notebooks.length === 0 ? (
                    <EmptyState
                        icon={BookOpen}
                        title={t.notebooks?.empty || "No notebooks yet."}
                        action={
                            <Button onClick={() => setDialogOpen(true)}>
                                <Plus className="h-4 w-4" />
                                {t.notebooks?.createFirst || "Create Notebook"}
                            </Button>
                        }
                    />
                ) : (
                    <>
                        <div className="flex flex-col gap-3 rounded-[16px] border border-border/80 bg-card/85 px-4 py-3 shadow-apple sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-sm text-muted-foreground tabular-nums">
                                {(t.notebooks?.totalErrors || "Total {count} errors").replace(
                                    "{count}",
                                    String(notebooks.reduce((sum, nb) => sum + (nb._count?.errorItems || 0), 0)),
                                )}
                            </p>
                            <ShortIdLocator className="sm:w-auto" />
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {notebooks.map((notebook) => (
                                <NotebookCard
                                    key={notebook.id}
                                    name={notebook.name}
                                    stage={notebook.stage}
                                    subjectKey={notebook.subjectKey}
                                    errorCount={notebook._count?.errorItems || 0}
                                    onClick={() => handleNotebookClick(notebook.id)}
                                    itemLabel={t.notebooks.cardItems}
                                />
                            ))}
                        </div>
                    </>
                )}

                <CreateNotebookDialog
                    key={t.common.loading} // Force re-render when language changes
                    open={dialogOpen}
                    onOpenChange={setDialogOpen}
                    onCreate={handleCreate}
                />

            </div>
        </main>
    );
}
