"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTimeZone } from "@/contexts/TimeZoneContext";
import { formatDateTime } from "@/lib/date-time";
import { FileText, LibraryBig, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PageLoading } from "@/components/ui/page-loading";
import { ExamCreateDrawer } from "@/components/exam/exam-create-drawer";
import { ExamStatusBadge } from "@/components/exam/exam-status-badge";
import { QuickExamGenerator } from "@/components/practice/quick-exam-generator";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePageTitle } from "@/lib/page-title";
import { apiClient } from "@/lib/api-client";
import type { ExamPaperSummary } from "@/types/api";

export default function ExamsPage() {
    const { timeZone } = useTimeZone();
    const { t } = useLanguage();
    usePageTitle(t.exam.title);
    const [papers, setPapers] = useState<ExamPaperSummary[] | null>(null);
    const [showForm, setShowForm] = useState(false);

    useEffect(() => {
        apiClient.get<ExamPaperSummary[]>("/api/exams")
            .then((data) => {
                setPapers(data);
            })
            .catch(() => setPapers([]));
    }, []);

    const difficultyLabels = t.practice.difficulty as Record<string, string>;

    return (
        <main className="mx-auto min-h-screen max-w-7xl px-4 py-5 md:px-6 md:py-7 lg:px-8">
            <div className="space-y-6">
                <PageHeader
                    title={t.exam.title}
                    description={t.exam.subtitle}
                    actions={(
                        <div className="flex flex-wrap items-center gap-2">
                            <Button asChild variant="outline" size="sm">
                                <Link href="/banks">
                                    <LibraryBig className="h-4 w-4" />
                                    {t.workbench.questionBanksEntry}
                                </Link>
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => setShowForm(true)} aria-label={t.exam.create}>
                                <SlidersHorizontal className="h-4 w-4" />
                                <span>{t.exam.create}</span>
                            </Button>
                        </div>
                    )}
                />

                <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
                    <div className="lg:col-span-7">
                        <QuickExamGenerator />
                    </div>

                    <section className="space-y-3 lg:col-span-5">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-[16px] font-semibold tracking-tight text-foreground">{t.exam.list}</h2>
                            {papers && papers.length > 0 && (
                                <span className="text-xs text-muted-foreground tabular-nums">
                                    {papers.length}
                                </span>
                            )}
                        </div>
                        {papers === null ? (
                            <PageLoading />
                        ) : papers.length === 0 ? (
                            <EmptyState
                                compact
                                icon={FileText}
                                title={t.exam.empty}
                                description={t.practice.quickExamDesc}
                                action={
                                    <Button variant="outline" size="sm" onClick={() => setShowForm(true)}>
                                        <SlidersHorizontal className="h-4 w-4" />
                                        {t.exam.create}
                                    </Button>
                                }
                            />
                        ) : (
                            <div className="grid gap-3">
                                {papers.map((paper) => (
                                    <Link key={paper.id} href={`/exams/${paper.id}`} prefetch={true}>
                                        <Card className="h-full rounded-[18px] border-border/80 py-4 shadow-apple transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/15 hover:shadow-apple-hover">
                                            <CardContent className="space-y-2 px-4">
                                                <div className="flex items-start justify-between gap-2">
                                                    <span className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-foreground">
                                                        <FileText className="h-4 w-4 shrink-0 text-primary" />
                                                        {paper.title}
                                                    </span>
                                                    <ExamStatusBadge status={paper.status} gradedCount={paper.gradedCount} totalCount={paper.readyCount} />
                                                </div>
                                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] tabular-nums text-muted-foreground">
                                                    <span>{formatDateTime(paper.createdAt, "yyyy-MM-dd HH:mm", timeZone)}</span>
                                                    <span>{t.exam.questionCount.replace("{count}", String(paper.questionCount))}</span>
                                                    <span>{t.exam.scopes[paper.scope]}</span>
                                                    {paper.mode === 'original' ? (
                                                        <Badge variant="secondary">{t.exam.modes.original}</Badge>
                                                    ) : (
                                                        <span>{difficultyLabels[paper.difficulty] || paper.difficulty}</span>
                                                    )}
                                                    {paper.readyCount > 0 && (
                                                        <span>{t.exam.gradedProgress.replace("{graded}", String(paper.gradedCount)).replace("{total}", String(paper.readyCount))}</span>
                                                    )}
                                                </div>
                                            </CardContent>
                                        </Card>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </section>
                </div>

                <ExamCreateDrawer open={showForm} onOpenChange={setShowForm} />
            </div>
        </main>
    );
}
