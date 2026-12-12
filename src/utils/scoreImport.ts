import {
  PortalDatabase,
  SchoolClass,
  ScoreComponentConfig,
  Staff,
  Student,
  StudentScoreEntry,
  Subject,
  TermName,
} from '../types/portal';
import {
  computeEntryTotal,
  doesStudentOfferSubject,
  getStudentFullName,
  isClassResultGenerated,
  lookupGrade,
  makeSheetKey,
} from './examEngine';

export interface PreparedScorePhoto {
  id: string;
  name: string;
  previewUrl: string;
  mimeType: string;
  base64Data: string;
}

export interface ExtractedPhotoScoreEntry {
  id: string;
  regNo: string;
  studentName: string;
  className: string;
  subjectName: string;
  ca1?: number;
  ca2?: number;
  ca3?: number;
  exam?: number;
  note?: string;
  /** Optional explicit overrides if the teacher picks/corrects student or subject in review */
  overrideStudentId?: string;
  overrideSubjectId?: string;
  overrideClassId?: string;
}

export interface ResolvedPhotoScoreRow {
  entry: ExtractedPhotoScoreEntry;
  status: 'matched' | 'blocked' | 'unmatched' | 'empty';
  reason?: string;
  student?: Student;
  schoolClass?: SchoolClass;
  subject?: Subject;
  parsedPatch: Partial<StudentScoreEntry>;
  mergedEntry: StudentScoreEntry;
  total: number;
  grade: string;
  clampedNotes: string[];
}

function norm(val: unknown): string {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function normAlpha(val: unknown): string {
  return norm(val).replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}

export async function preparePhotoFromFile(file: File): Promise<PreparedScorePhoto> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
  return compressDataUrlForVision(dataUrl, file.name);
}

export async function compressDataUrlForVision(
  dataUrl: string,
  name = 'photo.jpg'
): Promise<PreparedScorePhoto> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode photo image.'));
    el.src = dataUrl;
  });

  const maxDim = 1600;
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    if (width >= height) {
      height = Math.round((height * maxDim) / width);
      width = maxDim;
    } else {
      width = Math.round((width * maxDim) / height);
      height = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable.');
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const jpegUrl = canvas.toDataURL('image/jpeg', 0.86);
  const base64Data = jpegUrl.split(',')[1] || '';

  return {
    id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    previewUrl: jpegUrl,
    mimeType: 'image/jpeg',
    base64Data,
  };
}

