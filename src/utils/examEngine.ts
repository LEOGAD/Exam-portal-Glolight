import type {
  ClassGroup,
  GradeRule,
  PortalDatabase,
  SchoolClass,
  ScoreComponentConfig,
  Student,
  StudentScoreEntry,
  Subject,
  TermName,
} from '../types/portal.ts';

export function makeSheetKey(session: string, term: TermName, classId: string, subjectId: string): string {
  return `${session}__${term}__${classId}__${subjectId}`;
}

export function makeClassTermKey(session: string, term: TermName, classId: string): string {
  return `${session}__${term}__${classId}`;
}

export function makeStudentTermKey(session: string, term: TermName, studentId: string): string {
  return `${session}__${term}__${studentId}`;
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
  const gradeRules = db.gradeSettings[group] || db.gradeSettings.PRIMARY;

  const allClassStudents = db.students.filter(
    (s) => s.classId === classId && s.mode === 'Active'
  );

  const classStudents =
    subclassFilter === 'ALL'
      ? allClassStudents
      : allClassStudents.filter((s) => s.subclass === subclassFilter);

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
      Boolean(sheet?.scores?.[stu.id])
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
      if (entry) {
        const tot = computeEntryTotal(entry, components);
        totalsByStudent[stu.id] = tot;
        scoreValues.push(tot);
      }
    }

    const sortedVals = [...Object.entries(totalsByStudent)].sort((a, b) => b[1] - a[1]);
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
      const stats = subjectStatsMap[sub.id];
      const ca1 = entry ? Number(entry.ca1 || 0) : 0;
      const ca2 = entry ? Number(entry.ca2 || 0) : 0;
      const ca3 = entry ? Number(entry.ca3 || 0) : 0;
      const exam = entry ? Number(entry.exam || 0) : 0;
      const total = entry ? computeEntryTotal(entry, components) : 0;

      if (entry) {
        totalScore += total;
        subjectsWithScores++;
      }

      const rule = lookupGrade(total, gradeRules);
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
        grade: entry ? rule.grade : '-',
        remark: entry ? rule.remark : 'Not Entered',
        classAverage: stats?.avg ?? 0,
        highestScore: stats?.max ?? 0,
        lowestScore: stats?.min ?? 0,
        position: entry ? stats?.positions?.[stu.id] ?? 0 : 0,
      });
    }

    const denom = subjectsWithScores > 0 ? subjectsWithScores : offeredSubs.length || 1;
    const average = subjectsWithScores > 0 ? Math.round((totalScore / denom) * 100) / 100 : 0;
    const overallGrade = lookupGrade(average, gradeRules);
    const passed = subjectsWithScores > 0 && average >= schoolClass.promotionalAverage;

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

  // Rank students by average (excluding exempt students if flagged)
  const rankable = [...rawResults]
    .filter((r) => !r.student.resultSetting.exemptFromPosition && r.subjectsWithScores > 0)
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

  for (const [subKey, groupList] of Object.entries(bySubclass)) {
    if (subKey === '__CLASS__') {
      for (const item of groupList) {
        item.subclassPosition = item.position;
        item.subclassTotal = classStudents.length;
      }
    } else {
      const subRankable = groupList
        .filter((r) => !r.student.resultSetting.exemptFromPosition && r.subjectsWithScores > 0)
        .sort((a, b) => b.average - a.average || b.totalScore - a.totalScore);
      let sRank = 1;
      for (let i = 0; i < subRankable.length; i++) {
        if (i > 0 && subRankable[i].average < subRankable[i - 1].average) {
          sRank = i + 1;
        }
        subRankable[i].subclassPosition = sRank;
      }
      for (const item of groupList) {
        item.subclassTotal = groupList.length;
      }
    }
  }

  const withScores = rawResults.filter((r) => r.subjectsWithScores > 0);
  const totalPass = withScores.filter((r) => r.passed).length;
  const totalFail = withScores.filter((r) => !r.passed).length;
  const zeroCount = rawResults.filter((r) => r.subjectsWithScores === 0).length;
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

  return {
    schoolClass,
    totalStudents: classStudents.length,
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
    studentResults: rawResults.sort((a, b) => {
      if (a.position === 0 && b.position === 0) return a.fullName.localeCompare(b.fullName);
      if (a.position === 0) return 1;
      if (b.position === 0) return -1;
      return (
        a.position - b.position ||
        b.average - a.average ||
        b.totalScore - a.totalScore ||
        a.fullName.localeCompare(b.fullName)
      );
    }),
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
