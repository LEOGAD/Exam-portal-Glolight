import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { INITIAL_PORTAL_DATA } from '../data/seedData';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db as firestore,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AdmissionInquiry,
  CbtAssessment,
  ClassTeacherAllocation,
  GeneratedClassResult,
  Parent,
  PortalDatabase,
  PortalNotification,
  PortalPost,
  SchoolClass,
  SmsLog,
  Staff,
  Student,
  StudentBehaviourRecord,
  StudentRemarkRecord,
  Subject,
  SubjectAllocation,
  SubjectScoreSheet,
  ExtraScoreSheet,
} from '../types/portal';

export interface AdminUserRecord {
  uid: string;
  email: string;
  label: string;
}

export interface StaffAccessRecord {
  id: string;
  staffId: string;
  staffCode: string;
  fullName: string;
  username: string;
  email: string;
  status: 'ACADEMIC STAFF' | 'NON-ACADEMIC STAFF';
  group: Staff['group'];
  mode: 'Active' | 'Inactive';
}

const VALID_DOC_ID_RE = /^[a-zA-Z0-9_-]+$/;

export function toFirestoreDocId(rawKey: string): string {
  const sanitized = rawKey.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  if (!sanitized) return 'doc_default';
  return sanitized.slice(0, 128);
}

function clampStr(value: unknown, maxLen: number, fallback = ''): string {
  const str = typeof value === 'string' ? value : fallback;
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

function clampNonEmpty(value: unknown, maxLen: number, fallback: string): string {
  const str = clampStr(value, maxLen).trim();
  return str.length > 0 ? str : fallback;
}

function clampInt(value: unknown, min: number, max: number, fallback = 0): number {
  const num = Math.round(Number(value));
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function clampNum(value: unknown, min: number, max: number, fallback = 0): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function clampId(value: unknown, fallback: string): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (raw && raw.length <= 128 && VALID_DOC_ID_RE.test(raw)) return raw;
  return toFirestoreDocId(raw || fallback);
}

function clampStringList(arr: unknown, maxItems: number, maxItemLen = 128): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((v): v is string => typeof v === 'string')
    .slice(0, maxItems)
    .map((v) => v.slice(0, maxItemLen));
}

function clampScoreMap(
  scores: Record<string, SubjectScoreSheet['scores'][string]> | undefined
): Record<string, SubjectScoreSheet['scores'][string]> {
  const out: Record<string, SubjectScoreSheet['scores'][string]> = {};
  if (!scores || typeof scores !== 'object') return out;
  for (const [sid, entry] of Object.entries(scores).slice(0, 300)) {
    if (!entry) continue;
    out[sid] = {
      ca1: Number(entry.ca1) || 0,
      ca2: Number(entry.ca2) || 0,
      ca3: Number(entry.ca3) || 0,
      exam: Number(entry.exam) || 0,
    };
  }
  return out;
}

function clampExtraScoreMap(
  scores: Record<string, number> | undefined
): Record<string, number> {
  const out: Record<string, number> = {};
  if (!scores || typeof scores !== 'object') return out;
  for (const [sid, val] of Object.entries(scores).slice(0, 300)) {
    out[sid] = Number(val) || 0;
  }
  return out;
}

function stripSyncedAt<T extends Record<string, unknown>>(raw: T): Omit<T, 'syncedAt'> {
  const { syncedAt: _ignored, ...rest } = raw;
  return rest;
}

// Payload Builders (strictly synchronized with firebase-blueprint.json & firestore.rules)
function toProfilePayload(db: PortalDatabase) {
  const si = db.schoolInfo;
  return {
    adminUsername: clampNonEmpty(db.adminUsername, 80, 'admin'),
    adminPassword: clampNonEmpty(db.adminPassword, 120, 'admin123'),
    smsUnits: clampInt(db.smsUnits, 0, 10000000, 0),
    name: clampNonEmpty(si.name, 200, INITIAL_PORTAL_DATA.schoolInfo.name),
    address: clampStr(si.address, 400),
    motto: clampStr(si.motto, 200),
    phone: clampStr(si.phone, 40),
    email: clampStr(si.email, 160),
    branchName: clampStr(si.branchName, 160),
    activeSession: clampNonEmpty(si.activeSession, 32, '2026/2027'),
    activeTerm: si.activeTerm || '1st Term',
    availableSessions: clampStringList(si.availableSessions, 30, 32),
    nextTermBegins: clampStr(si.nextTermBegins, 32),
    publishDeadline: clampStr(si.publishDeadline, 32),
    resumptionNote: clampStr(si.resumptionNote, 1000),
    logoUrl: clampStr(si.logoUrl || '', 150000),
    stampUrl: clampStr(si.stampUrl || '', 150000),
    syncedAt: serverTimestamp(),
  };
}

function toSchoolPublicInfoPayload(db: PortalDatabase) {
  const si = db.schoolInfo;
  return {
    name: clampNonEmpty(si.name, 200, INITIAL_PORTAL_DATA.schoolInfo.name),
    address: clampStr(si.address, 400),
    motto: clampStr(si.motto, 200),
    phone: clampStr(si.phone, 40),
    email: clampStr(si.email, 160),
    branchName: clampStr(si.branchName, 160),
    activeSession: clampNonEmpty(si.activeSession, 32, '2026/2027'),
    activeTerm: si.activeTerm || '1st Term',
    availableSessions: clampStringList(si.availableSessions, 30, 32),
    nextTermBegins: clampStr(si.nextTermBegins, 32),
    publishDeadline: clampStr(si.publishDeadline, 32),
    resumptionNote: clampStr(si.resumptionNote, 1000),
    logoUrl: clampStr(si.logoUrl || '', 150000),
    stampUrl: clampStr(si.stampUrl || '', 150000),
    syncedAt: serverTimestamp(),
  };
}

function toAcademicPayload(db: PortalDatabase) {
  return {
    scoreSettings: db.scoreSettings,
    gradeSettings: db.gradeSettings,
    staffSettings: db.staffSettings,
    headSettings: db.headSettings,
    syncedAt: serverTimestamp(),
  };
}

function toClassPayload(c: SchoolClass) {
  const id = clampId(c.id, `cls-${Date.now()}`);
  return {
    id,
    name: clampNonEmpty(c.name, 80, 'CLASS'),
    group: c.group,
    promotionalAverage: clampNum(c.promotionalAverage, 0, 100, 50),
    enabledTerms: clampStringList(c.enabledTerms, 3, 16),
    subclasses: clampStringList(c.subclasses, 30, 40),
    subjectIds: clampStringList(c.subjectIds, 100, 128),
    syncedAt: serverTimestamp(),
  };
}

function toSubjectPayload(s: Subject) {
  const id = clampId(s.id, `sub-${Date.now()}`);
  return {
    id,
    name: clampNonEmpty(s.name, 120, 'SUBJECT'),
    shortForm: clampNonEmpty(s.shortForm, 32, 'SUB'),
    group: s.group,
    syncedAt: serverTimestamp(),
  };
}