export async function extractScoresFromPhotosApi(params: {
  photos: PreparedScorePhoto[];
  className?: string;
  subjectName?: string;
  studentName?: string;
  regNo?: string;
  components: ScoreComponentConfig[];
  knownStudents: { serialNumber: string; fullName: string }[];
  knownSubjects: { name: string; shortForm: string }[];
}): Promise<{
  ok: boolean;
  detectedClass?: string | null;
  detectedSubject?: string | null;
  entries?: ExtractedPhotoScoreEntry[];
  error?: string;
}> {
  const res = await fetch('/api/scores/extract-from-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      images: params.photos.map((p) => ({
        mimeType: p.mimeType,
        data: p.base64Data,
      })),
      context: {
        className: params.className,
        subjectName: params.subjectName,
        studentName: params.studentName,
        regNo: params.regNo,
        components: params.components,
        knownStudents: params.knownStudents,
        knownSubjects: params.knownSubjects,
      },
    }),
  });

  interface ExtractApiResponse {
    ok?: boolean;
    error?: string;
    detectedClass?: string | null;
    detectedSubject?: string | null;
    entries?: {
      regNo?: string | null;
      studentName?: string | null;
      className?: string | null;
      subjectName?: string | null;
      ca1?: number | null;
      ca2?: number | null;
      ca3?: number | null;
      exam?: number | null;
      note?: string | null;
    }[];
  }

  const rawText = await res.text();
  let parsedData: ExtractApiResponse | null = null;
  if (rawText) {
    try {
      parsedData = JSON.parse(rawText) as ExtractApiResponse;
    } catch {
      parsedData = null;
    }
  }
  const data: ExtractApiResponse | null = parsedData;

  if (!data) {
    const trimmed = rawText.trim();
    const isNotFound =
      res.status === 404 ||
      trimmed.toLowerCase().includes('page could not be found') ||
      trimmed.toLowerCase().includes('cannot post') ||
      trimmed.startsWith('<');
    return {
      ok: false,
      error: isNotFound
        ? 'Photo score API (/api/scores/extract-from-image) was not found on this deployment. Push the latest update with the /api/scores/extract-from-image route and set PORTAL_GEMINI_KEY (or GEMINI_API_KEY) in your hosting Environment Variables.'
        : `Server returned a non-JSON response (HTTP ${res.status}): ${trimmed.slice(0, 140)}`,
    };
  }

  if (!res.ok || !data.ok) {
    return {
      ok: false,
      error: data.error || `Server returned ${res.status} while reading photo.`,
    };
  }

  const entries: ExtractedPhotoScoreEntry[] = (data.entries || []).map((raw, idx) => ({
    id: `ext-${Date.now()}-${idx}`,
    regNo: String(raw.regNo || '').trim(),
    studentName: String(raw.studentName || '').trim(),
    className: String(raw.className || data.detectedClass || '').trim(),
    subjectName: String(raw.subjectName || data.detectedSubject || '').trim(),
    ca1: typeof raw.ca1 === 'number' && Number.isFinite(raw.ca1) ? raw.ca1 : undefined,
    ca2: typeof raw.ca2 === 'number' && Number.isFinite(raw.ca2) ? raw.ca2 : undefined,
    ca3: typeof raw.ca3 === 'number' && Number.isFinite(raw.ca3) ? raw.ca3 : undefined,
    exam: typeof raw.exam === 'number' && Number.isFinite(raw.exam) ? raw.exam : undefined,
    note: raw.note || undefined,
  }));

  return {
    ok: true,
    detectedClass: data.detectedClass,
    detectedSubject: data.detectedSubject,
    entries,
  };
}

function getStudentNameVariants(s: Student): string[] {
  const parts = [s.lastName, s.firstName, s.otherName].filter((p) => p && p.trim());
  const full = normAlpha(parts.join(' '));
  const lastFirst = normAlpha([s.lastName, s.firstName].filter(Boolean).join(' '));
  const firstLast = normAlpha([s.firstName, s.lastName].filter(Boolean).join(' '));
  const firstOtherLast = normAlpha(
    [s.firstName, s.otherName, s.lastName].filter(Boolean).join(' ')
  );
  return Array.from(new Set([full, lastFirst, firstLast, firstOtherLast].filter(Boolean)));
}

function matchClass(db: PortalDatabase, rawClass: string): SchoolClass | undefined {
  const q = normAlpha(rawClass);
  if (!q) return undefined;
  const qCompact = q.replace(/\s+/g, '');
  return db.classes.find((c) => {
    const cname = normAlpha(c.name);
    const cid = normAlpha(c.id);
    return (
      cname === q ||
      cid === q ||
      cname.replace(/\s+/g, '') === qCompact ||
      cname.replace(/^jss\s*/, 'js').replace(/\s+/g, '') ===
        q.replace(/^jss\s*/, 'js').replace(/\s+/g, '') ||
      cname.replace(/^sss\s*/, 'ss').replace(/\s+/g, '') ===
        q.replace(/^sss\s*/, 'ss').replace(/\s+/g, '')
    );
  });
}

function matchSubject(
  db: PortalDatabase,
  rawSubject: string,
  cls?: SchoolClass
): Subject | undefined {
  const q = normAlpha(rawSubject);
  if (!q) return undefined;
  const qCompact = q.replace(/\s+/g, '');
  const pool = cls ? db.subjects.filter((s) => cls.subjectIds.includes(s.id)) : db.subjects;

  const exact = pool.find(
    (s) =>
      normAlpha(s.name) === q ||
      normAlpha(s.shortForm) === q ||
      normAlpha(s.id) === q ||
      normAlpha(s.name).replace(/\s+/g, '') === qCompact
  );
  if (exact) return exact;

  const partial = pool.filter(
    (s) => normAlpha(s.name).includes(q) || q.includes(normAlpha(s.name))
  );
  if (partial.length === 1) return partial[0];
  return undefined;
}

