import { DEFAULT_SPECIAL_GRADE_RULES } from '../data/seedData';
import {
  ClassGroup,
  GradeRule,
  PortalDatabase,
  SchoolClass,
  ScoreComponentConfig,
  Student,
  StudentScoreEntry,
  Subject,
  TermName,
} from '../types/portal';

export function isStudentSpecial(
  student: Pick<Student, 'isSpecialStudent'> | undefined | null
): boolean {
  return Boolean(student?.isSpecialStudent);
}

export function isStudentPositionExempt(student: Student | undefined | null): boolean {
  return Boolean(student?.isSpecialStudent || student?.resultSetting?.exemptFromPosition);
}

export function getSpecialGradeRules(
  db: Pick<PortalDatabase, 'specialGradeSettings'>
): GradeRule[] {
  return db.specialGradeSettings && db.specialGradeSettings.length > 0
    ? db.specialGradeSettings
    : DEFAULT_SPECIAL_GRADE_RULES;
}

export function getStudentGradeRules(
  db: Pick<PortalDatabase, 'gradeSettings' | 'specialGradeSettings'>,
  group: ClassGroup,
  student?: Pick<Student, 'isSpecialStudent'> | null
): GradeRule[] {
  if (student?.isSpecialStudent) {
    return getSpecialGradeRules(db);
  }
  return db.gradeSettings[group] || db.gradeSettings.PRIMARY;
}

export function makeSheetKey(session: string, term: TermName, classId: string, subjectId: string): string {
  return `${session}__${term}__${classId}__${subjectId}`;
}

export function makeClassTermKey(session: string, term: TermName, classId: string): string {
  return `${session}__${term}__${classId}`;
}

export function makeStudentTermKey(session: string, term: TermName, studentId: string): string {
  return `${session}__${term}__${studentId}`;
}

export function isClassResultGenerated(
  db: PortalDatabase,
  session: string,
  term: TermName,
  classId: string
): boolean {
  const genKey = makeClassTermKey(session, term, classId);
  return db.generatedResults[genKey]?.status === 'Ready';
}

export function hasScoreEntryValue(
  entry: StudentScoreEntry | undefined,
  components: ScoreComponentConfig[]
): boolean {
  if (!entry) return false;
  return computeEntryTotal(entry, components) > 0;
}

export function getStudentFullName(student: Student): string {
  return [student.lastName, student.firstName, student.otherName].filter(Boolean).join(' ').trim();
}

export function doesStudentOfferSubject(
  student: Student,
  schoolClass: SchoolClass | undefined,
  subjectId: string
): boolean {
  if (student.excludedSubjectIds?.includes(subjectId)) {
    return false;
  }
  if (student.subjectIds.length > 0) {
    return student.subjectIds.includes(subjectId);
  }
  return (schoolClass?.subjectIds || []).includes(subjectId);
}

export function getStudentOfferedSubjectIds(
  student: Student,
  schoolClass: SchoolClass | undefined
): string[] {
  const excluded = new Set(student.excludedSubjectIds || []);
  const base =
    student.subjectIds.length > 0
      ? student.subjectIds
      : schoolClass?.subjectIds || [];
  return base.filter((id) => !excluded.has(id));
}

export function calculateAge(dob: string): number {
  if (!dob) return 0;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return 0;
  const now = new Date('2026-12-07');
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

export function formatOrdinal(n: number): string {
  if (n <= 0) return '-';
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function formatReportDate(dateStr: string): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!isoMatch) return trimmed;
  const year = Number(isoMatch[1]);
  const monthIdx = Number(isoMatch[2]) - 1;
  const day = Number(isoMatch[3]);
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return trimmed;
  return `${formatOrdinal(day)} ${months[monthIdx]}, ${year}`;
}

export function computeEntryTotal(
  entry: StudentScoreEntry | undefined,
  components: ScoreComponentConfig[]
): number {
  if (!entry) return 0;
  let sum = 0;
  for (const comp of components) {
    if (!comp.enabled) continue;
    const raw = Number(entry[comp.key] ?? 0);
    sum += Math.min(Math.max(0, Number.isFinite(raw) ? raw : 0), comp.max);
  }
  return Math.round(sum * 100) / 100;
}

export function lookupGrade(score: number, rules: GradeRule[]): GradeRule {
  const rounded = Math.round(score);
  const ordered = [...rules].sort((a, b) => b.min - a.min);
  const found = ordered.find((r) => rounded >= r.min && rounded <= r.max);
  return (
    found ||
    ordered[ordered.length - 1] || {
      id: 'fallback',
      min: 0,
      max: 100,
      grade: 'F9',
      remark: 'FAIL',
      point: 0,
    }
  );
}

export interface ComputedSubjectLine {
  subjectId: string;
  subjectName: string;
  shortForm: string;
  ca1: number;
  ca2: number;
  ca3: number;
  caTotal: number;
  exam: number;
  total: number;
  grade: string;
  remark: string;
  classAverage: number;
  highestScore: number;
  lowestScore: number;
  position: number;
}

export interface ComputedStudentResult {
  student: Student;
  fullName: string;
  subjectLines: ComputedSubjectLine[];
  subjectsOffered: number;
  subjectsWithScores: number;
  totalScore: number;
  average: number;
  overallGrade: GradeRule;
  position: number;
  subclassPosition: number;
  subclassTotal: number;
  passed: boolean;
}