function toStudentPayload(s: Student) {
  const id = clampId(s.id, `stu-${Date.now()}`);
  return {
    id,
    serialNumber: clampNonEmpty(s.serialNumber, 48, id),
    lastName: clampNonEmpty(s.lastName, 80, 'STUDENT'),
    firstName: clampNonEmpty(s.firstName, 80, 'NAME'),
    otherName: clampStr(s.otherName, 80),
    classId: clampId(s.classId, 'cls-default'),
    subclass: clampStr(s.subclass || 'NONE', 40),
    email: clampStr(s.email, 160),
    gender: s.gender === 'FEMALE' ? 'FEMALE' : 'MALE',
    religion: s.religion || 'CHRISTIANITY',
    dateOfBirth: clampStr(s.dateOfBirth, 32),
    type: s.type === 'OLD' ? 'OLD' : 'NEW',
    passportUrl: clampStr(s.passportUrl || '', 150000),
    medicalInfo: clampStr(s.medicalInfo, 500),
    parentId: s.parentId ? clampId(s.parentId, '') : null,
    subjectIds: clampStringList(s.subjectIds, 100, 128),
    excludedSubjectIds: clampStringList(s.excludedSubjectIds || [], 100, 128),
    mode: s.mode === 'Suspended' ? 'Suspended' : 'Active',
    resultSetting: s.resultSetting || {
      exemptFromPosition: false,
      holdResult: false,
      specialNote: '',
    },
    admittedAt: clampStr(s.admittedAt, 32),
    syncedAt: serverTimestamp(),
  };
}

function toStudentRosterPayload(s: Student) {
  const id = clampId(s.id, `stu-${Date.now()}`);
  return {
    id,
    serialNumber: clampNonEmpty(s.serialNumber, 48, id),
    lastName: clampNonEmpty(s.lastName, 80, 'STUDENT'),
    firstName: clampNonEmpty(s.firstName, 80, 'NAME'),
    otherName: clampStr(s.otherName, 80),
    classId: clampId(s.classId, 'cls-default'),
    subclass: clampStr(s.subclass || 'NONE', 40),
    gender: s.gender === 'FEMALE' ? 'FEMALE' : 'MALE',
    type: s.type === 'OLD' ? 'OLD' : 'NEW',
    subjectIds: clampStringList(s.subjectIds, 100, 128),
    excludedSubjectIds: clampStringList(s.excludedSubjectIds || [], 100, 128),
    mode: s.mode === 'Suspended' ? 'Suspended' : 'Active',
    resultSetting: s.resultSetting || {
      exemptFromPosition: false,
      holdResult: false,
      specialNote: '',
    },
    admittedAt: clampStr(s.admittedAt, 32),
    syncedAt: serverTimestamp(),
  };
}

function toParentPayload(p: Parent) {
  const id = clampId(p.id, `par-${Date.now()}`);
  return {
    id,
    title: clampStr(p.title, 32),
    fullName: clampNonEmpty(p.fullName, 140, 'PARENT'),
    relationship: p.relationship || 'Guardian',
    phone: clampStr(p.phone, 40),
    email: clampStr(p.email, 160),
    occupation: clampStr(p.occupation, 120),
    address: clampStr(p.address, 300),
    portalPin: clampStr(p.portalPin, 32),
    mode: p.mode === 'Inactive' ? 'Inactive' : 'Active',
    syncedAt: serverTimestamp(),
  };
}

function toStaffPayload(s: Staff) {
  const id = clampId(s.id, `stf-${Date.now()}`);
  return {
    id,
    staffCode: clampNonEmpty(s.staffCode, 48, id),
    fullName: clampNonEmpty(s.fullName, 140, 'STAFF'),
    username: clampNonEmpty(s.username, 80, id),
    password: clampStr(s.password || '', 120),
    passwordHash: clampStr(s.passwordHash || '', 128),
    email: clampStr(s.email, 160),
    phone: clampStr(s.phone, 40),
    status: s.status || 'ACADEMIC STAFF',
    group: s.group || 'BOTH',
    gender: s.gender === 'FEMALE' ? 'FEMALE' : 'MALE',
    dateOfBirth: clampStr(s.dateOfBirth, 32),
    qualification: clampStr(s.qualification, 160),
    mode: s.mode === 'Inactive' ? 'Inactive' : 'Active',
    employedAt: clampStr(s.employedAt, 32),
    syncedAt: serverTimestamp(),
  };
}

function toStaffAccessPayload(s: Staff) {
  const id = clampId(s.id, `stf-${Date.now()}`);
  return {
    id,
    staffId: id,
    staffCode: clampNonEmpty(s.staffCode, 48, id),
    fullName: clampNonEmpty(s.fullName, 140, 'STAFF'),
    username: clampNonEmpty(s.username, 80, id),
    email: clampStr((s.email || '').trim().toLowerCase(), 160),
    status: s.status === 'NON-ACADEMIC STAFF' ? 'NON-ACADEMIC STAFF' : 'ACADEMIC STAFF',
    group: s.group || 'BOTH',
    mode: s.mode === 'Inactive' ? 'Inactive' : 'Active',
    syncedAt: serverTimestamp(),
  };
}

function toSubjectAllocationPayload(a: SubjectAllocation) {
  return {
    id: clampId(a.id, `alloc-${Date.now()}`),
    classId: clampId(a.classId, ''),
    subjectId: clampId(a.subjectId, ''),
    staffId: clampId(a.staffId, ''),
    syncedAt: serverTimestamp(),
  };
}

function toClassTeacherAllocationPayload(a: ClassTeacherAllocation) {
  return {
    id: clampId(a.id, `ct-${Date.now()}`),
    classId: clampId(a.classId, ''),
    subclass: clampNonEmpty(a.subclass, 40, 'NONE'),
    staffId: clampId(a.staffId, ''),
    syncedAt: serverTimestamp(),
  };
}

function toScoreSheetPayload(sheet: SubjectScoreSheet) {
  return {
    key: clampNonEmpty(sheet.key, 200, 'sheet'),
    session: clampNonEmpty(sheet.session, 32, '2026/2027'),
    term: sheet.term,
    classId: clampId(sheet.classId, ''),
    subjectId: clampId(sheet.subjectId, ''),
    status: sheet.status || 'Draft',
    updatedBy: clampStr(sheet.updatedBy, 140),
    updatedAt: clampStr(sheet.updatedAt, 48),
    scores: clampScoreMap(sheet.scores),
    syncedAt: serverTimestamp(),
  };
}

function toExtraSheetPayload(sheet: ExtraScoreSheet) {
  return {
    key: clampNonEmpty(sheet.key, 200, 'extra'),
    session: clampNonEmpty(sheet.session, 32, '2026/2027'),
    term: sheet.term,
    classId: clampId(sheet.classId, ''),
    subjectId: clampId(sheet.subjectId, ''),
    title: clampStr(sheet.title, 120),
    maxScore: clampNum(sheet.maxScore, 0, 100, 10),
    scores: clampExtraScoreMap(sheet.scores),
    updatedAt: clampStr(sheet.updatedAt, 48),
    syncedAt: serverTimestamp(),
  };
}