function matchStudentInScope(
  students: Student[],
  rawRegNo: string,
  rawName: string
): { student?: Student; error?: string } {
  const regQ = norm(rawRegNo);
  const nameQ = normAlpha(rawName);

  if (regQ) {
    const byReg = students.filter(
      (s) => norm(s.serialNumber) === regQ || norm(s.id) === regQ
    );
    if (byReg.length === 1) return { student: byReg[0] };
    if (byReg.length > 1) {
      return { error: `Multiple students share Reg No "${rawRegNo}"` };
    }
  }

  if (nameQ) {
    const byExactName = students.filter((s) => getStudentNameVariants(s).includes(nameQ));
    if (byExactName.length === 1) return { student: byExactName[0] };
    if (byExactName.length > 1) {
      return { error: `Multiple students named "${rawName}" — select student` };
    }

    const tokens = nameQ.split(' ').filter((t) => t.length >= 2);
    if (tokens.length >= 1) {
      const byTokens = students.filter((s) => {
        const full = normAlpha(getStudentFullName(s));
        return tokens.every((tok) => full.includes(tok));
      });
      if (byTokens.length === 1) return { student: byTokens[0] };
      if (byTokens.length > 1) {
        return { error: `Multiple matches for "${rawName}" — pick student` };
      }
    }
  }

  if (!regQ && !nameQ) {
    return { error: 'Select the student for this score' };
  }
  return {
    error: `Could not auto-match "${rawName || rawRegNo}" — pick student`,
  };
}