export interface SubjectCompletionItem {
  subjectId: string;
  subjectName: string;
  shortForm: string;
  status: 'Not Submitted' | 'Draft' | 'Submitted';
  offeringCount: number;
  scoredCount: number;
  missingStudents: number;
}

export interface ComputedClassSummary {
  schoolClass: SchoolClass;
  totalStudents: number;
  specialStudentsCount: number;
  totalPass: number;
  totalFail: number;
  percentPass: number;
  passAverage: number;
  maxAverage: number;
  minAverage: number;
  classAverage: number;
  zeroCount: number;
  completedSubclasses: number;
  totalSubclasses: number;
  completedSubjects: number;
  totalSubjects: number;
  hasAttendance: boolean;
  isComplete: boolean;
  isGenerated: boolean;
  incompleteReasons: string[];
  subjectCompletion: SubjectCompletionItem[];
  studentResults: ComputedStudentResult[];
  regularStudentResults: ComputedStudentResult[];
  specialStudentResults: ComputedStudentResult[];
}

export function computeClassResults(
  db: PortalDatabase,
  session: string,
  term: TermName,
  classId: string,
  subclassFilter: string = 'ALL'
): ComputedClassSummary | null {
  const schoolClass = db.classes.find((c) => c.id === classId);
  if (!schoolClass) return null;

  const group: ClassGroup = schoolClass.group;
  const components = db.scoreSettings[group] || db.scoreSettings.PRIMARY;

  const allClassStudents = db.students.filter(
    (s) => s.classId === classId && s.mode === 'Active'
  );

  const classStudents =
    subclassFilter === 'ALL'
      ? allClassStudents
      : allClassStudents.filter((s) => s.subclass === subclassFilter);
  const studentById = new Map(classStudents.map((s) => [s.id, s]));

  const classSubjects: Subject[] = schoolClass.subjectIds
    .map((id) => db.subjects.find((sub) => sub.id === id))
    .filter((s): s is Subject => Boolean(s));

  // Precompute per-subject stats across the class and class-wide completeness
  const subjectStatsMap: Record<
    string,
    {
      totalsByStudent: Record<string, number>;
      avg: number;
      max: number;
      min: number;
      positions: Record<string, number>;
      submitted: boolean;
    }
  > = {};

  let completedSubjects = 0;
  const incompleteReasons: string[] = [];
  const subjectCompletion: SubjectCompletionItem[] = [];

  if (allClassStudents.length === 0) {
    incompleteReasons.push('No active students enrolled in this class');
  }
  if (classSubjects.length === 0) {
    incompleteReasons.push('No subjects assigned to this class');
  }

  for (const sub of classSubjects) {
    const key = makeSheetKey(session, term, classId, sub.id);
    const sheet = db.scoreSheets[key];
    const totalsByStudent: Record<string, number> = {};
    const scoreValues: number[] = [];

    const sheetStatus: 'Not Submitted' | 'Draft' | 'Submitted' =
      sheet?.status === 'Submitted'
        ? 'Submitted'
        : sheet?.status === 'Draft'
          ? 'Draft'
          : 'Not Submitted';

    // Check completeness across ALL active students in the class (not filtered by subclass)
    const allOfferingStudents = allClassStudents.filter((stu) =>
      doesStudentOfferSubject(stu, schoolClass, sub.id)
    );
    const allScoredCount = allOfferingStudents.filter((stu) =>
      hasScoreEntryValue(sheet?.scores?.[stu.id], components)
    ).length;
    const missingStudents = Math.max(0, allOfferingStudents.length - allScoredCount);

    subjectCompletion.push({
      subjectId: sub.id,
      subjectName: sub.name,
      shortForm: sub.shortForm,
      status: sheetStatus,
      offeringCount: allOfferingStudents.length,
      scoredCount: allScoredCount,
      missingStudents,
    });

    if (sheetStatus === 'Submitted' && missingStudents === 0) {
      completedSubjects++;
    } else if (allClassStudents.length > 0 && allOfferingStudents.length === 0) {
      completedSubjects++;
    } else if (sheetStatus !== 'Submitted' && missingStudents > 0) {
      incompleteReasons.push(
        `${sub.name}: ${sheetStatus} (${missingStudents} student${missingStudents === 1 ? '' : 's'} missing scores)`
      );
    } else if (sheetStatus !== 'Submitted') {
      incompleteReasons.push(`${sub.name}: ${sheetStatus} (not yet submitted)`);
    } else {
      incompleteReasons.push(
        `${sub.name}: ${missingStudents} student${missingStudents === 1 ? '' : 's'} missing scores`
      );
    }

    for (const stu of classStudents) {
      const offersSub = doesStudentOfferSubject(stu, schoolClass, sub.id);
      if (!offersSub) continue;
      const entry = sheet?.scores?.[stu.id];
      if (hasScoreEntryValue(entry, components)) {
        const tot = computeEntryTotal(entry, components);
        totalsByStudent[stu.id] = tot;
        if (!stu.isSpecialStudent) {
          scoreValues.push(tot);
        }
      }
    }

    const sortedVals = [...Object.entries(totalsByStudent)]
      .filter(([stuId]) => !isStudentPositionExempt(studentById.get(stuId)))
      .sort((a, b) => b[1] - a[1]);
    const positions: Record<string, number> = {};
    let currentRank = 1;
    for (let i = 0; i < sortedVals.length; i++) {
      if (i > 0 && sortedVals[i][1] < sortedVals[i - 1][1]) {
        currentRank = i + 1;
      }
      positions[sortedVals[i][0]] = currentRank;
    }

    const avg =
      scoreValues.length > 0
        ? Math.round((scoreValues.reduce((a, b) => a + b, 0) / scoreValues.length) * 100) / 100
        : 0;
    const max = scoreValues.length > 0 ? Math.max(...scoreValues) : 0;
    const min = scoreValues.length > 0 ? Math.min(...scoreValues) : 0;

    subjectStatsMap[sub.id] = {
      totalsByStudent,
      avg,
      max,
      min,
      positions,
      submitted: sheet?.status === 'Submitted',
    };
  }

  const studentsWithZeroOffered = allClassStudents.filter(
    (stu) => !classSubjects.some((sub) => doesStudentOfferSubject(stu, schoolClass, sub.id))
  );
  if (studentsWithZeroOffered.length > 0) {
    incompleteReasons.push(
      `${studentsWithZeroOffered.length} active student${studentsWithZeroOffered.length === 1 ? ' has' : 's have'} no assigned subjects`
    );
  }

  // Build per-student results
  const rawResults: ComputedStudentResult[] = classStudents.map((stu) => {
    const stuGradeRules = getStudentGradeRules(db, group, stu);
    const offeredSubs = classSubjects
      .filter((sub) => doesStudentOfferSubject(stu, schoolClass, sub.id))
      .sort((a, b) => a.name.localeCompare(b.name));

    let totalScore = 0;
    let subjectsWithScores = 0;
    const subjectLines: ComputedSubjectLine[] = [];

    for (const sub of offeredSubs) {
      const key = makeSheetKey(session, term, classId, sub.id);
      const sheet = db.scoreSheets[key];
      const entry = sheet?.scores?.[stu.id];
      const hasScore = hasScoreEntryValue(entry, components);
      const stats = subjectStatsMap[sub.id];
      const ca1 = hasScore && entry ? Number(entry.ca1 || 0) : 0;
      const ca2 = hasScore && entry ? Number(entry.ca2 || 0) : 0;
      const ca3 = hasScore && entry ? Number(entry.ca3 || 0) : 0;
      const exam = hasScore && entry ? Number(entry.exam || 0) : 0;
      const total = hasScore ? computeEntryTotal(entry, components) : 0;

      if (hasScore) {
        totalScore += total;
        subjectsWithScores++;
      }

      const rule = lookupGrade(total, stuGradeRules);
      subjectLines.push({
        subjectId: sub.id,
        subjectName: sub.name,
        shortForm: sub.shortForm,
        ca1,
        ca2,
        ca3,
        caTotal: Math.round((ca1 + ca2 + ca3) * 100) / 100,
        exam,
        total,
        grade: hasScore ? rule.grade : '-',
        remark: hasScore ? rule.remark : 'Not Entered',
        classAverage: stats?.avg ?? 0,
        highestScore: stats?.max ?? 0,
        lowestScore: stats?.min ?? 0,
        position: hasScore && !isStudentPositionExempt(stu) ? stats?.positions?.[stu.id] ?? 0 : 0,
      });
    }

    const denom = subjectsWithScores > 0 ? subjectsWithScores : offeredSubs.length || 1;
    const average = subjectsWithScores > 0 ? Math.round((totalScore / denom) * 100) / 100 : 0;
    const overallGrade = lookupGrade(average, stuGradeRules);
    const passed = stu.isSpecialStudent
      ? subjectsWithScores > 0 && overallGrade.point > 0
      : subjectsWithScores > 0 && average >= schoolClass.promotionalAverage;

    return {
      student: stu,
      fullName: getStudentFullName(stu),
      subjectLines,
      subjectsOffered: offeredSubs.length,
      subjectsWithScores,
      totalScore: Math.round(totalScore * 100) / 100,
      average,
      overallGrade,
      position: 0,
      subclassPosition: 0,
      subclassTotal: classStudents.length,
      passed,
    };
  });

  // Rank students by average (excluding special/exempt students)
  const rankable = [...rawResults]
    .filter((r) => !isStudentPositionExempt(r.student) && r.subjectsWithScores > 0)
    .sort((a, b) => b.average - a.average || b.totalScore - a.totalScore);

  let rank = 1;
  for (let i = 0; i < rankable.length; i++) {
    if (i > 0 && rankable[i].average < rankable[i - 1].average) {
      rank = i + 1;
    }
    rankable[i].position = rank;
  }

  // Rank students within subclass (falls back to class rank when subclass is NONE)
  const bySubclass: Record<string, ComputedStudentResult[]> = {};
  for (const res of rawResults) {
    const key = res.student.subclass && res.student.subclass !== 'NONE' ? res.student.subclass : '__CLASS__';
    if (!bySubclass[key]) bySubclass[key] = [];
    bySubclass[key].push(res);
  }

  const regularStudentsCount = classStudents.filter((s) => !s.isSpecialStudent).length;

  for (const [subKey, groupList] of Object.entries(bySubclass)) {
    const regularInSub = groupList.filter((r) => !r.student.isSpecialStudent).length;
    if (subKey === '__CLASS__') {
      for (const item of groupList) {
        item.subclassPosition = item.position;
        item.subclassTotal = regularStudentsCount;
      }
    } else {
      const subRankable = groupList
        .filter((r) => !isStudentPositionExempt(r.student) && r.subjectsWithScores > 0)
        .sort((a, b) => b.average - a.average || b.totalScore - a.totalScore);
      let sRank = 1;
      for (let i = 0; i < subRankable.length; i++) {
        if (i > 0 && subRankable[i].average < subRankable[i - 1].average) {
          sRank = i + 1;
        }
        subRankable[i].subclassPosition = sRank;
      }
      for (const item of groupList) {
        item.subclassTotal = regularInSub;
      }
    }
  }

  // Regular class statistics exclude Special Students (they are graded separately on their own)
  const regularRawResults = rawResults.filter((r) => !r.student.isSpecialStudent);
  const specialRawResults = rawResults.filter((r) => Boolean(r.student.isSpecialStudent));

  const withScores = regularRawResults.filter((r) => r.subjectsWithScores > 0);
  const totalPass = withScores.filter((r) => r.passed).length;
  const totalFail = withScores.filter((r) => !r.passed).length;
  const zeroCount = regularRawResults.filter((r) => r.subjectsWithScores === 0).length;
  const percentPass =
    withScores.length > 0 ? Math.round((totalPass / withScores.length) * 100) : 0;
  const averages = withScores.map((r) => r.average);
  const maxAverage = averages.length > 0 ? Math.max(...averages) : 0;
  const minAverage = averages.length > 0 ? Math.min(...averages) : 0;
  const classAverage =
    averages.length > 0
      ? Math.round((averages.reduce((a, b) => a + b, 0) / averages.length) * 100) / 100
      : 0;

  const hasAttendance = classStudents.some((stu) => {
    const b = db.behaviours[makeStudentTermKey(session, term, stu.id)];
    return Boolean(b && b.daysOpened > 0);
  });

  const isComplete =
    allClassStudents.length > 0 &&
    classSubjects.length > 0 &&
    incompleteReasons.length === 0;

  const genKey = makeClassTermKey(session, term, classId);
  const isGenerated = db.generatedResults[genKey]?.status === 'Ready' && isComplete;

  const sortRanked = (list: ComputedStudentResult[]) =>
    [...list].sort((a, b) => {
      if (a.position === 0 && b.position === 0) return a.fullName.localeCompare(b.fullName);
      if (a.position === 0) return 1;
      if (b.position === 0) return -1;
      return (
        a.position - b.position ||
        b.average - a.average ||
        b.totalScore - a.totalScore ||
        a.fullName.localeCompare(b.fullName)
      );
    });

  const regularStudentResults = sortRanked(regularRawResults);
  const specialStudentResults = [...specialRawResults].sort((a, b) =>
    a.fullName.localeCompare(b.fullName)
  );

  return {
    schoolClass,
    totalStudents: regularStudentsCount,
    specialStudentsCount: specialStudentResults.length,
    totalPass,
    totalFail,
    percentPass,
    passAverage: schoolClass.promotionalAverage,
    maxAverage,
    minAverage,
    classAverage,
    zeroCount,
    completedSubclasses: schoolClass.subclasses.length,
    totalSubclasses: schoolClass.subclasses.length,
    completedSubjects,
    totalSubjects: classSubjects.length,
    hasAttendance,
    isComplete,
    isGenerated,
    incompleteReasons,
    subjectCompletion,
    studentResults: [...regularStudentResults, ...specialStudentResults],
    regularStudentResults,
    specialStudentResults,
  };
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function getStudentHeadProfile(
  studentClass: { name: string; group: string } | undefined,
  headSettings: {
    nurseryHead: { headName: string; headTitle: string; signatureText: string };
    primaryHead: { headName: string; headTitle: string; signatureText: string };
    secondaryHead: { headName: string; headTitle: string; signatureText: string };
    headName: string;
    headTitle: string;
    signatureText: string;
  }
) {
  if (!studentClass) {
    return {
      headName: headSettings.headName || headSettings.primaryHead?.headName || '',
      headTitle: headSettings.headTitle || headSettings.primaryHead?.headTitle || 'School Head',
      signatureText: headSettings.signatureText || headSettings.primaryHead?.signatureText || '',
    };
  }
  const name = studentClass.name.toLowerCase();
  const group = studentClass.group;
  if (
    group === 'NURSERY' ||
    name.includes('nursery') ||
    name.includes('kindergarten') ||
    name.includes('creche') ||
    name.includes('toddler') ||
    name.includes('playgroup') ||
    name.includes('preschool')
  ) {
    const nh = headSettings.nurseryHead;
    if (nh && nh.headName) return nh;
    return {
      headName: headSettings.headName,
      headTitle: nh?.headTitle || 'Head of Nursery',
      signatureText: headSettings.signatureText,
    };
  }
  if (
    group === 'PRIMARY' ||
    name.includes('basic 1') ||
    name.includes('basic 2') ||
    name.includes('basic 3') ||
    name.includes('basic 4') ||
    name.includes('basic 5') ||
    name.includes('primary 1') ||
    name.includes('primary 2') ||
    name.includes('primary 3') ||
    name.includes('primary 4') ||
    name.includes('primary 5')
  ) {
    const ph = headSettings.primaryHead;
    if (ph && ph.headName) return ph;
    return {
      headName: headSettings.headName,
      headTitle: ph?.headTitle || 'Head Teacher',
      signatureText: headSettings.signatureText,
    };
  }
  const sh = headSettings.secondaryHead;
  if (sh && sh.headName) return sh;
  return {
    headName: headSettings.headName,
    headTitle: sh?.headTitle || 'Principal',
    signatureText: headSettings.signatureText,
  };
}

export const DEFAULT_CLASS_TEACHER_REMARK_BRACKETS = [
  {
    minAvg: 80,
    maxAvg: 100,
    remark: 'Excellent performance, keep up the outstanding work.',
  },
  {
    minAvg: 70,
    maxAvg: 79.99,
    remark: 'Very impressive performance, keep striving for the best.',
  },
  {
    minAvg: 60,
    maxAvg: 69.99,
    remark: 'Impressive. Keep working hard for greater success.',
  },
  {
    minAvg: 50,
    maxAvg: 59.99,
    remark: 'Encouraging performance. Put in more effort to improve.',
  },
  {
    minAvg: 0,
    maxAvg: 49.99,
    remark: 'Fair. You need to work much harder, pay attention in class, and practice regularly.',
  },
];

export function resolveRemarkFromBrackets(
  average: number,
  brackets: { minAvg: number; maxAvg: number; remark: string }[]
): string {
  if (!Array.isArray(brackets) || brackets.length === 0) return '';
  const exact = brackets.find((b) => average >= b.minAvg && average <= b.maxAvg);
  if (exact) return exact.remark;
  const floored = Math.floor(average);
  const floorMatch = brackets.find((b) => floored >= b.minAvg && floored <= b.maxAvg);
  if (floorMatch) return floorMatch.remark;
  const rounded = Math.round(average);
  return brackets.find((b) => rounded >= b.minAvg && rounded <= b.maxAvg)?.remark || '';
}

export function resolveHeadTeacherRemark(
  average: number,
  subjectsWithScores: number,
  manualRemark: string | undefined,
  headSettings: {
    autoGenerateHeadRemark: boolean;
    remarkBrackets: { minAvg: number; maxAvg: number; remark: string }[];
  }
): string {
  if (manualRemark && manualRemark.trim()) return manualRemark;
  if (!headSettings.autoGenerateHeadRemark || subjectsWithScores === 0) return '';
  return resolveRemarkFromBrackets(average, headSettings.remarkBrackets);
}

export function resolveClassTeacherRemark(
  average: number,
  subjectsWithScores: number,
  manualRemark: string | undefined,
  headSettings: {
    autoGenerateClassTeacherRemark?: boolean;
    classTeacherRemarkBrackets?: { minAvg: number; maxAvg: number; remark: string }[];
  }
): string {
  if (manualRemark && manualRemark.trim()) return manualRemark;
  if (headSettings.autoGenerateClassTeacherRemark === false || subjectsWithScores === 0) {
    return '';
  }
  const brackets =
    headSettings.classTeacherRemarkBrackets &&
    headSettings.classTeacherRemarkBrackets.length > 0
      ? headSettings.classTeacherRemarkBrackets
      : DEFAULT_CLASS_TEACHER_REMARK_BRACKETS;
  return resolveRemarkFromBrackets(average, brackets);
}

export interface AnnualSubjectLine {
  subjectId: string;
  subjectName: string;
  shortForm: string;
  term1: number | null;
  term2: number | null;
  term3: number | null;
  termsCount: number;
  cumulativeTotal: number;
  annualAverage: number;
  grade: string;
  remark: string;
  classAverage: number;
  highestScore: number;
  lowestScore: number;
  position: number;
}

export interface AnnualStudentResult {
  student: Student;
  fullName: string;
  subjectLines: AnnualSubjectLine[];
  subjectsOffered: number;
  subjectsWithScores: number;
  term1Average: number | null;
  term2Average: number | null;
  term3Average: number | null;
  cumulativeScoreTotal: number;
  annualAverage: number;
  overallGrade: GradeRule;
  position: number;
  subclassPosition: number;
  subclassTotal: number;
  promoted: boolean;
}

export interface AnnualClassSummary {
  schoolClass: SchoolClass;
  session: string;
  termStatuses: Record<TermName, { isComplete: boolean; isGenerated: boolean }>;
  generatedTerms: TermName[];
  allThreeTermsGenerated: boolean;
  totalStudents: number;
  specialStudentsCount: number;
  totalPromoted: number;
  totalRepeat: number;
  percentPromoted: number;
  classAnnualAverage: number;
  maxAnnualAverage: number;
  minAnnualAverage: number;
  studentResults: AnnualStudentResult[];
  regularStudentResults: AnnualStudentResult[];
  specialStudentResults: AnnualStudentResult[];
}

export function computeAnnualClassResults(
  db: PortalDatabase,
  session: string,
  classId: string,
  subclassFilter: string = 'ALL'
): AnnualClassSummary | null {
  const schoolClass = db.classes.find((c) => c.id === classId);
  if (!schoolClass) return null;

  const terms: TermName[] = ['1st Term', '2nd Term', '3rd Term'];
  const termSummaries: Record<TermName, ComputedClassSummary | null> = {
    '1st Term': computeClassResults(db, session, '1st Term', classId, subclassFilter),
    '2nd Term': computeClassResults(db, session, '2nd Term', classId, subclassFilter),
    '3rd Term': computeClassResults(db, session, '3rd Term', classId, subclassFilter),
  };

  const termStatuses: Record<TermName, { isComplete: boolean; isGenerated: boolean }> = {
    '1st Term': {
      isComplete: Boolean(termSummaries['1st Term']?.isComplete),
      isGenerated: Boolean(termSummaries['1st Term']?.isGenerated),
    },
    '2nd Term': {
      isComplete: Boolean(termSummaries['2nd Term']?.isComplete),
      isGenerated: Boolean(termSummaries['2nd Term']?.isGenerated),
    },
    '3rd Term': {
      isComplete: Boolean(termSummaries['3rd Term']?.isComplete),
      isGenerated: Boolean(termSummaries['3rd Term']?.isGenerated),
    },
  };

  const generatedTerms = terms.filter((t) => termStatuses[t].isGenerated);
  const allThreeTermsGenerated = generatedTerms.length === 3;

  const allClassStudents = db.students.filter(
    (s) => s.classId === classId && s.mode === 'Active'
  );
  const classStudents =
    subclassFilter === 'ALL'
      ? allClassStudents
      : allClassStudents.filter((s) => s.subclass === subclassFilter);
  const studentById = new Map(classStudents.map((s) => [s.id, s]));

  const classSubjects: Subject[] = schoolClass.subjectIds
    .map((id) => db.subjects.find((sub) => sub.id === id))
    .filter((s): s is Subject => Boolean(s));

  // Map generated term subject score per student
  const findTermStudentLine = (term: TermName, stuId: string, subId: string): number | null => {
    const sum = termSummaries[term];
    if (!sum?.isGenerated) return null;
    const stuRes = sum.studentResults.find((r) => r.student.id === stuId);
    const line = stuRes?.subjectLines.find((l) => l.subjectId === subId);
    if (!line || line.grade === '-') return null;
    return line.total;
  };

  const findTermStudentAvg = (term: TermName, stuId: string): number | null => {
    const sum = termSummaries[term];
    if (!sum?.isGenerated) return null;
    const stuRes = sum.studentResults.find((r) => r.student.id === stuId);
    if (!stuRes || stuRes.subjectsWithScores === 0) return null;
    return stuRes.average;
  };

  // Precompute subject annual averages across students for class stats & subject positions
  const subjectAnnualMap: Record<
    string,
    {
      byStudent: Record<string, number>;
      avg: number;
      max: number;
      min: number;
      positions: Record<string, number>;
    }
  > = {};

  for (const sub of classSubjects) {
    const byStudent: Record<string, number> = {};
    const vals: number[] = [];

    for (const stu of classStudents) {
      if (!doesStudentOfferSubject(stu, schoolClass, sub.id)) continue;
      const t1 = findTermStudentLine('1st Term', stu.id, sub.id);
      const t2 = findTermStudentLine('2nd Term', stu.id, sub.id);
      const t3 = findTermStudentLine('3rd Term', stu.id, sub.id);
      const present = [t1, t2, t3].filter((v): v is number => v !== null);
      if (present.length > 0) {
        const annAvg =
          Math.round((present.reduce((a, b) => a + b, 0) / present.length) * 100) / 100;
        byStudent[stu.id] = annAvg;
        if (!stu.isSpecialStudent) {
          vals.push(annAvg);
        }
      }
    }

    const sorted = [...Object.entries(byStudent)]
      .filter(([stuId]) => !isStudentPositionExempt(studentById.get(stuId)))
      .sort((a, b) => b[1] - a[1]);
    const positions: Record<string, number> = {};
    let rank = 1;
    for (let i = 0; i < sorted.length; i++) {
      if (i > 0 && sorted[i][1] < sorted[i - 1][1]) rank = i + 1;
      positions[sorted[i][0]] = rank;
    }

    subjectAnnualMap[sub.id] = {
      byStudent,
      avg:
        vals.length > 0
          ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100
          : 0,
      max: vals.length > 0 ? Math.max(...vals) : 0,
      min: vals.length > 0 ? Math.min(...vals) : 0,
      positions,
    };
  }

  const rawResults: AnnualStudentResult[] = classStudents.map((stu) => {
    const stuGradeRules = getStudentGradeRules(db, schoolClass.group, stu);
    const offeredSubs = classSubjects
      .filter((sub) => doesStudentOfferSubject(stu, schoolClass, sub.id))
      .sort((a, b) => a.name.localeCompare(b.name));

    let sumAnnualSubjectAvgs = 0;
    let subjectsWithScores = 0;
    const subjectLines: AnnualSubjectLine[] = [];

    for (const sub of offeredSubs) {
      const t1 = findTermStudentLine('1st Term', stu.id, sub.id);
      const t2 = findTermStudentLine('2nd Term', stu.id, sub.id);
      const t3 = findTermStudentLine('3rd Term', stu.id, sub.id);
      const present = [t1, t2, t3].filter((v): v is number => v !== null);
      const cumulativeTotal = Math.round(present.reduce((a, b) => a + b, 0) * 100) / 100;
      const annualAverage =
        present.length > 0 ? Math.round((cumulativeTotal / present.length) * 100) / 100 : 0;

      if (present.length > 0) {
        sumAnnualSubjectAvgs += annualAverage;
        subjectsWithScores++;
      }

      const rule = lookupGrade(annualAverage, stuGradeRules);
      const stats = subjectAnnualMap[sub.id];

      subjectLines.push({
        subjectId: sub.id,
        subjectName: sub.name,
        shortForm: sub.shortForm,
        term1: t1,
        term2: t2,
        term3: t3,
        termsCount: present.length,
        cumulativeTotal,
        annualAverage,
        grade: present.length > 0 ? rule.grade : '-',
        remark: present.length > 0 ? rule.remark : 'Not Entered',
        classAverage: stats?.avg ?? 0,
        highestScore: stats?.max ?? 0,
        lowestScore: stats?.min ?? 0,
        position: present.length > 0 && !isStudentPositionExempt(stu) ? stats?.positions?.[stu.id] ?? 0 : 0,
      });
    }

    const denom = subjectsWithScores > 0 ? subjectsWithScores : offeredSubs.length || 1;
    const annualAverage =
      subjectsWithScores > 0 ? Math.round((sumAnnualSubjectAvgs / denom) * 100) / 100 : 0;
    const overallGrade = lookupGrade(annualAverage, stuGradeRules);
    const promoted = stu.isSpecialStudent
      ? subjectsWithScores > 0 && overallGrade.point > 0
      : subjectsWithScores > 0 && annualAverage >= schoolClass.promotionalAverage;

    return {
      student: stu,
      fullName: getStudentFullName(stu),
      subjectLines,
      subjectsOffered: offeredSubs.length,
      subjectsWithScores,
      term1Average: findTermStudentAvg('1st Term', stu.id),
      term2Average: findTermStudentAvg('2nd Term', stu.id),
      term3Average: findTermStudentAvg('3rd Term', stu.id),
      cumulativeScoreTotal: Math.round(sumAnnualSubjectAvgs * 100) / 100,
      annualAverage,
      overallGrade,
      position: 0,
      subclassPosition: 0,
      subclassTotal: classStudents.length,
      promoted,
    };
  });

  // Rank students (excluding special/exempt students)
  const rankable = [...rawResults]
    .filter((r) => !isStudentPositionExempt(r.student) && r.subjectsWithScores > 0)
    .sort((a, b) => b.annualAverage - a.annualAverage || b.cumulativeScoreTotal - a.cumulativeScoreTotal);

  let rank = 1;
  for (let i = 0; i < rankable.length; i++) {
    if (i > 0 && rankable[i].annualAverage < rankable[i - 1].annualAverage) {
      rank = i + 1;
    }
    rankable[i].position = rank;
  }

  const bySubclass: Record<string, AnnualStudentResult[]> = {};
  for (const res of rawResults) {
    const key =
      res.student.subclass && res.student.subclass !== 'NONE' ? res.student.subclass : '__CLASS__';
    if (!bySubclass[key]) bySubclass[key] = [];
    bySubclass[key].push(res);
  }
  const regularStudentsCount = classStudents.filter((s) => !s.isSpecialStudent).length;

  for (const [subKey, groupList] of Object.entries(bySubclass)) {
    const regularInSub = groupList.filter((r) => !r.student.isSpecialStudent).length;
    if (subKey === '__CLASS__') {
      for (const item of groupList) {
        item.subclassPosition = item.position;
        item.subclassTotal = regularStudentsCount;
      }
    } else {
      const subRankable = groupList
        .filter((r) => !isStudentPositionExempt(r.student) && r.subjectsWithScores > 0)
        .sort(
          (a, b) =>
            b.annualAverage - a.annualAverage || b.cumulativeScoreTotal - a.cumulativeScoreTotal
        );
      let sRank = 1;
      for (let i = 0; i < subRankable.length; i++) {
        if (i > 0 && subRankable[i].annualAverage < subRankable[i - 1].annualAverage) {
          sRank = i + 1;
        }
        subRankable[i].subclassPosition = sRank;
      }
      for (const item of groupList) {
        item.subclassTotal = regularInSub;
      }
    }
  }

  const regularRawResults = rawResults.filter((r) => !r.student.isSpecialStudent);
  const specialRawResults = rawResults.filter((r) => Boolean(r.student.isSpecialStudent));

  const withScores = regularRawResults.filter((r) => r.subjectsWithScores > 0);
  const totalPromoted = withScores.filter((r) => r.promoted).length;
  const totalRepeat = withScores.filter((r) => !r.promoted).length;
  const percentPromoted =
    withScores.length > 0 ? Math.round((totalPromoted / withScores.length) * 100) : 0;
  const avgs = withScores.map((r) => r.annualAverage);

  const regularStudentResults = [...regularRawResults].sort((a, b) => {
    if (a.position === 0 && b.position === 0) return a.fullName.localeCompare(b.fullName);
    if (a.position === 0) return 1;
    if (b.position === 0) return -1;
    return a.position - b.position || b.annualAverage - a.annualAverage;
  });
  const specialStudentResults = [...specialRawResults].sort((a, b) =>
    a.fullName.localeCompare(b.fullName)
  );

  return {
    schoolClass,
    session,
    termStatuses,
    generatedTerms,
    allThreeTermsGenerated,
    totalStudents: regularStudentsCount,
    specialStudentsCount: specialStudentResults.length,
    totalPromoted,
    totalRepeat,
    percentPromoted,
    classAnnualAverage:
      avgs.length > 0
        ? Math.round((avgs.reduce((a, b) => a + b, 0) / avgs.length) * 100) / 100
        : 0,
    maxAnnualAverage: avgs.length > 0 ? Math.max(...avgs) : 0,
    minAnnualAverage: avgs.length > 0 ? Math.min(...avgs) : 0,
    studentResults: [...regularStudentResults, ...specialStudentResults],
    regularStudentResults,
    specialStudentResults,
  };
}

export interface TranscriptTermRecord {
  session: string;
  term: TermName;
  classId: string;
  className: string;
  totalScore: number;
  obtainable: number;
  average: number;
  grade: string;
  remark: string;
  lines: {
    subjectId: string;
    name: string;
    caTotal: number;
    exam: number;
    total: number;
    grade: string;
    remark: string;
  }[];
}

export interface TranscriptSubjectCumulative {
  subjectId: string;
  subjectName: string;
  termsTaken: number;
  cumulativeTotal: number;
  obtainableTotal: number;
  cumulativeAverage: number;
  grade: string;
  remark: string;
}

export interface StudentTranscriptSummary {
  student: Student;
  termRecords: TranscriptTermRecord[];
  subjectCumulatives: TranscriptSubjectCumulative[];
  totalTermsCompleted: number;
  overallCumulativeScore: number;
  overallObtainableScore: number;
  overallCumulativeAverage: number;
  overallGrade: GradeRule;
}

export function computeStudentTranscript(
  db: PortalDatabase,
  student: Student
): StudentTranscriptSummary {
  const termsOrder: TermName[] = ['1st Term', '2nd Term', '3rd Term'];
  const sessionsSet = new Set<string>(db.schoolInfo.availableSessions);
  for (const gen of Object.values(db.generatedResults)) {
    if (gen.session) sessionsSet.add(gen.session);
  }
  const sessions = Array.from(sessionsSet).sort();

  const termRecords: TranscriptTermRecord[] = [];
  const subAgg: Record<
    string,
    { subjectName: string; total: number; count: number }
  > = {};

  const currentCls = db.classes.find((c) => c.id === student.classId);
  const currentGradeRules = getStudentGradeRules(
    db,
    currentCls?.group || 'PRIMARY',
    student
  );

  for (const sess of sessions) {
    for (const t of termsOrder) {
      // Find all generated classes for (sess, t) that have scores for this student
      const matchingSheets = Object.values(db.scoreSheets).filter((sheet) => {
        if (sheet.session !== sess || sheet.term !== t) return false;
        if (!isClassResultGenerated(db, sess, t, sheet.classId)) return false;
        const cls = db.classes.find((c) => c.id === sheet.classId);
        const comps =
          db.scoreSettings[cls?.group || 'PRIMARY'] || db.scoreSettings.PRIMARY;
        return hasScoreEntryValue(sheet.scores?.[student.id], comps);
      });

      if (matchingSheets.length === 0) continue;

      // Group by classId (normally one class per term)
      const byClass = new Map<string, typeof matchingSheets>();
      for (const sh of matchingSheets) {
        const list = byClass.get(sh.classId) || [];
        list.push(sh);
        byClass.set(sh.classId, list);
      }

      for (const [clsId, sheets] of byClass.entries()) {
        const cls = db.classes.find((c) => c.id === clsId);
        const group: ClassGroup = cls?.group || 'PRIMARY';
        const comps = db.scoreSettings[group] || db.scoreSettings.PRIMARY;
        const rules = getStudentGradeRules(db, group, student);

        const lines = sheets
          .map((sh) => {
            const sub = db.subjects.find((s) => s.id === sh.subjectId);
            const entry = sh.scores[student.id];
            const ca1 = Number(entry?.ca1 || 0);
            const ca2 = Number(entry?.ca2 || 0);
            const ca3 = Number(entry?.ca3 || 0);
            const exam = Number(entry?.exam || 0);
            const total = computeEntryTotal(entry, comps);
            const rule = lookupGrade(total, rules);
            const subName = sub?.name || sh.subjectId;

            if (!subAgg[sh.subjectId]) {
              subAgg[sh.subjectId] = { subjectName: subName, total: 0, count: 0 };
            }
            subAgg[sh.subjectId].total += total;
            subAgg[sh.subjectId].count += 1;

            return {
              subjectId: sh.subjectId,
              name: subName,
              caTotal: Math.round((ca1 + ca2 + ca3) * 100) / 100,
              exam,
              total,
              grade: rule.grade,
              remark: rule.remark,
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name));

        const totalScore = Math.round(lines.reduce((s, l) => s + l.total, 0) * 100) / 100;
        const obtainable = lines.length * 100;
        const average = lines.length > 0 ? Math.round((totalScore / lines.length) * 100) / 100 : 0;
        const overallTermRule = lookupGrade(average, rules);

        termRecords.push({
          session: sess,
          term: t,
          classId: clsId,
          className: cls?.name || clsId,
          totalScore,
          obtainable,
          average,
          grade: overallTermRule.grade,
          remark: overallTermRule.remark,
          lines,
        });
      }
    }
  }

  const subjectCumulatives: TranscriptSubjectCumulative[] = Object.entries(subAgg)
    .map(([subjectId, data]) => {
      const cumAvg = Math.round((data.total / data.count) * 100) / 100;
      const rule = lookupGrade(cumAvg, currentGradeRules);
      return {
        subjectId,
        subjectName: data.subjectName,
        termsTaken: data.count,
        cumulativeTotal: Math.round(data.total * 100) / 100,
        obtainableTotal: data.count * 100,
        cumulativeAverage: cumAvg,
        grade: rule.grade,
        remark: rule.remark,
      };
    })
    .sort((a, b) => a.subjectName.localeCompare(b.subjectName));

  const overallCumulativeScore =
    Math.round(termRecords.reduce((sum, r) => sum + r.totalScore, 0) * 100) / 100;
  const overallObtainableScore = termRecords.reduce((sum, r) => sum + r.obtainable, 0);
  const overallCumulativeAverage =
    termRecords.length > 0
      ? Math.round(
          (termRecords.reduce((sum, r) => sum + r.average, 0) / termRecords.length) * 100
        ) / 100
      : 0;
  const overallGrade = lookupGrade(overallCumulativeAverage, currentGradeRules);

  return {
    student,
    termRecords,
    subjectCumulatives,
    totalTermsCompleted: termRecords.length,
    overallCumulativeScore,
    overallObtainableScore,
    overallCumulativeAverage,
    overallGrade,
  };
}