function toBehaviourPayload(b: StudentBehaviourRecord) {
  const payload: Record<string, unknown> = {
    key: clampNonEmpty(b.key, 200, 'beh'),
    daysOpened: clampInt(b.daysOpened, 0, 366, 0),
    daysPresent: clampInt(b.daysPresent, 0, 366, 0),
    affective: b.affective || {},
    psychomotor: b.psychomotor || {},
    syncedAt: serverTimestamp(),
  };
  if (b.traits) {
    payload.traits = b.traits;
  }
  return payload;
}

function toRemarkPayload(r: StudentRemarkRecord) {
  return {
    key: clampNonEmpty(r.key, 200, 'rem'),
    classTeacherRemark: clampStr(r.classTeacherRemark, 600),
    headTeacherRemark: clampStr(r.headTeacherRemark, 600),
    syncedAt: serverTimestamp(),
  };
}

function toGeneratedResultPayload(g: GeneratedClassResult) {
  return {
    key: clampNonEmpty(g.key, 200, 'gen'),
    session: clampNonEmpty(g.session, 32, '2026/2027'),
    term: g.term,
    classId: clampId(g.classId, ''),
    status: g.status === 'Ready' ? 'Ready' : 'Not Ready',
    generatedAt: clampStr(g.generatedAt, 48),
    generatedBy: clampStr(g.generatedBy, 140),
    syncedAt: serverTimestamp(),
  };
}

function toPostPayload(p: PortalPost) {
  return {
    id: clampId(p.id, `post-${Date.now()}`),
    title: clampNonEmpty(p.title, 200, 'Notice'),
    body: clampNonEmpty(p.body, 4000, '-'),
    audience: p.audience || 'All',
    author: clampStr(p.author, 140),
    createdAt: clampStr(p.createdAt, 48),
    likes: clampInt(p.likes, 0, 10000000, 0),
    syncedAt: serverTimestamp(),
  };
}

function toSmsLogPayload(l: SmsLog) {
  return {
    id: clampId(l.id, `sms-${Date.now()}`),
    recipientGroup: clampStr(l.recipientGroup, 140),
    recipientCount: clampInt(l.recipientCount, 0, 100000, 0),
    message: clampStr(l.message, 640),
    unitsUsed: clampInt(l.unitsUsed, 0, 1000000, 0),
    sentAt: clampStr(l.sentAt, 48),
    syncedAt: serverTimestamp(),
  };
}

function toAdmissionInquiryPayload(a: AdmissionInquiry) {
  return {
    id: clampId(a.id, `adm-${Date.now()}`),
    applicantName: clampNonEmpty(a.applicantName, 140, 'APPLICANT'),
    desiredClassId: clampId(a.desiredClassId, ''),
    gender: a.gender === 'FEMALE' ? 'FEMALE' : 'MALE',
    dateOfBirth: clampStr(a.dateOfBirth, 32),
    parentName: clampStr(a.parentName, 140),
    parentPhone: clampStr(a.parentPhone, 40),
    parentEmail: clampStr(a.parentEmail, 160),
    status: a.status || 'Pending',
    submittedAt: clampStr(a.submittedAt, 32),
    syncedAt: serverTimestamp(),
  };
}

function toCbtPayload(c: CbtAssessment) {
  return {
    id: clampId(c.id, `cbt-${Date.now()}`),
    title: clampNonEmpty(c.title, 200, 'Assessment'),
    classId: clampId(c.classId, ''),
    subjectId: clampId(c.subjectId, ''),
    durationMinutes: clampInt(c.durationMinutes, 1, 600, 30),
    status: c.status === 'Published' ? 'Published' : 'Draft',
    questions: Array.isArray(c.questions) ? c.questions.slice(0, 200) : [],
    syncedAt: serverTimestamp(),
  };
}

function toNotificationPayload(n: PortalNotification) {
  return {
    id: clampId(n.id, `notif-${Date.now()}`),
    title: clampNonEmpty(n.title, 200, 'Notification'),
    detail: clampStr(n.detail, 600),
    time: clampStr(n.time, 48),
    read: Boolean(n.read),
    targetPage: clampStr(n.targetPage || '', 64),
    syncedAt: serverTimestamp(),
  };
}

export async function checkIsAuthorizedAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) return true;
  const adminDocPath = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(firestore, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, adminDocPath);
  }
}

