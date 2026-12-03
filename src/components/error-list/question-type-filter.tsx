"use client";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { QUESTION_TYPES, NO_QUESTION_TYPE } from "@/lib/question/question-type";
import type { QuestionType } from "@/lib/question/question-type";

interface QuestionTypeFilterProps {
    value: string[];
    onChange: (value: string[]) => void;
}

/** 按题型多选筛选的标签按钮，含「未设置」选项（NO_QUESTION_TYPE 占位值） */
export function QuestionTypeFilter({ value, onChange }: QuestionTypeFilterProps) {
    const { t } = useLanguage();

    const toggle = (type: string) => {
        onChange(value.includes(type) ? value.filter((v) => v !== type) : [...value, type]);
    };

    return (
        <div className="flex flex-wrap gap-1.5">
            {QUESTION_TYPES.map((type) => {
                const active = value.includes(type);
                return (
                    <Button
                        key={type}
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-pressed={active}
                        className={active ? "rounded-full border-foreground bg-foreground text-background hover:bg-foreground/90 hover:text-background" : "rounded-full"}
                        onClick={() => toggle(type)}
                    >
                        {t.questionType.names[type as QuestionType] || type}
                    </Button>
                );
            })}
            <Button
                type="button"
                variant="outline"
                size="sm"
                aria-pressed={value.includes(NO_QUESTION_TYPE)}
                className={value.includes(NO_QUESTION_TYPE) ? "rounded-full border-foreground bg-foreground text-background hover:bg-foreground/90 hover:text-background" : "rounded-full"}
                onClick={() => toggle(NO_QUESTION_TYPE)}
            >
                {t.questionType.notSet}
            </Button>
        </div>
    );
}