export function resolvePhotoScoreEntries(params: {
  db: PortalDatabase;
  session: string;
  term: TermName;
  isAdmin: boolean;
  currentStaff: Staff | null;
  entries: ExtractedPhotoScoreEntry[];
  fixedClassId?: string;
  fixedSubjectId?: string;
  fixedStudentId?: string;
}): ResolvedPhotoScoreRow[] {
  const {
    db,
    session,
    term,
    isAdmin,
    currentStaff,
    entries,
    fixedClassId,
    fixedSubjectId,
    fixedStudentId,
  } = params;

  const fixedStudent = fixedStudentId
    ? db.students.find((s) => s.id === fixedStudentId && s.mode === 'Active')
    : undefined;
  const effectiveFixedClassId = fixedClassId || fixedStudent?.classId || '';
  const fixedClass = effectiveFixedClassId
    ? db.classes.find((c) => c.id === effectiveFixedClassId)
    : undefined;

  const allowedClasses = isAdmin
    ? db.classes
    : currentStaff
      ? db.classes.filter(
          (c) =>
            db.classTeacherAllocations.some(
              (ct) => ct.classId === c.id && ct.staffId === currentStaff.id
            ) ||
            db.subjectAllocations.some(
              (sa) => sa.classId === c.id && sa.staffId === currentStaff.id
            )
        )
      : [];
  const allowedClassIds = new Set(allowedClasses.map((c) => c.id));

  return entries.map((entry): ResolvedPhotoScoreRow => {
    const hasAnyScore =
      entry.ca1 !== undefined ||
      entry.ca2 !== undefined ||
      entry.ca3 !== undefined ||
      entry.exam !== undefined;

    if (!hasAnyScore) {
      return {
        entry,
        status: 'empty',
        reason: 'No score numbers entered',
        parsedPatch: {},
        mergedEntry: { ca1: 0, ca2: 0, ca3: 0, exam: 0 },
        total: 0,
        grade: '-',
        clampedNotes: [],
      };
    }

    // 1. Resolve Class
    let resolvedClass: SchoolClass | undefined = entry.overrideClassId
      ? db.classes.find((c) => c.id === entry.overrideClassId)
      : fixedClass;

    if (!resolvedClass && entry.className) {
      resolvedClass = matchClass(db, entry.className);
    }

    // 2. Resolve Student
    let resolvedStudent: Student | undefined = entry.overrideStudentId
      ? db.students.find((s) => s.id === entry.overrideStudentId && s.mode === 'Active')
      : fixedStudent;

    if (!resolvedStudent) {
      const candidateStudents = db.students.filter((s) => {
        if (s.mode !== 'Active') return false;
        if (resolvedClass) {
          return (
            s.classId === resolvedClass.id ||
            s.classId === resolvedClass.name ||
            (s as unknown as { class?: string }).class === resolvedClass.name
          );
        }
        return isAdmin || allowedClassIds.has(s.classId);
      });

      const stuMatch = matchStudentInScope(candidateStudents, entry.regNo, entry.studentName);
      if (!stuMatch.student) {
        return {
          entry,
          status: 'unmatched',
          reason: stuMatch.error || 'Student not matched',
          schoolClass: resolvedClass,
          parsedPatch: {},
          mergedEntry: { ca1: 0, ca2: 0, ca3: 0, exam: 0 },
          total: 0,
          grade: '-',
          clampedNotes: [],
        };
      }
      resolvedStudent = stuMatch.student;
    }

    if (!resolvedClass) {
      resolvedClass = db.classes.find(
        (c) =>
          c.id === resolvedStudent!.classId ||
          c.name === resolvedStudent!.classId ||
          c.name === (resolvedStudent as unknown as { class?: string }).class
      );
    }

    if (!resolvedClass) {
      return {
        entry,
        status: 'unmatched',
        reason: 'Student class not found',
        student: resolvedStudent,
        parsedPatch: {},
        mergedEntry: { ca1: 0, ca2: 0, ca3: 0, exam: 0 },
        total: 0,
        grade: '-',
        clampedNotes: [],
      };
    }

    if (!isAdmin && !allowedClassIds.has(resolvedClass.id)) {
      return {
        entry,
        status: 'blocked',
        reason: `Not assigned to ${resolvedClass.name}`,
        student: resolvedStudent,
        schoolClass: resolvedClass,
        parsedPatch: {},
        mergedEntry: { ca1: 0, ca2: 0, ca3: 0, exam: 0 },
        total: 0,
        grade: '-',
        clampedNotes: [],
      };
    }

    // 3. Resolve Subject
    const resolvedSubject = entry.overrideSubjectId
      ? db.subjects.find((s) => s.id === entry.overrideSubjectId)
      : fixedSubjectId
        ? db.subjects.find((s) => s.id === fixedSubjectId)
        : entry.subjectName
          ? matchSubject(db, entry.subjectName, resolvedClass)
          : undefined;

    if (!resolvedSubject) {
      return {
        entry,
        status: 'unmatched',
        reason: entry.subjectName
          ? `Subject "${entry.subjectName}" not in ${resolvedClass.name} — pick subject`
          : 'Pick subject for this row',
        student: resolvedStudent,
        schoolClass: resolvedClass,
        parsedPatch: {},
        mergedEntry: { ca1: 0, ca2: 0, ca3: 0, exam: 0 },
        total: 0,
        grade: '-',
        clampedNotes: [],
      };
    }

    if (!doesStudentOfferSubject(resolvedStudent, resolvedClass, resolvedSubject.id)) {
      return {
        entry,
        status: 'blocked',
        reason: `${getStudentFullName(resolvedStudent)} does not offer ${resolvedSubject.name}`,
        student: resolvedStudent,
        schoolClass: resolvedClass,
        subject: resolvedSubject,
        parsedPatch: {},
        mergedEntry: { ca1: 0, ca2: 0, ca3: 0, exam: 0 },
        total: 0,
        grade: '-',
        clampedNotes: [],
      };
    }

    if (!isAdmin) {
      if (db.staffSettings.scoreEntryLocked) {
        return {
          entry,
          status: 'blocked',
          reason: 'Score entry is locked by Admin',
          student: resolvedStudent,
          schoolClass: resolvedClass,
          subject: resolvedSubject,
          parsedPatch: {},
          mergedEntry: { ca1: 0, ca2: 0, ca3: 0, exam: 0 },
          total: 0,
          grade: '-',
          clampedNotes: [],
        };
      }
      const isClassTeacher = Boolean(
        currentStaff &&
          db.classTeacherAllocations.some(
            (ct) => ct.classId === resolvedClass!.id && ct.staffId === currentStaff.id
          )
      );
      const alloc = db.subjectAllocations.find(
        (a) => a.classId === resolvedClass!.id && a.subjectId === resolvedSubject.id
      );
      const isSubjectTeacher = Boolean(currentStaff && alloc?.staffId === currentStaff.id);
      if (!isClassTeacher && !isSubjectTeacher) {
        return {
          entry,
          status: 'blocked',
          reason: `Not assigned to ${resolvedClass.name} · ${resolvedSubject.name}`,
          student: resolvedStudent,
          schoolClass: resolvedClass,
          subject: resolvedSubject,
          parsedPatch: {},
          mergedEntry: { ca1: 0, ca2: 0, ca3: 0, exam: 0 },
          total: 0,
          grade: '-',
          clampedNotes: [],
        };
      }
    }

    if (isClassResultGenerated(db, session, term, resolvedClass.id)) {
      return {
        entry,
        status: 'blocked',
        reason: `${resolvedClass.name} result is generated (Locked)`,
        student: resolvedStudent,
        schoolClass: resolvedClass,
        subject: resolvedSubject,
        parsedPatch: {},
        mergedEntry: { ca1: 0, ca2: 0, ca3: 0, exam: 0 },
        total: 0,
        grade: '-',
        clampedNotes: [],
      };
    }

    const sheetKey = makeSheetKey(session, term, resolvedClass.id, resolvedSubject.id);
    const sheet = db.scoreSheets[sheetKey];
    if (
      !isAdmin &&
      sheet?.status === 'Submitted' &&
      !db.staffSettings.allowStaffEditSubmittedScores
    ) {
      return {
        entry,
        status: 'blocked',
        reason: `${resolvedClass.name} · ${resolvedSubject.name} already Submitted`,
        student: resolvedStudent,
        schoolClass: resolvedClass,
        subject: resolvedSubject,
        parsedPatch: {},
        mergedEntry: { ca1: 0, ca2: 0, ca3: 0, exam: 0 },
        total: 0,
        grade: '-',
        clampedNotes: [],
      };
    }

    const comps = db.scoreSettings[resolvedClass.group] || db.scoreSettings.PRIMARY;
    const compMap = new Map(comps.map((c) => [c.key, c]));
    const existingEntry = sheet?.scores?.[resolvedStudent.id] || {
      ca1: 0,
      ca2: 0,
      ca3: 0,
      exam: 0,
    };

    const parsedPatch: Partial<StudentScoreEntry> = {};
    const clampedNotes: string[] = [];

    const applyField = (key: 'ca1' | 'ca2' | 'ca3' | 'exam', val: number | undefined) => {
      if (val === undefined) return;
      const cfg = compMap.get(key);
      if (!cfg || !cfg.enabled) return;
      const clamped = Math.min(cfg.max, Math.max(0, val));
      if (clamped !== val) {
        clampedNotes.push(`${cfg.label} clamped ${val}→${clamped}`);
      }
      parsedPatch[key] = clamped;
    };

    applyField('ca1', entry.ca1);
    applyField('ca2', entry.ca2);
    applyField('ca3', entry.ca3);
    applyField('exam', entry.exam);

    const mergedEntry: StudentScoreEntry = {
      ca1: parsedPatch.ca1 !== undefined ? parsedPatch.ca1 : existingEntry.ca1,
      ca2: parsedPatch.ca2 !== undefined ? parsedPatch.ca2 : existingEntry.ca2,
      ca3: parsedPatch.ca3 !== undefined ? parsedPatch.ca3 : existingEntry.ca3,
      exam: parsedPatch.exam !== undefined ? parsedPatch.exam : existingEntry.exam,
    };

    const total = computeEntryTotal(mergedEntry, comps);
    const rules = db.gradeSettings[resolvedClass.group] || db.gradeSettings.PRIMARY;
    const gradeRule = lookupGrade(total, rules);

    return {
      entry,
      status: 'matched',
      student: resolvedStudent,
      schoolClass: resolvedClass,
      subject: resolvedSubject,
      parsedPatch,
      mergedEntry,
      total,
      grade: gradeRule.grade,
      clampedNotes,
    };
  });
}
