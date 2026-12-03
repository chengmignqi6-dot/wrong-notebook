import { DEFAULT_TIME_ZONE, getCalendarDate } from './date-time';
import { GRADE_NAMES, parseGradeSemester, STAGE_GRADE_RANGES } from './grade-options';

export type EducationStageKey = 'primary' | 'junior_high' | 'senior_high' | 'university';

export interface GradeEnrollmentResolution {
    educationStage: EducationStageKey;
    enrollmentYear: number;
    /** 与自然学期一致时为 null（按时间自动推演升级）；否则锁定为所选学期 */
    fixedGradeSemester: string | null;
    autoPromote: boolean;
}

export interface NextGradePromotion {
    nextGradeSemester: string;
    promoteMonth: 2 | 9;
}

const STAGE_ORDER: EducationStageKey[] = ['primary', 'junior_high', 'senior_high', 'university'];

/** 判断指定日期对应的中国学年自然学期（9月~次年1月为上学期，2月~8月为下学期） */
export function getNaturalSemesterKey(
    currentDate: Date = new Date(),
    timeZone = DEFAULT_TIME_ZONE,
): '1st' | '2nd' {
    const calendarDate = getCalendarDate(currentDate, timeZone);
    const currentMonth = calendarDate.getMonth() + 1;
    return currentMonth >= 9 || currentMonth < 2 ? '1st' : '2nd';
}

/** 从中文年级学期（如「三年级上」）解析学段、段内年级序号（从 1 开始）与学期 */
export function resolveStageAndLevel(gradeSemester: string): {
    educationStage: EducationStageKey;
    gradeLevel: number;
    semesterKey: '1st' | '2nd';
} | null {
    const parsed = parseGradeSemester(gradeSemester.trim());
    if (!parsed) return null;
    const index = GRADE_NAMES.indexOf(parsed.grade as (typeof GRADE_NAMES)[number]);
    if (index < 0) return null;

    for (const stage of STAGE_ORDER) {
        const range = STAGE_GRADE_RANGES[stage];
        if (range && index >= range.start && index < range.end) {
            return {
                educationStage: stage,
                gradeLevel: index - range.start + 1,
                semesterKey: parsed.semester === '上' ? '1st' : '2nd',
            };
        }
    }
    return null;
}

/**
 * 由家长在首页选定的孩子当前年级学期，反算入学年份。
 * 当所选学期与当前自然日历学期一致时，清空 fixedGradeSemester 以启用随寒暑假自动升级；
 * 如 2026-12 选「三年级上」→ enrollmentYear=2024，2027-02 寒假后自动升「三年级下」，2027-09 自动升「四年级上」。
 */
export function computeEnrollmentFromGradeSemester(
    gradeSemester: string,
    currentDate: Date = new Date(),
    timeZone = DEFAULT_TIME_ZONE,
): GradeEnrollmentResolution | null {
    const resolved = resolveStageAndLevel(gradeSemester);
    if (!resolved) return null;

    const calendarDate = getCalendarDate(currentDate, timeZone);
    const currentYear = calendarDate.getFullYear();
    const currentMonth = calendarDate.getMonth() + 1;
    const naturalSemester = getNaturalSemesterKey(currentDate, timeZone);

    const enrollmentYear = currentMonth >= 9
        ? currentYear + 1 - resolved.gradeLevel
        : currentYear - resolved.gradeLevel;

    const autoPromote = naturalSemester === resolved.semesterKey;

    return {
        educationStage: resolved.educationStage,
        enrollmentYear,
        fixedGradeSemester: autoPromote ? null : gradeSemester.trim(),
        autoPromote,
    };
}

/** 计算下一次寒暑假自动升学期/升年级的时间点与目标名称 */
export function getNextGradePromotion(
    educationStage: string,
    enrollmentYear: number,
    currentDate: Date = new Date(),
    timeZone = DEFAULT_TIME_ZONE,
): NextGradePromotion | null {
    const calendarDate = getCalendarDate(currentDate, timeZone);
    const currentYear = calendarDate.getFullYear();
    const currentMonth = calendarDate.getMonth() + 1;

    const nextDate = currentMonth >= 9
        ? new Date(Date.UTC(currentYear + 1, 1, 15)) // 次年 2 月（寒假后）
        : currentMonth < 2
            ? new Date(Date.UTC(currentYear, 1, 15)) // 当年 2 月（寒假后）
            : new Date(Date.UTC(currentYear, 8, 15)); // 当年 9 月（新学年）

    const promoteMonth: 2 | 9 = currentMonth >= 9 || currentMonth < 2 ? 2 : 9;
    const nextGradeSemester = calculateGrade(educationStage, enrollmentYear, nextDate, 'zh', timeZone);
    if (nextGradeSemester.includes('已毕业') || nextGradeSemester.includes('学前')) {
        return null;
    }
    return { nextGradeSemester, promoteMonth };
}

export function calculateGrade(
    educationStage: string,
    enrollmentYear: number,
    currentDate: Date = new Date(),
    language: 'zh' | 'en' = 'en',
    timeZone = DEFAULT_TIME_ZONE,
): string {
    const calendarDate = getCalendarDate(currentDate, timeZone);
    const currentYear = calendarDate.getFullYear();
    const currentMonth = calendarDate.getMonth() + 1; // 1-12

    let gradeLevel = currentYear - enrollmentYear;
    let semesterKey = "2nd"; // 1st or 2nd

    if (currentMonth >= 9) {
        gradeLevel += 1;
        semesterKey = "1st";
    } else if (currentMonth < 2) {
        semesterKey = "1st";
    } else {
        semesterKey = "2nd";
    }

    const isZh = language === 'zh';

    const semesterName = isZh
        ? (semesterKey === "1st" ? "上期" : "下期")
        : (semesterKey === "1st" ? "1st Semester" : "2nd Semester");

    const stageMapZh: Record<string, string[]> = {
        primary: ["一年级", "二年级", "三年级", "四年级", "五年级", "六年级"],
        junior_high: ["初一", "初二", "初三"],
        senior_high: ["高一", "高二", "高三"],
        university: ["大一", "大二", "大三", "大四"],
    };

    const stageMapEn: Record<string, string[]> = {
        primary: ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6"],
        junior_high: ["Junior High Grade 1", "Junior High Grade 2", "Junior High Grade 3"],
        senior_high: ["Senior High Grade 1", "Senior High Grade 2", "Senior High Grade 3"],
        university: ["Freshman", "Sophomore", "Junior", "Senior"],
    };

    const stageMap = isZh ? stageMapZh : stageMapEn;

    const grades = stageMap[educationStage] || [];

    // Handle out of bounds
    let gradeStr = `${gradeLevel}`;
    if (gradeLevel > 0 && gradeLevel <= grades.length) {
        gradeStr = grades[gradeLevel - 1];
    } else if (gradeLevel > grades.length) {
        gradeStr = isZh ? "已毕业" : "Graduated";
    } else {
        gradeStr = isZh ? "学前" : "Pre-school";
    }

    if (isZh) {
        // Match UI tag format: "高一上", "初一下" instead of "高一，上期"
        // Semester suffix: "上" or "下"
        const suffix = semesterKey === "1st" ? "上" : "下";
        return `${gradeStr}${suffix}`;
    } else {
        return `${gradeStr}, ${semesterName}`;
    }
}
