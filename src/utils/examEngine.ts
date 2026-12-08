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
  return Math.round(sum * 10) / 10;
}

export function lookupGrade(score: number, rules: GradeRule[]): GradeRule {
  const rounded = Math.round(score);
  const found = rules.find((r) => rounded >= r.min && rounded <= r.max);
  return (
    found ||
    rules[rules.length - 1] || {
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
  passed: boolean;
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
  isGenerated: boolean;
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

  const classStudents = db.students.filter(
    (s) =>
      s.classId === classId &&
      s.mode === 'Active' &&
      (subclassFilter === 'ALL' || s.subclass === subclassFilter)
  );

  const classSubjects: Subject[] = schoolClass.subjectIds
    .map((id) => db.subjects.find((sub) => sub.id === id))
    .filter((s): s is Subject => Boolean(s));

  // Precompute per-subject stats across the class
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

  for (const sub of classSubjects) {
    const key = makeSheetKey(session, term, classId, sub.id);
    const sheet = db.scoreSheets[key];
    const totalsByStudent: Record<string, number> = {};
    const scoreValues: number[] = [];

    if (sheet && sheet.status === 'Submitted') {
      completedSubjects++;
    }

    for (const stu of classStudents) {
      const offersSub = stu.subjectIds.length === 0 || stu.subjectIds.includes(sub.id);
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
        ? Math.round((scoreValues.reduce((a, b) => a + b, 0) / scoreValues.length) * 10) / 10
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

  // Build per-student results
  const rawResults: ComputedStudentResult[] = classStudents.map((stu) => {
    const offeredSubs = classSubjects.filter(
      (sub) => stu.subjectIds.length === 0 || stu.subjectIds.includes(sub.id)
    );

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
        caTotal: Math.round((ca1 + ca2 + ca3) * 10) / 10,
        exam,
        total,
        grade: entry ? rule.grade : '-',
        remark: entry ? rule.remark : 'NOT ENTERED',
        classAverage: stats?.avg ?? 0,
        highestScore: stats?.max ?? 0,
        lowestScore: stats?.min ?? 0,
        position: entry ? stats?.positions?.[stu.id] ?? 0 : 0,
      });
    }

    const denom = subjectsWithScores > 0 ? subjectsWithScores : offeredSubs.length || 1;
    const average = subjectsWithScores > 0 ? Math.round((totalScore / denom) * 10) / 10 : 0;
    const overallGrade = lookupGrade(average, gradeRules);
    const passed = subjectsWithScores > 0 && average >= schoolClass.promotionalAverage;

    return {
      student: stu,
      fullName: getStudentFullName(stu),
      subjectLines,
      subjectsOffered: offeredSubs.length,
      subjectsWithScores,
      totalScore: Math.round(totalScore * 10) / 10,
      average,
      overallGrade,
      position: 0,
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
      ? Math.round((averages.reduce((a, b) => a + b, 0) / averages.length) * 10) / 10
      : 0;

  const hasAttendance = classStudents.some((stu) => {
    const b = db.behaviours[makeStudentTermKey(session, term, stu.id)];
    return Boolean(b && b.daysOpened > 0);
  });

  const genKey = makeClassTermKey(session, term, classId);
  const isGenerated = db.generatedResults[genKey]?.status === 'Ready';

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
    isGenerated,
    studentResults: rawResults.sort((a, b) => {
      if (a.position === 0 && b.position === 0) return a.fullName.localeCompare(b.fullName);
      if (a.position === 0) return 1;
      if (b.position === 0) return -1;
      return a.position - b.position;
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