export async function listAuthorizedAdmins(): Promise<AdminUserRecord[]> {
  try {
    const snap = await getDocs(query(collection(firestore, 'admins'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data() as Partial<AdminUserRecord>;
      return {
        uid: data.uid || d.id,
        email: data.email || '',
        label: data.label || 'Administrator',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function addAuthorizedAdmin(
  uid: string,
  email: string,
  label: string
): Promise<void> {
  const cleanUid = clampId(uid, '');
  if (!cleanUid) throw new Error('Invalid Firebase UID.');
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(firestore, 'admins', cleanUid), {
      uid: cleanUid,
      email: clampNonEmpty(email, 160, 'admin@school.edu'),
      label: clampNonEmpty(label, 120, 'Co-Administrator'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeAuthorizedAdmin(uid: string): Promise<void> {
  const cleanUid = clampId(uid, '');
  const path = `admins/${cleanUid}`;
  try {
    await deleteDoc(doc(firestore, 'admins', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function fetchCollection<T>(colName: string, maxDocs = 500): Promise<T[]> {
  try {
    const snap = await getDocs(query(collection(firestore, colName), limit(maxDocs)));
    return snap.docs.map((d) => stripSyncedAt(d.data() as Record<string, unknown>) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function loadPortalFromFirestore(): Promise<{
  exists: boolean;
  db: PortalDatabase | null;
  needsDirectoryBackfill?: boolean;
}> {
  let profileDocData: Record<string, unknown> | null = null;
  let publicInfoDocData: Record<string, unknown> | null = null;
  let academicDocData: Record<string, unknown> | null = null;

  try {
    const configSnap = await getDocs(query(collection(firestore, 'schoolConfig'), limit(10)));
    for (const d of configSnap.docs) {
      if (d.id === 'profile') profileDocData = stripSyncedAt(d.data() as Record<string, unknown>);
      if (d.id === 'publicInfo') {
        publicInfoDocData = stripSyncedAt(d.data() as Record<string, unknown>);
      }
      if (d.id === 'academic') academicDocData = stripSyncedAt(d.data() as Record<string, unknown>);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'schoolConfig');
  }

  const [
    classes,
    subjects,
    students,
    parents,
    staff,
    staffAccessList,
    studentRosterSample,
    subjectAllocations,
    classTeacherAllocations,
    scoreSheetList,
    extraSheetList,
    behaviourList,
    remarkList,
    generatedResultList,
    posts,
    smsLogs,
    admissionInquiries,
    cbtAssessments,
    notifications,
  ] = await Promise.all([
    fetchCollection<SchoolClass>('classes', 200),
    fetchCollection<Subject>('subjects', 300),
    fetchCollection<Student>('students', 1000),
    fetchCollection<Parent>('parents', 1000),
    fetchCollection<Staff>('staff', 300),
    fetchCollection<StaffAccessRecord>('staffAccess', 300),
    fetchCollection<Student>('studentRosters', 1),
    fetchCollection<SubjectAllocation>('subjectAllocations', 500),
    fetchCollection<ClassTeacherAllocation>('classTeacherAllocations', 300),
    fetchCollection<SubjectScoreSheet>('scoreSheets', 1000),
    fetchCollection<ExtraScoreSheet>('extraSheets', 500),
    fetchCollection<StudentBehaviourRecord>('behaviours', 1000),
    fetchCollection<StudentRemarkRecord>('remarks', 1000),
    fetchCollection<GeneratedClassResult>('generatedResults', 300),
    fetchCollection<PortalPost>('posts', 200),
    fetchCollection<SmsLog>('smsLogs', 200),
    fetchCollection<AdmissionInquiry>('admissionInquiries', 300),
    fetchCollection<CbtAssessment>('cbtAssessments', 200),
    fetchCollection<PortalNotification>('notifications', 200),
  ]);

  const hasAnyDocs =
    Boolean(profileDocData) ||
    Boolean(academicDocData) ||
    classes.length > 0 ||
    subjects.length > 0 ||
    students.length > 0 ||
    staff.length > 0 ||
    parents.length > 0;

  if (!hasAnyDocs) {
    return { exists: false, db: null };
  }

  const toRecord = <T extends { key: string }>(items: T[]): Record<string, T> => {
    const out: Record<string, T> = {};
    for (const item of items) {
      if (item.key) out[item.key] = item;
    }
    return out;
  };

  const p = profileDocData || {};
  const a = academicDocData || {};

  const assembled: PortalDatabase = {
    ...INITIAL_PORTAL_DATA,
    adminUsername:
      typeof p.adminUsername === 'string' && p.adminUsername
        ? p.adminUsername
        : INITIAL_PORTAL_DATA.adminUsername,
    adminPassword:
      typeof p.adminPassword === 'string' && p.adminPassword
        ? p.adminPassword
        : INITIAL_PORTAL_DATA.adminPassword,
    smsUnits:
      typeof p.smsUnits === 'number' ? p.smsUnits : INITIAL_PORTAL_DATA.smsUnits,
    schoolInfo: {
      ...INITIAL_PORTAL_DATA.schoolInfo,
      name: (p.name as string) || INITIAL_PORTAL_DATA.schoolInfo.name,
      address: typeof p.address === 'string' ? p.address : INITIAL_PORTAL_DATA.schoolInfo.address,
      motto: typeof p.motto === 'string' ? p.motto : INITIAL_PORTAL_DATA.schoolInfo.motto,
      phone: typeof p.phone === 'string' ? p.phone : INITIAL_PORTAL_DATA.schoolInfo.phone,
      email: typeof p.email === 'string' ? p.email : INITIAL_PORTAL_DATA.schoolInfo.email,
      branchName:
        typeof p.branchName === 'string'
          ? p.branchName
          : INITIAL_PORTAL_DATA.schoolInfo.branchName,
      activeSession:
        (p.activeSession as string) || INITIAL_PORTAL_DATA.schoolInfo.activeSession,
      activeTerm:
        (p.activeTerm as PortalDatabase['schoolInfo']['activeTerm']) ||
        INITIAL_PORTAL_DATA.schoolInfo.activeTerm,
      availableSessions: Array.isArray(p.availableSessions)
        ? (p.availableSessions as string[])
        : INITIAL_PORTAL_DATA.schoolInfo.availableSessions,
      nextTermBegins: typeof p.nextTermBegins === 'string' ? p.nextTermBegins : '',
      publishDeadline: typeof p.publishDeadline === 'string' ? p.publishDeadline : '',
      resumptionNote: typeof p.resumptionNote === 'string' ? p.resumptionNote : '',
      logoUrl: typeof p.logoUrl === 'string' ? p.logoUrl : '',
      stampUrl: typeof p.stampUrl === 'string' ? p.stampUrl : '',
    },
    scoreSettings: {
      ...INITIAL_PORTAL_DATA.scoreSettings,
      ...((a.scoreSettings as PortalDatabase['scoreSettings']) || {}),
    },
    gradeSettings: {
      ...INITIAL_PORTAL_DATA.gradeSettings,
      ...((a.gradeSettings as PortalDatabase['gradeSettings']) || {}),
    },
    staffSettings: {
      ...INITIAL_PORTAL_DATA.staffSettings,
      ...((a.staffSettings as PortalDatabase['staffSettings']) || {}),
    },
    headSettings: {
      ...INITIAL_PORTAL_DATA.headSettings,
      ...((a.headSettings as PortalDatabase['headSettings']) || {}),
    },
    classes,
    subjects,
    students: students.map((s) => ({
      ...s,
      excludedSubjectIds: s.excludedSubjectIds || [],
    })),
    parents,
    staff,
    subjectAllocations,
    classTeacherAllocations,
    scoreSheets: toRecord(scoreSheetList),
    extraSheets: toRecord(extraSheetList),
    behaviours: toRecord(behaviourList),
    remarks: toRecord(remarkList),
    generatedResults: toRecord(generatedResultList),
    posts,
    smsLogs,
    admissionInquiries,
    cbtAssessments,
    notifications,
  };

  const needsDirectoryBackfill =
    !publicInfoDocData ||
    staffAccessList.length < staff.length ||
    (students.length > 0 && studentRosterSample.length === 0);

  return { exists: true, db: assembled, needsDirectoryBackfill };
}

export async function backfillStaffDirectoryCollections(targetDb: PortalDatabase): Promise<void> {
  const validClassIds = new Set(targetDb.classes.map((c) => c.id));
  const ops: PendingOp[] = [
    {
      type: 'set',
      col: 'schoolConfig',
      docId: 'publicInfo',
      data: toSchoolPublicInfoPayload(targetDb),
    },
    ...targetDb.staff.map((s) => ({
      type: 'set' as const,
      col: 'staffAccess',
      docId: clampId(s.id, s.id),
      data: toStaffAccessPayload(s),
    })),
    ...targetDb.students
      .filter((s) => validClassIds.has(s.classId))
      .map((s) => ({
        type: 'set' as const,
        col: 'studentRosters',
        docId: clampId(s.id, s.id),
        data: toStudentRosterPayload(s),
      })),
  ];
  await commitOpsInChunks(ops);
}

interface PendingOp {
  type: 'set' | 'delete';
  col: string;
  docId: string;
  data?: Record<string, unknown>;
}

async function commitOpsInChunks(ops: PendingOp[]): Promise<void> {
  if (ops.length === 0) return;
  const CHUNK_SIZE = 350;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(firestore);
    for (const op of chunk) {
      const ref = doc(firestore, op.col, op.docId);
      if (op.type === 'set' && op.data) {
        batch.set(ref, op.data);
      } else if (op.type === 'delete') {
        batch.delete(ref);
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      const sample = chunk[0];
      handleFirestoreError(
        error,
        sample?.type === 'delete' ? OperationType.DELETE : OperationType.WRITE,
        sample ? `${sample.col}/${sample.docId}` : null
      );
    }
  }
}

function diffArrayCollection<T extends { id: string }>(
  col: string,
  prevArr: T[],
  nextArr: T[],
  toPayload: (item: T) => Record<string, unknown>,
  ops: PendingOp[]
) {
  const prevMap = new Map<string, T>();
  for (const item of prevArr) prevMap.set(item.id, item);
  const nextIds = new Set<string>();
  for (const item of nextArr) {
    nextIds.add(item.id);
    const prevItem = prevMap.get(item.id);
    if (prevItem !== item) {
      ops.push({
        type: 'set',
        col,
        docId: clampId(item.id, item.id),
        data: toPayload(item),
      });
    }
  }
  for (const prevItem of prevArr) {
    if (!nextIds.has(prevItem.id)) {
      ops.push({
        type: 'delete',
        col,
        docId: clampId(prevItem.id, prevItem.id),
      });
    }
  }
}

function diffRecordCollection<T>(
  col: string,
  prevRec: Record<string, T>,
  nextRec: Record<string, T>,
  toPayload: (item: T) => Record<string, unknown>,
  ops: PendingOp[]
) {
  const prevEntries = prevRec || {};
  const nextEntries = nextRec || {};
  for (const [key, item] of Object.entries(nextEntries)) {
    if (prevEntries[key] !== item) {
      ops.push({
        type: 'set',
        col,
        docId: toFirestoreDocId(key),
        data: toPayload(item),
      });
    }
  }
  for (const key of Object.keys(prevEntries)) {
    if (!(key in nextEntries)) {
      ops.push({
        type: 'delete',
        col,
        docId: toFirestoreDocId(key),
      });
    }
  }
}

export async function syncPortalChangesToFirestore(
  prevDb: PortalDatabase | null,
  nextDb: PortalDatabase
): Promise<void> {
  if (!prevDb) {
    await pushFullDatabaseToFirestore(nextDb);
    return;
  }

  const stage1Ops: PendingOp[] = [];
  const stage2Ops: PendingOp[] = [];
  const deleteOps: PendingOp[] = [];

  // Config docs
  if (
    prevDb.schoolInfo !== nextDb.schoolInfo ||
    prevDb.adminUsername !== nextDb.adminUsername ||
    prevDb.adminPassword !== nextDb.adminPassword ||
    prevDb.smsUnits !== nextDb.smsUnits
  ) {
    stage1Ops.push({
      type: 'set',
      col: 'schoolConfig',
      docId: 'profile',
      data: toProfilePayload(nextDb),
    });
    stage1Ops.push({
      type: 'set',
      col: 'schoolConfig',
      docId: 'publicInfo',
      data: toSchoolPublicInfoPayload(nextDb),
    });
  }

  if (
    prevDb.scoreSettings !== nextDb.scoreSettings ||
    prevDb.gradeSettings !== nextDb.gradeSettings ||
    prevDb.staffSettings !== nextDb.staffSettings ||
    prevDb.headSettings !== nextDb.headSettings
  ) {
    stage1Ops.push({
      type: 'set',
      col: 'schoolConfig',
      docId: 'academic',
      data: toAcademicPayload(nextDb),
    });
  }

  // Stage 1: Parent/independent entities
  const tmpOps1: PendingOp[] = [];
  if (prevDb.classes !== nextDb.classes) {
    diffArrayCollection('classes', prevDb.classes, nextDb.classes, toClassPayload, tmpOps1);
  }
  if (prevDb.subjects !== nextDb.subjects) {
    diffArrayCollection('subjects', prevDb.subjects, nextDb.subjects, toSubjectPayload, tmpOps1);
  }
  if (prevDb.parents !== nextDb.parents) {
    diffArrayCollection('parents', prevDb.parents, nextDb.parents, toParentPayload, tmpOps1);
  }
  if (prevDb.staff !== nextDb.staff) {
    diffArrayCollection('staff', prevDb.staff, nextDb.staff, toStaffPayload, tmpOps1);
    diffArrayCollection('staffAccess', prevDb.staff, nextDb.staff, toStaffAccessPayload, tmpOps1);
  }

  for (const op of tmpOps1) {
    if (op.type === 'delete') deleteOps.push(op);
    else stage1Ops.push(op);
  }

  // Stage 2: Dependent entities & academic records
  const tmpOps2: PendingOp[] = [];
  if (prevDb.students !== nextDb.students) {
    diffArrayCollection(
      'students',
      prevDb.students,
      nextDb.students,
      toStudentPayload,
      tmpOps2
    );
    diffArrayCollection(
      'studentRosters',
      prevDb.students,
      nextDb.students,
      toStudentRosterPayload,
      tmpOps2
    );
  }
  if (prevDb.subjectAllocations !== nextDb.subjectAllocations) {
    diffArrayCollection(
      'subjectAllocations',
      prevDb.subjectAllocations,
      nextDb.subjectAllocations,
      toSubjectAllocationPayload,
      tmpOps2
    );
  }
  if (prevDb.classTeacherAllocations !== nextDb.classTeacherAllocations) {
    diffArrayCollection(
      'classTeacherAllocations',
      prevDb.classTeacherAllocations,
      nextDb.classTeacherAllocations,
      toClassTeacherAllocationPayload,
      tmpOps2
    );
  }
  if (prevDb.scoreSheets !== nextDb.scoreSheets) {
    diffRecordCollection(
      'scoreSheets',
      prevDb.scoreSheets,
      nextDb.scoreSheets,
      toScoreSheetPayload,
      tmpOps2
    );
  }
  if (prevDb.extraSheets !== nextDb.extraSheets) {
    diffRecordCollection(
      'extraSheets',
      prevDb.extraSheets,
      nextDb.extraSheets,
      toExtraSheetPayload,
      tmpOps2
    );
  }
  if (prevDb.behaviours !== nextDb.behaviours) {
    diffRecordCollection(
      'behaviours',
      prevDb.behaviours,
      nextDb.behaviours,
      toBehaviourPayload,
      tmpOps2
    );
  }
  if (prevDb.remarks !== nextDb.remarks) {
    diffRecordCollection('remarks', prevDb.remarks, nextDb.remarks, toRemarkPayload, tmpOps2);
  }
  if (prevDb.generatedResults !== nextDb.generatedResults) {
    diffRecordCollection(
      'generatedResults',
      prevDb.generatedResults,
      nextDb.generatedResults,
      toGeneratedResultPayload,
      tmpOps2
    );
  }
  if (prevDb.posts !== nextDb.posts) {
    diffArrayCollection('posts', prevDb.posts, nextDb.posts, toPostPayload, tmpOps2);
  }
  if (prevDb.smsLogs !== nextDb.smsLogs) {
    diffArrayCollection('smsLogs', prevDb.smsLogs, nextDb.smsLogs, toSmsLogPayload, tmpOps2);
  }
  if (prevDb.admissionInquiries !== nextDb.admissionInquiries) {
    diffArrayCollection(
      'admissionInquiries',
      prevDb.admissionInquiries,
      nextDb.admissionInquiries,
      toAdmissionInquiryPayload,
      tmpOps2
    );
  }
  if (prevDb.cbtAssessments !== nextDb.cbtAssessments) {
    diffArrayCollection(
      'cbtAssessments',
      prevDb.cbtAssessments,
      nextDb.cbtAssessments,
      toCbtPayload,
      tmpOps2
    );
  }
  if (prevDb.notifications !== nextDb.notifications) {
    diffArrayCollection(
      'notifications',
      prevDb.notifications,
      nextDb.notifications,
      toNotificationPayload,
      tmpOps2
    );
  }

  for (const op of tmpOps2) {
    if (op.type === 'delete') deleteOps.push(op);
    else stage2Ops.push(op);
  }

  // Order: deletes of child records first? Wait: deleting parent while child exists is fine in rules,
  // and creating parent (stage1) before creating child (stage2) satisfies exists() checks!
  await commitOpsInChunks(stage1Ops);
  await commitOpsInChunks(stage2Ops);
  await commitOpsInChunks(deleteOps);
}

export async function pushFullDatabaseToFirestore(
  targetDb: PortalDatabase,
  existingDb?: PortalDatabase | null
): Promise<void> {
  if (existingDb) {
    // Delete any stale generatedResults first so terminal-state rule doesn't block clean overwrite
    const preDeleteGenOps: PendingOp[] = Object.keys(existingDb.generatedResults || {}).map(
      (key) => ({
        type: 'delete',
        col: 'generatedResults',
        docId: toFirestoreDocId(key),
      })
    );
    await commitOpsInChunks(preDeleteGenOps);
  }

  const validClassIds = new Set(targetDb.classes.map((c) => c.id));
  const validSubjectIds = new Set(targetDb.subjects.map((s) => s.id));
  const validStaffIds = new Set(targetDb.staff.map((s) => s.id));

  const stage1Ops: PendingOp[] = [
    { type: 'set', col: 'schoolConfig', docId: 'profile', data: toProfilePayload(targetDb) },
    { type: 'set', col: 'schoolConfig', docId: 'publicInfo', data: toSchoolPublicInfoPayload(targetDb) },
    { type: 'set', col: 'schoolConfig', docId: 'academic', data: toAcademicPayload(targetDb) },
    ...targetDb.classes.map((c) => ({
      type: 'set' as const,
      col: 'classes',
      docId: clampId(c.id, c.id),
      data: toClassPayload(c),
    })),
    ...targetDb.subjects.map((s) => ({
      type: 'set' as const,
      col: 'subjects',
      docId: clampId(s.id, s.id),
      data: toSubjectPayload(s),
    })),
    ...targetDb.parents.map((p) => ({
      type: 'set' as const,
      col: 'parents',
      docId: clampId(p.id, p.id),
      data: toParentPayload(p),
    })),
    ...targetDb.staff.map((s) => ({
      type: 'set' as const,
      col: 'staff',
      docId: clampId(s.id, s.id),
      data: toStaffPayload(s),
    })),
    ...targetDb.staff.map((s) => ({
      type: 'set' as const,
      col: 'staffAccess',
      docId: clampId(s.id, s.id),
      data: toStaffAccessPayload(s),
    })),
  ];

  const stage2Ops: PendingOp[] = [
    ...targetDb.students
      .filter((s) => validClassIds.has(s.classId))
      .map((s) => ({
        type: 'set' as const,
        col: 'students',
        docId: clampId(s.id, s.id),
        data: toStudentPayload(s),
      })),
    ...targetDb.students
      .filter((s) => validClassIds.has(s.classId))
      .map((s) => ({
        type: 'set' as const,
        col: 'studentRosters',
        docId: clampId(s.id, s.id),
        data: toStudentRosterPayload(s),
      })),
    ...targetDb.subjectAllocations
      .filter(
        (a) =>
          validClassIds.has(a.classId) &&
          validSubjectIds.has(a.subjectId) &&
          validStaffIds.has(a.staffId)
      )
      .map((a) => ({
        type: 'set' as const,
        col: 'subjectAllocations',
        docId: clampId(a.id, a.id),
        data: toSubjectAllocationPayload(a),
      })),
    ...targetDb.classTeacherAllocations
      .filter((a) => validClassIds.has(a.classId) && validStaffIds.has(a.staffId))
      .map((a) => ({
        type: 'set' as const,
        col: 'classTeacherAllocations',
        docId: clampId(a.id, a.id),
        data: toClassTeacherAllocationPayload(a),
      })),
    ...Object.entries(targetDb.scoreSheets || {}).map(([key, sheet]) => ({
      type: 'set' as const,
      col: 'scoreSheets',
      docId: toFirestoreDocId(key),
      data: toScoreSheetPayload(sheet),
    })),
    ...Object.entries(targetDb.extraSheets || {}).map(([key, sheet]) => ({
      type: 'set' as const,
      col: 'extraSheets',
      docId: toFirestoreDocId(key),
      data: toExtraSheetPayload(sheet),
    })),
    ...Object.entries(targetDb.behaviours || {}).map(([key, rec]) => ({
      type: 'set' as const,
      col: 'behaviours',
      docId: toFirestoreDocId(key),
      data: toBehaviourPayload(rec),
    })),
    ...Object.entries(targetDb.remarks || {}).map(([key, rec]) => ({
      type: 'set' as const,
      col: 'remarks',
      docId: toFirestoreDocId(key),
      data: toRemarkPayload(rec),
    })),
    ...Object.entries(targetDb.generatedResults || {}).map(([key, rec]) => ({
      type: 'set' as const,
      col: 'generatedResults',
      docId: toFirestoreDocId(key),
      data: toGeneratedResultPayload(rec),
    })),
    ...targetDb.posts.map((p) => ({
      type: 'set' as const,
      col: 'posts',
      docId: clampId(p.id, p.id),
      data: toPostPayload(p),
    })),
    ...targetDb.smsLogs.map((l) => ({
      type: 'set' as const,
      col: 'smsLogs',
      docId: clampId(l.id, l.id),
      data: toSmsLogPayload(l),
    })),
    ...targetDb.admissionInquiries.map((a) => ({
      type: 'set' as const,
      col: 'admissionInquiries',
      docId: clampId(a.id, a.id),
      data: toAdmissionInquiryPayload(a),
    })),
    ...targetDb.cbtAssessments.map((c) => ({
      type: 'set' as const,
      col: 'cbtAssessments',
      docId: clampId(c.id, c.id),
      data: toCbtPayload(c),
    })),
    ...targetDb.notifications.map((n) => ({
      type: 'set' as const,
      col: 'notifications',
      docId: clampId(n.id, n.id),
      data: toNotificationPayload(n),
    })),
  ];

  // Clean up any items that existed in existingDb but are not in targetDb
  const cleanupOps: PendingOp[] = [];
  if (existingDb) {
    diffArrayCollection('classes', existingDb.classes, [], toClassPayload, cleanupOps);
    diffArrayCollection('subjects', existingDb.subjects, [], toSubjectPayload, cleanupOps);
    diffArrayCollection('parents', existingDb.parents, [], toParentPayload, cleanupOps);
    diffArrayCollection('staff', existingDb.staff, [], toStaffPayload, cleanupOps);
    diffArrayCollection('staffAccess', existingDb.staff, [], toStaffAccessPayload, cleanupOps);
    diffArrayCollection('students', existingDb.students, [], toStudentPayload, cleanupOps);
    diffArrayCollection('studentRosters', existingDb.students, [], toStudentRosterPayload, cleanupOps);
    diffArrayCollection(
      'subjectAllocations',
      existingDb.subjectAllocations,
      [],
      toSubjectAllocationPayload,
      cleanupOps
    );
    diffArrayCollection(
      'classTeacherAllocations',
      existingDb.classTeacherAllocations,
      [],
      toClassTeacherAllocationPayload,
      cleanupOps
    );
    diffRecordCollection('scoreSheets', existingDb.scoreSheets, {}, toScoreSheetPayload, cleanupOps);
    diffRecordCollection('extraSheets', existingDb.extraSheets, {}, toExtraSheetPayload, cleanupOps);
    diffRecordCollection('behaviours', existingDb.behaviours, {}, toBehaviourPayload, cleanupOps);
    diffRecordCollection('remarks', existingDb.remarks, {}, toRemarkPayload, cleanupOps);
    diffArrayCollection('posts', existingDb.posts, [], toPostPayload, cleanupOps);
    diffArrayCollection('smsLogs', existingDb.smsLogs, [], toSmsLogPayload, cleanupOps);
    diffArrayCollection(
      'admissionInquiries',
      existingDb.admissionInquiries,
      [],
      toAdmissionInquiryPayload,
      cleanupOps
    );
    diffArrayCollection(
      'cbtAssessments',
      existingDb.cbtAssessments,
      [],
      toCbtPayload,
      cleanupOps
    );
    diffArrayCollection(
      'notifications',
      existingDb.notifications,
      [],
      toNotificationPayload,
      cleanupOps
    );

    const targetKeys = new Set([
      ...stage1Ops.map((o) => `${o.col}:${o.docId}`),
      ...stage2Ops.map((o) => `${o.col}:${o.docId}`),
    ]);
    const filteredDeletes = cleanupOps.filter((o) => !targetKeys.has(`${o.col}:${o.docId}`));
    await commitOpsInChunks(filteredDeletes);
  }

  await commitOpsInChunks(stage1Ops);
  await commitOpsInChunks(stage2Ops);
}

export async function checkAndBindStaffSession(
  user: User | null
): Promise<
  | { ok: true; access: StaffAccessRecord }
  | { ok: false; reason: 'unverified' | 'not_found' | 'inactive' }
> {
  if (!user || !user.emailVerified || !user.email) {
    return { ok: false, reason: 'unverified' };
  }
  const cleanEmail = user.email.trim().toLowerCase();

  let matchedDocs: StaffAccessRecord[] = [];
  try {
    const snap = await getDocs(
      query(collection(firestore, 'staffAccess'), where('email', '==', cleanEmail), limit(5))
    );
    matchedDocs = snap.docs.map(
      (d) => stripSyncedAt(d.data() as Record<string, unknown>) as unknown as StaffAccessRecord
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'staffAccess');
  }

  if (matchedDocs.length === 0) {
    return { ok: false, reason: 'not_found' };
  }

  const activeAccess = matchedDocs.find((m) => m.mode === 'Active');
  if (!activeAccess) {
    return { ok: false, reason: 'inactive' };
  }

  const sessionPath = `staffSessions/${user.uid}`;
  try {
    await setDoc(doc(firestore, 'staffSessions', user.uid), {
      uid: user.uid,
      staffId: activeAccess.staffId,
      email: cleanEmail,
      syncedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, sessionPath);
  }

  return { ok: true, access: activeAccess };
}

export async function loadStaffPortalFromFirestore(
  access: StaffAccessRecord
): Promise<PortalDatabase> {
  let publicInfoDocData: Record<string, unknown> | null = null;
  let academicDocData: Record<string, unknown> | null = null;

  try {
    const pubSnap = await getDoc(doc(firestore, 'schoolConfig', 'publicInfo'));
    if (pubSnap.exists()) {
      publicInfoDocData = stripSyncedAt(pubSnap.data() as Record<string, unknown>);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'schoolConfig/publicInfo');
  }

  try {
    const acadSnap = await getDoc(doc(firestore, 'schoolConfig', 'academic'));
    if (acadSnap.exists()) {
      academicDocData = stripSyncedAt(acadSnap.data() as Record<string, unknown>);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'schoolConfig/academic');
  }

  const [
    classes,
    subjects,
    rosterDocs,
    staffAccessDocs,
    subjectAllocations,
    classTeacherAllocations,
    scoreSheetList,
    extraSheetList,
    behaviourList,
    remarkList,
    generatedResultList,
    posts,
    cbtAssessments,
  ] = await Promise.all([
    fetchCollection<SchoolClass>('classes', 200),
    fetchCollection<Subject>('subjects', 300),
    fetchCollection<Record<string, unknown>>('studentRosters', 1000),
    fetchCollection<StaffAccessRecord>('staffAccess', 300),
    fetchCollection<SubjectAllocation>('subjectAllocations', 500),
    fetchCollection<ClassTeacherAllocation>('classTeacherAllocations', 300),
    fetchCollection<SubjectScoreSheet>('scoreSheets', 1000),
    fetchCollection<ExtraScoreSheet>('extraSheets', 500),
    fetchCollection<StudentBehaviourRecord>('behaviours', 1000),
    fetchCollection<StudentRemarkRecord>('remarks', 1000),
    fetchCollection<GeneratedClassResult>('generatedResults', 300),
    fetchCollection<PortalPost>('posts', 200),
    fetchCollection<CbtAssessment>('cbtAssessments', 200),
  ]);

  const toRecord = <T extends { key: string }>(items: T[]): Record<string, T> => {
    const out: Record<string, T> = {};
    for (const item of items) {
      if (item.key) out[item.key] = item;
    }
    return out;
  };

  const p = publicInfoDocData || {};
  const a = academicDocData || {};

  const students: Student[] = rosterDocs.map((r) => ({
    id: String(r.id || ''),
    serialNumber: String(r.serialNumber || ''),
    lastName: String(r.lastName || ''),
    firstName: String(r.firstName || ''),
    otherName: String(r.otherName || ''),
    classId: String(r.classId || ''),
    subclass: String(r.subclass || 'NONE'),
    email: '',
    gender: r.gender === 'FEMALE' ? 'FEMALE' : 'MALE',
    religion: 'CHRISTIANITY',
    dateOfBirth: '',
    type: r.type === 'OLD' ? 'OLD' : 'NEW',
    passportUrl: '',
    medicalInfo: '',
    parentId: null,
    subjectIds: Array.isArray(r.subjectIds) ? (r.subjectIds as string[]) : [],
    excludedSubjectIds: Array.isArray(r.excludedSubjectIds)
      ? (r.excludedSubjectIds as string[])
      : [],
    mode: r.mode === 'Suspended' ? 'Suspended' : 'Active',
    resultSetting: (r.resultSetting as Student['resultSetting']) || {
      exemptFromPosition: false,
      holdResult: false,
      specialNote: '',
    },
    admittedAt: String(r.admittedAt || ''),
  }));

  const staffListSource =
    staffAccessDocs.length > 0 ? staffAccessDocs : [access];

  const staff: Staff[] = staffListSource.map((sa) => ({
    id: sa.staffId || sa.id,
    staffCode: sa.staffCode,
    fullName: sa.fullName,
    username: sa.username,
    password: '',
    passwordHash: '',
    email: sa.email,
    phone: '',
    status: sa.status,
    group: sa.group,
    gender: 'MALE',
    dateOfBirth: '',
    qualification: '',
    mode: sa.mode,
    employedAt: '',
  }));

  return {
    ...INITIAL_PORTAL_DATA,
    schoolInfo: {
      ...INITIAL_PORTAL_DATA.schoolInfo,
      name: (p.name as string) || INITIAL_PORTAL_DATA.schoolInfo.name,
      address: typeof p.address === 'string' ? p.address : INITIAL_PORTAL_DATA.schoolInfo.address,
      motto: typeof p.motto === 'string' ? p.motto : INITIAL_PORTAL_DATA.schoolInfo.motto,
      phone: typeof p.phone === 'string' ? p.phone : INITIAL_PORTAL_DATA.schoolInfo.phone,
      email: typeof p.email === 'string' ? p.email : INITIAL_PORTAL_DATA.schoolInfo.email,
      branchName:
        typeof p.branchName === 'string'
          ? p.branchName
          : INITIAL_PORTAL_DATA.schoolInfo.branchName,
      activeSession:
        (p.activeSession as string) || INITIAL_PORTAL_DATA.schoolInfo.activeSession,
      activeTerm:
        (p.activeTerm as PortalDatabase['schoolInfo']['activeTerm']) ||
        INITIAL_PORTAL_DATA.schoolInfo.activeTerm,
      availableSessions: Array.isArray(p.availableSessions)
        ? (p.availableSessions as string[])
        : INITIAL_PORTAL_DATA.schoolInfo.availableSessions,
      nextTermBegins: typeof p.nextTermBegins === 'string' ? p.nextTermBegins : '',
      publishDeadline: typeof p.publishDeadline === 'string' ? p.publishDeadline : '',
      resumptionNote: typeof p.resumptionNote === 'string' ? p.resumptionNote : '',
      logoUrl: typeof p.logoUrl === 'string' ? p.logoUrl : '',
      stampUrl: typeof p.stampUrl === 'string' ? p.stampUrl : '',
    },
    scoreSettings: {
      ...INITIAL_PORTAL_DATA.scoreSettings,
      ...((a.scoreSettings as PortalDatabase['scoreSettings']) || {}),
    },
    gradeSettings: {
      ...INITIAL_PORTAL_DATA.gradeSettings,
      ...((a.gradeSettings as PortalDatabase['gradeSettings']) || {}),
    },
    staffSettings: {
      ...INITIAL_PORTAL_DATA.staffSettings,
      ...((a.staffSettings as PortalDatabase['staffSettings']) || {}),
    },
    headSettings: {
      ...INITIAL_PORTAL_DATA.headSettings,
      ...((a.headSettings as PortalDatabase['headSettings']) || {}),
    },
    classes,
    subjects,
    students,
    parents: [],
    staff,
    subjectAllocations,
    classTeacherAllocations,
    scoreSheets: toRecord(scoreSheetList),
    extraSheets: toRecord(extraSheetList),
    behaviours: toRecord(behaviourList),
    remarks: toRecord(remarkList),
    generatedResults: toRecord(generatedResultList),
    posts,
    smsLogs: [],
    admissionInquiries: [],
    cbtAssessments,
    notifications: [],
  };
}

export async function syncStaffPortalChangesToFirestore(
  prevDb: PortalDatabase | null,
  nextDb: PortalDatabase
): Promise<void> {
  if (!prevDb) return;
  const rawOps: PendingOp[] = [];

  if (prevDb.scoreSheets !== nextDb.scoreSheets) {
    diffRecordCollection(
      'scoreSheets',
      prevDb.scoreSheets,
      nextDb.scoreSheets,
      toScoreSheetPayload,
      rawOps
    );
  }
  if (prevDb.extraSheets !== nextDb.extraSheets) {
    diffRecordCollection(
      'extraSheets',
      prevDb.extraSheets,
      nextDb.extraSheets,
      toExtraSheetPayload,
      rawOps
    );
  }
  if (prevDb.behaviours !== nextDb.behaviours) {
    diffRecordCollection(
      'behaviours',
      prevDb.behaviours,
      nextDb.behaviours,
      toBehaviourPayload,
      rawOps
    );
  }
  if (prevDb.remarks !== nextDb.remarks) {
    diffRecordCollection('remarks', prevDb.remarks, nextDb.remarks, toRemarkPayload, rawOps);
  }
  if (prevDb.cbtAssessments !== nextDb.cbtAssessments) {
    diffArrayCollection(
      'cbtAssessments',
      prevDb.cbtAssessments,
      nextDb.cbtAssessments,
      toCbtPayload,
      rawOps
    );
  }
  if (prevDb.posts !== nextDb.posts) {
    diffArrayCollection('posts', prevDb.posts, nextDb.posts, toPostPayload, rawOps);
  }
  if (prevDb.students !== nextDb.students) {
    const prevMap = new Map(prevDb.students.map((s) => [s.id, s]));
    for (const s of nextDb.students) {
      const prevStu = prevMap.get(s.id);
      if (prevStu && prevStu !== s) {
        rawOps.push({
          type: 'set',
          col: 'studentRosters',
          docId: clampId(s.id, s.id),
          data: toStudentRosterPayload(s),
        });
      }
    }
  }

  // Staff cannot delete scoreSheets/posts/cbt/students in rules
  const allowedWriteOps = rawOps.filter((op) => op.type === 'set');
  await commitOpsInChunks(allowedWriteOps);
}
