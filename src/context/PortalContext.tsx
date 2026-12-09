import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { INITIAL_PORTAL_DATA } from '../data/seedData';
import {
  AdmissionInquiry,
  AuthSession,
  CbtAssessment,
  ClassGroup,
  GradeRule,
  Parent,
  PortalDatabase,
  PortalPageId,
  PortalPost,
  SchoolClass,
  SchoolHeadSettings,
  SchoolInfo,
  ScoreComponentConfig,
  Staff,
  StaffPortalSettings,
  Student,
  StudentBehaviourRecord,
  StudentRemarkRecord,
  StudentResultSetting,
  StudentScoreEntry,
  Subject,
  SubjectGroup,
  TermName,
} from '../types/portal';
import {
  computeClassResults,
  getStudentFullName,
  getStudentOfferedSubjectIds,
  makeClassTermKey,
  makeSheetKey,
  makeStudentTermKey,
} from '../utils/examEngine';
import { onAuthStateChanged, User } from 'firebase/auth';
import { hashPasswordSha256, parseStaffInviteHash } from '../utils/portalSync';
import { auth, signInWithGooglePopup, signOutFirebase } from '../firebase';
import {
  checkIsAuthorizedAdmin,
  loadPortalFromFirestore,
  pushFullDatabaseToFirestore,
  syncPortalChangesToFirestore,
} from '../utils/firestorePortalSync';

const DB_STORAGE_KEY = 'glolight_exam_portal_db_v2';
const LEGACY_DB_STORAGE_KEY = 'glolight_exam_portal_db_v1';
const SESSION_STORAGE_KEY = 'glolight_exam_portal_session_v1';
const ACTIVE_PAGE_STORAGE_KEY = 'glolight_exam_portal_active_page_v1';

const VALID_PORTAL_PAGES = new Set<PortalPageId>([
  'dashboard',
  'students',
  'parents',
  'staff',
  'classes',
  'subjects',
  'next-term',
  'admission',
  'custom-print',
  'settings',
  'generate-result',
  'broadsheet',
  'check-result',
  'transcript',
  'grade-setting',
  'result-summary',
  'staff-setting',
  'school-head-setting',
  'behaviour',
  'score-setting',
  'extra-result',
  'remark-result',
  'class-assess',
  'subject-assess',
  'posts',
  'sms',
  'cbt',
]);

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface PortalContextValue {
  db: PortalDatabase;
  session: AuthSession | null;
  activePage: PortalPageId;
  setActivePage: (page: PortalPageId) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  toasts: ToastItem[];
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;

  // Auth & Sync
  cloudAuthReady: boolean;
  firebaseUser: User | null;
  cloudAuthorized: boolean;
  cloudSyncing: boolean;
  cloudError: string | null;
  lastCloudSyncAt: number | null;
  connectCloudDatabase: () => Promise<boolean>;
  disconnectCloudDatabase: () => Promise<void>;
  loginAsAdmin: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginAsStaff: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  refreshFromServer: () => Promise<PortalDatabase>;
  pendingInviteStaff: { username: string; fullName: string } | null;
  clearPendingInviteStaff: () => void;
  switchToStaffView: (staffId: string) => void;
  switchBackToAdmin: () => void;
  logout: () => void;
  changeAdminPassword: (currentPwd: string, newPwd: string) => { ok: boolean; error?: string };
  currentStaff: Staff | null;

  // Students
  admitStudent: (student: Omit<Student, 'id' | 'admittedAt'>) => Student;
  updateStudent: (id: string, patch: Partial<Student>) => void;
  deleteStudent: (id: string) => void;
  deleteStudents: (ids: string[]) => void;
  toggleStudentMode: (id: string) => void;
  updateStudentSubjects: (studentId: string, subjectIds: string[]) => void;
  toggleStudentSubjectExclusion: (studentId: string, subjectId: string, offered: boolean) => void;
  updateStudentResultSetting: (studentId: string, setting: StudentResultSetting) => void;
  bulkPromoteStudents: (fromClassId: string, toClassId: string) => number;

  // Parents
  admitParent: (parent: Omit<Parent, 'id'>) => Parent;
  updateParent: (id: string, patch: Partial<Parent>) => void;
  deleteParent: (id: string) => void;
  linkStudentParent: (studentId: string, parentId: string | null) => void;

  // Staff
  employStaff: (staff: Omit<Staff, 'id' | 'employedAt'>) => Staff;
  updateStaff: (id: string, patch: Partial<Staff>) => void;
  deleteStaff: (id: string) => void;
  toggleStaffMode: (id: string) => void;
  updateStaffPassword: (staffId: string, newPassword: string) => void;
  assignSubjectTeacher: (classId: string, subjectId: string, staffId: string) => void;
  removeSubjectAllocation: (allocationId: string) => void;
  assignClassTeacher: (classId: string, subclass: string, staffId: string) => void;
  removeClassTeacherAllocation: (allocationId: string) => void;

  // Classes & Subjects
  addClass: (name: string, group: ClassGroup, promotionalAverage: number) => SchoolClass;
  updateClass: (id: string, patch: Partial<SchoolClass>) => void;
  deleteClass: (id: string) => void;
  addSubclassToClass: (classId: string, subclassName: string) => void;
  removeSubclassFromClass: (classId: string, subclassName: string) => void;
  toggleClassTerm: (classId: string, term: TermName) => void;
  updateClassSubjects: (classId: string, subjectIds: string[]) => void;
  addSubject: (name: string, shortForm: string, group: SubjectGroup) => Subject;
  updateSubject: (id: string, patch: Partial<Subject>) => void;
  deleteSubject: (id: string) => void;

  // Result Computation & Settings
  saveSubjectScores: (
    sessionName: string,
    term: TermName,
    classId: string,
    subjectId: string,
    scores: Record<string, StudentScoreEntry>,
    status: 'Draft' | 'Submitted'
  ) => void;
  saveSingleStudentScores: (
    sessionName: string,
    term: TermName,
    classId: string,
    studentId: string,
    subjectScores: Record<string, StudentScoreEntry>,
    status: 'Draft' | 'Submitted'
  ) => void;
  saveExtraScores: (
    sessionName: string,
    term: TermName,
    classId: string,
    subjectId: string,
    title: string,
    maxScore: number,
    scores: Record<string, number>
  ) => void;
  saveStudentBehaviour: (
    sessionName: string,
    term: TermName,
    studentId: string,
    record: Omit<StudentBehaviourRecord, 'key'>
  ) => void;
  saveStudentRemark: (
    sessionName: string,
    term: TermName,
    studentId: string,
    record: Omit<StudentRemarkRecord, 'key'>
  ) => void;
  generateClassResult: (
    sessionName: string,
    term: TermName,
    classId: string
  ) => { ok: boolean; error?: string };
  unpublishClassResult: (sessionName: string, term: TermName, classId: string) => void;
  updateScoreSettings: (group: ClassGroup, components: ScoreComponentConfig[]) => void;
  updateGradeSettings: (group: ClassGroup, rules: GradeRule[]) => void;
  updateStaffSettings: (settings: StaffPortalSettings) => void;
  updateHeadSettings: (settings: SchoolHeadSettings) => void;

  // School & Extras
  updateSchoolInfo: (patch: Partial<SchoolInfo>) => void;
  switchSessionTerm: (sessionName: string, term: TermName) => void;
  addAcademicSession: (sessionName: string) => void;
  addSmsUnits: (units: number) => void;
  addPost: (post: Omit<PortalPost, 'id' | 'createdAt' | 'likes'>) => void;
  likePost: (id: string) => void;
  deletePost: (id: string) => void;
  sendSms: (recipientGroup: string, recipientCount: number, message: string) => boolean;
  addAdmissionInquiry: (inq: Omit<AdmissionInquiry, 'id' | 'status' | 'submittedAt'>) => void;
  approveAdmissionInquiry: (id: string) => void;
  declineAdmissionInquiry: (id: string) => void;
  saveCbtAssessment: (cbt: CbtAssessment) => void;
  deleteCbtAssessment: (id: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  importDatabase: (data: PortalDatabase) => void;
  resetDemoData: () => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

function hydrateDatabase(
  parsed: Partial<PortalDatabase> & { subscription?: { smsUnits?: number } }
): PortalDatabase {
  const { subscription, ...rest } = parsed;
  const migratedSmsUnits =
    typeof rest.smsUnits === 'number'
      ? rest.smsUnits
      : typeof subscription?.smsUnits === 'number' && subscription.smsUnits > 0
        ? subscription.smsUnits
        : INITIAL_PORTAL_DATA.smsUnits;

  return {
    ...INITIAL_PORTAL_DATA,
    ...rest,
    adminUsername: rest.adminUsername || INITIAL_PORTAL_DATA.adminUsername,
    smsUnits: migratedSmsUnits,
  };
}

function hasCustomPortalData(d: PortalDatabase): boolean {
  return (
    d.staff.length > 0 ||
    d.classes.length > 0 ||
    d.students.length > 0 ||
    d.subjects.length > 0 ||
    d.parents.length > 0 ||
    Object.keys(d.scoreSheets || {}).length > 0 ||
    Boolean(d.schoolInfo.stampUrl) ||
    Boolean(d.schoolInfo.logoUrl) ||
    d.adminPassword !== INITIAL_PORTAL_DATA.adminPassword
  );
}

function loadInitialDb(): PortalDatabase {
  try {
    localStorage.removeItem(LEGACY_DB_STORAGE_KEY);
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PortalDatabase> & {
        subscription?: { smsUnits?: number };
      };
      if (parsed && parsed.schoolInfo && Array.isArray(parsed.classes)) {
        return hydrateDatabase(parsed);
      }
    }
  } catch {
    // Fallback to initial data
  }
  return INITIAL_PORTAL_DATA;
}

function loadInitialSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw || raw === 'SIGNED_OUT') {
      return null;
    }
    return JSON.parse(raw) as AuthSession;
  } catch {
    // Ignore
  }
  return null;
}

function parsePageFromHash(hash: string): PortalPageId | null {
  if (!hash.startsWith('#page=')) return null;
  const candidate = decodeURIComponent(hash.slice('#page='.length).split('&')[0]) as PortalPageId;
  return VALID_PORTAL_PAGES.has(candidate) ? candidate : null;
}

function loadInitialActivePage(): PortalPageId {
  try {
    if (typeof window !== 'undefined') {
      const fromHash = parsePageFromHash(window.location.hash);
      if (fromHash) return fromHash;
    }
    const saved = localStorage.getItem(ACTIVE_PAGE_STORAGE_KEY) as PortalPageId | null;
    if (saved && VALID_PORTAL_PAGES.has(saved)) {
      return saved;
    }
  } catch {
    // Ignore
  }
  return 'dashboard';
}

async function pushDbToServer(data: PortalDatabase): Promise<void> {
  try {
    await fetch('/api/portal-db', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ db: data }),
    });
  } catch {
    // Offline or static preview; localStorage remains active
  }
}

async function fetchServerDbSnapshot(): Promise<PortalDatabase | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const res = await fetch('/api/portal-db', { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      exists?: boolean;
      db?: Partial<PortalDatabase> | null;
    };
    if (data.exists && data.db && data.db.schoolInfo && Array.isArray(data.db.classes)) {
      return hydrateDatabase(data.db);
    }
  } catch {
    // Offline or static preview
  }
  return null;
}

function mergeStaffWorkFromServer(
  cloudDb: PortalDatabase,
  serverDb: PortalDatabase | null
): { mergedDb: PortalDatabase; changed: boolean } {
  if (!serverDb) return { mergedDb: cloudDb, changed: false };
  const validClassIds = new Set(cloudDb.classes.map((c) => c.id));
  const validSubjectIds = new Set(cloudDb.subjects.map((s) => s.id));
  const studentClassMap = new Map(cloudDb.students.map((s) => [s.id, s.classId]));

  let changed = false;
  const nextScoreSheets = { ...cloudDb.scoreSheets };
  for (const [key, srvSheet] of Object.entries(serverDb.scoreSheets || {})) {
    if (!validClassIds.has(srvSheet.classId) || !validSubjectIds.has(srvSheet.subjectId)) continue;
    const genKey = makeClassTermKey(srvSheet.session, srvSheet.term, srvSheet.classId);
    if (cloudDb.generatedResults[genKey]?.status === 'Ready') continue;
    const cldSheet = nextScoreSheets[key];
    if (!cldSheet || (srvSheet.updatedAt && (!cldSheet.updatedAt || srvSheet.updatedAt > cldSheet.updatedAt))) {
      nextScoreSheets[key] = srvSheet;
      changed = true;
    }
  }

  const nextExtraSheets = { ...cloudDb.extraSheets };
  for (const [key, srvExtra] of Object.entries(serverDb.extraSheets || {})) {
    if (!validClassIds.has(srvExtra.classId) || !validSubjectIds.has(srvExtra.subjectId)) continue;
    const genKey = makeClassTermKey(srvExtra.session, srvExtra.term, srvExtra.classId);
    if (cloudDb.generatedResults[genKey]?.status === 'Ready') continue;
    const cldExtra = nextExtraSheets[key];
    if (!cldExtra || (srvExtra.updatedAt && (!cldExtra.updatedAt || srvExtra.updatedAt > cldExtra.updatedAt))) {
      nextExtraSheets[key] = srvExtra;
      changed = true;
    }
  }

  const nextBehaviours = { ...cloudDb.behaviours };
  for (const [key, srvBeh] of Object.entries(serverDb.behaviours || {})) {
    const parts = key.split('__');
    const studentId = parts[parts.length - 1];
    const classId = studentId ? studentClassMap.get(studentId) : undefined;
    if (!classId) continue;
    const genKey = makeClassTermKey(parts[0] || '', (parts[1] as TermName) || '1st Term', classId);
    if (cloudDb.generatedResults[genKey]?.status === 'Ready') continue;
    if (!nextBehaviours[key]) {
      nextBehaviours[key] = srvBeh;
      changed = true;
    }
  }

  const nextRemarks = { ...cloudDb.remarks };
  for (const [key, srvRem] of Object.entries(serverDb.remarks || {})) {
    const parts = key.split('__');
    const studentId = parts[parts.length - 1];
    const classId = studentId ? studentClassMap.get(studentId) : undefined;
    if (!classId) continue;
    const genKey = makeClassTermKey(parts[0] || '', (parts[1] as TermName) || '1st Term', classId);
    if (cloudDb.generatedResults[genKey]?.status === 'Ready') continue;
    if (!nextRemarks[key]) {
      nextRemarks[key] = srvRem;
      changed = true;
    }
  }

  if (!changed) return { mergedDb: cloudDb, changed: false };
  return {
    mergedDb: {
      ...cloudDb,
      scoreSheets: nextScoreSheets,
      extraSheets: nextExtraSheets,
      behaviours: nextBehaviours,
      remarks: nextRemarks,
    },
    changed: true,
  };
}

export const PortalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDbRaw] = useState<PortalDatabase>(loadInitialDb);
  const [session, setSession] = useState<AuthSession | null>(loadInitialSession);
  const [activePage, setActivePage] = useState<PortalPageId>(loadInitialActivePage);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [pendingInviteStaff, setPendingInviteStaff] = useState<{
    username: string;
    fullName: string;
  } | null>(null);

  const [cloudAuthReady, setCloudAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudAuthorized, setCloudAuthorized] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<number | null>(null);
  const [fatalCloudError, setFatalCloudError] = useState<Error | null>(null);

  const dbRef = useRef(db);
  dbRef.current = db;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const serverReadyRef = useRef(false);
  const skipNextServerPushRef = useRef(false);
  const cloudAuthorizedRef = useRef(false);
  const lastSyncedDbRef = useRef<PortalDatabase | null>(null);
  const syncQueueRef = useRef<Promise<void>>(Promise.resolve());

  const setDb: React.Dispatch<React.SetStateAction<PortalDatabase>> = useCallback((updater) => {
    setDbRaw((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      return {
        ...next,
        metaUpdatedAt: Date.now(),
      };
    });
  }, []);

  const hydrateFromFirestore = useCallback(async (): Promise<PortalDatabase> => {
    setCloudSyncing(true);
    try {
      const [cloudRes, serverDb] = await Promise.all([
        loadPortalFromFirestore(),
        fetchServerDbSnapshot(),
      ]);
      const localDb = dbRef.current;
      const localHasData = hasCustomPortalData(localDb);

      if (!cloudRes.exists || !cloudRes.db) {
        const seedSource =
          !localHasData && serverDb && hasCustomPortalData(serverDb) ? serverDb : localDb;
        await pushFullDatabaseToFirestore(seedSource);
        lastSyncedDbRef.current = seedSource;
        setDbRaw(seedSource);
        dbRef.current = seedSource;
        setLastCloudSyncAt(Date.now());
        void pushDbToServer(seedSource);
        return seedSource;
      }

      const cloudHasData = hasCustomPortalData(cloudRes.db);
      if (!cloudHasData && localHasData) {
        await pushFullDatabaseToFirestore(localDb, cloudRes.db);
        lastSyncedDbRef.current = localDb;
        setLastCloudSyncAt(Date.now());
        void pushDbToServer(localDb);
        return localDb;
      }

      const { mergedDb, changed } = mergeStaffWorkFromServer(cloudRes.db, serverDb);
      if (changed) {
        await syncPortalChangesToFirestore(cloudRes.db, mergedDb);
      }

      skipNextServerPushRef.current = true;
      lastSyncedDbRef.current = mergedDb;
      setDbRaw(mergedDb);
      dbRef.current = mergedDb;
      setLastCloudSyncAt(Date.now());
      void pushDbToServer(mergedDb);
      return mergedDb;
    } finally {
      setCloudSyncing(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        cloudAuthorizedRef.current = false;
        setCloudAuthorized(false);
        lastSyncedDbRef.current = null;
        setCloudError(null);
        setCloudAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        cloudAuthorizedRef.current = false;
        setCloudAuthorized(false);
        lastSyncedDbRef.current = null;
        setCloudError('Your Google account email must be verified to access the Cloud Database.');
        setCloudAuthReady(true);
        return;
      }

      try {
        const adminAuthorized = await checkIsAuthorizedAdmin(user);
        if (!adminAuthorized) {
          cloudAuthorizedRef.current = false;
          setCloudAuthorized(false);
          lastSyncedDbRef.current = null;
          setCloudError(
            `Signed in as ${user.email || user.uid}, which is not yet authorized in the school admin list.`
          );
          setCloudAuthReady(true);
          return;
        }

        cloudAuthorizedRef.current = true;
        setCloudAuthorized(true);
        setCloudError(null);
        await hydrateFromFirestore();
      } catch (err) {
        setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        setCloudAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, [hydrateFromFirestore]);

  const connectCloudDatabase = useCallback(async (): Promise<boolean> => {
    setCloudError(null);
    try {
      const user = await signInWithGooglePopup();
      if (!user.emailVerified) {
        setCloudError('Google account email is not verified.');
        return false;
      }

      const adminAuthorized = await checkIsAuthorizedAdmin(user);
      if (!adminAuthorized) {
        setCloudError(
          `Signed in as ${user.email || user.uid}, which does not have admin access yet.`
        );
        return false;
      }

      cloudAuthorizedRef.current = true;
      setCloudAuthorized(true);
      await hydrateFromFirestore();
      showToast('Connected to Cloud Firestore Database');
      return true;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.';
      if (!message.includes('popup-closed-by-user')) {
        setCloudError(message);
        showToast('Could not connect Cloud Database', 'error');
      }
      return false;
    }
  }, [hydrateFromFirestore]);

  const disconnectCloudDatabase = useCallback(async (): Promise<void> => {
    await signOutFirebase();
    cloudAuthorizedRef.current = false;
    setCloudAuthorized(false);
    lastSyncedDbRef.current = null;
    setCloudError(null);
    showToast('Disconnected Google Cloud session', 'info');
  }, []);

  const refreshFromServer = useCallback(async (): Promise<PortalDatabase> => {
    if (cloudAuthorizedRef.current) {
      try {
        return await hydrateFromFirestore();
      } catch (err) {
        setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
        return dbRef.current;
      }
    }

    try {
      const serverDb = await fetchServerDbSnapshot();
      const localDb = dbRef.current;
      const localHasData = hasCustomPortalData(localDb);
      const localTime = localDb.metaUpdatedAt || 0;

      if (serverDb) {
        const serverHasData = hasCustomPortalData(serverDb);
        const serverTime = serverDb.metaUpdatedAt || 0;

        if (!serverHasData && localHasData) {
          await pushDbToServer(localDb);
          return localDb;
        }

        // Pull server staff directory if this browser has none yet and isn't mid-edit as admin
        if (!sessionRef.current && localDb.staff.length === 0 && serverDb.staff.length > 0) {
          skipNextServerPushRef.current = true;
          setDbRaw(serverDb);
          dbRef.current = serverDb;
          return serverDb;
        }

        // Never overwrite local staff accounts with an empty staff list unless server was explicitly updated later
        if (localDb.staff.length > 0 && serverDb.staff.length === 0 && localTime >= serverTime) {
          await pushDbToServer(localDb);
          return localDb;
        }

        if (localHasData && localTime > serverTime) {
          await pushDbToServer(localDb);
          return localDb;
        }

        if (serverHasData || !localHasData) {
          skipNextServerPushRef.current = true;
          setDbRaw(serverDb);
          dbRef.current = serverDb;
          return serverDb;
        }
      }

      if (!serverDb && localHasData) {
        await pushDbToServer(localDb);
      }
    } catch {
      // Static preview or offline fallback
    }
    return dbRef.current;
  }, [hydrateFromFirestore]);

  // Process portable #staff-invite=... URL links & hydrate from shared server DB on startup
  useEffect(() => {
    let active = true;
    (async () => {
      const invite =
        typeof window !== 'undefined' ? parseStaffInviteHash(window.location.hash) : null;

      if (invite) {
        setDbRaw((prev) => {
          const existingIdx = prev.staff.findIndex(
            (s) =>
              s.id === invite.staff.id ||
              (s.username &&
                s.username.toLowerCase() === invite.staff.username.toLowerCase())
          );
          const mergedStaff =
            existingIdx >= 0
              ? prev.staff.map((s, idx) =>
                  idx === existingIdx
                    ? {
                        ...s,
                        ...invite.staff,
                        password: s.password || invite.staff.password,
                        passwordHash: invite.staff.passwordHash || s.passwordHash,
                      }
                    : s
                )
              : [invite.staff, ...prev.staff];

          const next: PortalDatabase = {
            ...prev,
            metaUpdatedAt: Date.now(),
            schoolInfo: {
              ...invite.schoolInfo,
              logoUrl: prev.schoolInfo.logoUrl || invite.schoolInfo.logoUrl,
              stampUrl: prev.schoolInfo.stampUrl || invite.schoolInfo.stampUrl,
            },
            classes: invite.classes.length > 0 ? invite.classes : prev.classes,
            subjects: invite.subjects.length > 0 ? invite.subjects : prev.subjects,
            students: invite.students.length > 0 ? invite.students : prev.students,
            subjectAllocations:
              invite.subjectAllocations.length > 0
                ? invite.subjectAllocations
                : prev.subjectAllocations,
            classTeacherAllocations:
              invite.classTeacherAllocations.length > 0
                ? invite.classTeacherAllocations
                : prev.classTeacherAllocations,
            scoreSettings: invite.scoreSettings || prev.scoreSettings,
            gradeSettings: invite.gradeSettings || prev.gradeSettings,
            staffSettings: invite.staffSettings || prev.staffSettings,
            headSettings: invite.headSettings || prev.headSettings,
            scoreSheets:
              invite.scoreSheets && Object.keys(invite.scoreSheets).length > 0
                ? { ...prev.scoreSheets, ...invite.scoreSheets }
                : prev.scoreSheets,
            staff: mergedStaff,
          };
          dbRef.current = next;
          void pushDbToServer(next);
          return next;
        });

        setSession(null);
        setPendingInviteStaff({
          username: invite.staff.username,
          fullName: invite.staff.fullName,
        });
        window.history.replaceState(
          null,
          '',
          window.location.pathname + window.location.search
        );
        if (active) {
          serverReadyRef.current = true;
        }
        return;
      }

      await refreshFromServer();
      if (active) {
        serverReadyRef.current = true;
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshFromServer]);

  // Refresh latest staff/school DB when returning to Login tab
  useEffect(() => {
    if (session) return;
    const onFocus = () => {
      void refreshFromServer();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [session, refreshFromServer]);

  useEffect(() => {
    try {
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Handle storage quota gracefully
    }

    if (cloudAuthorizedRef.current) {
      if (skipNextServerPushRef.current) {
        skipNextServerPushRef.current = false;
        return;
      }
      const timer = setTimeout(() => {
        const targetSnapshot = dbRef.current;
        if (!cloudAuthorizedRef.current || lastSyncedDbRef.current === targetSnapshot) return;
        syncQueueRef.current = syncQueueRef.current.then(async () => {
          if (!cloudAuthorizedRef.current || lastSyncedDbRef.current === targetSnapshot) return;
          setCloudSyncing(true);
          try {
            await syncPortalChangesToFirestore(lastSyncedDbRef.current, targetSnapshot);
            void pushDbToServer(targetSnapshot);
            lastSyncedDbRef.current = targetSnapshot;
            setLastCloudSyncAt(Date.now());
          } catch (err) {
            setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
          } finally {
            setCloudSyncing(false);
          }
        });
      }, 1000);
      return () => clearTimeout(timer);
    }

    if (!serverReadyRef.current) return;
    if (skipNextServerPushRef.current) {
      skipNextServerPushRef.current = false;
      return;
    }

    const timer = setTimeout(() => {
      void pushDbToServer(db);
    }, 150);

    return () => clearTimeout(timer);
  }, [db]);

  useEffect(() => {
    try {
      if (session) {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      } else {
        localStorage.setItem(SESSION_STORAGE_KEY, 'SIGNED_OUT');
      }
    } catch {
      // Ignore
    }
  }, [session]);

  useEffect(() => {
    if (!session) return;
    try {
      localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, activePage);
      if (
        typeof window !== 'undefined' &&
        !window.location.hash.includes('staff-invite=')
      ) {
        const targetHash = `#page=${activePage}`;
        if (window.location.hash !== targetHash) {
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}${targetHash}`
          );
        }
      }
    } catch {
      // Ignore
    }
  }, [activePage, session]);

  useEffect(() => {
    const onHashChange = () => {
      const fromHash = parsePageFromHash(window.location.hash);
      if (fromHash) {
        setActivePage(fromHash);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Global Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  };

  const currentStaff =
    session?.role === 'staff' && session.staffId
      ? db.staff.find((s) => s.id === session.staffId) || null
      : null;

  // Auth
  const loginAsAdmin = async (
    username: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const latestDb = await refreshFromServer();
    const cleanUser = username.trim().toLowerCase();
    const expectedUser = (latestDb.adminUsername || 'admin').toLowerCase();
    const schoolEmail = (latestDb.schoolInfo.email || '').trim().toLowerCase();
    if (!cleanUser || (cleanUser !== expectedUser && (!schoolEmail || cleanUser !== schoolEmail))) {
      return { ok: false, error: 'Invalid Administrator username.' };
    }
    if (password !== latestDb.adminPassword) {
      return { ok: false, error: 'Invalid Administrator password.' };
    }
    setSession({ role: 'admin', displayName: 'ADMINISTRATOR' });
    setActivePage('dashboard');
    showToast('Signed in as Administrator');
    return { ok: true };
  };

  const loginAsStaff = async (
    identifier: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const latestDb = await refreshFromServer();
    const clean = identifier
      .replace(/^(username|login|staff code|code|name)\s*:\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    const cleanPwd = password.replace(/^password\s*:\s*/i, '').trim();

    if (!clean) {
      return { ok: false, error: 'Please enter your Staff Username or Staff Code.' };
    }

    const cleanAlphaNum = clean.replace(/[^a-z0-9]/g, '');

    let staffMember = latestDb.staff.find((s) => {
      const uname = (s.username || '').trim().toLowerCase();
      const scode = (s.staffCode || '').trim().toLowerCase();
      const scodeAlpha = scode.replace(/[^a-z0-9]/g, '');
      const sname = (s.fullName || '').replace(/\s+/g, ' ').trim().toLowerCase();

      return (
        uname === clean ||
        scode === clean ||
        (cleanAlphaNum.length >= 3 && scodeAlpha === cleanAlphaNum) ||
        sname === clean
      );
    });

    // Fallback: unique first-name / last-name match when unambiguous
    if (!staffMember) {
      const tokenMatches = latestDb.staff.filter((s) =>
        (s.fullName || '')
          .trim()
          .toLowerCase()
          .split(/\s+/)
          .some((part) => part === clean)
      );
      if (tokenMatches.length === 1) {
        staffMember = tokenMatches[0];
      }
    }

    if (!staffMember) {
      return {
        ok: false,
        error:
          latestDb.staff.length === 0
            ? 'No staff accounts exist yet. Sign in as Administrator and employ staff under Admin Panel → Staff.'
            : 'Staff account not found. Check your Staff Username or Staff Code.',
      };
    }

    if ((staffMember.mode || 'Active').toLowerCase() !== 'active') {
      return { ok: false, error: 'This staff account is currently inactive. Ask Admin to activate it.' };
    }

    const storedPwd = (staffMember.password || '').trim();
    const storedHash = (staffMember.passwordHash || '').trim();

    if (!storedPwd && !storedHash) {
      return {
        ok: false,
        error: 'This staff account has no password set. Ask Admin to set one under Staff → Credentials & Password.',
      };
    }

    let passwordMatches = Boolean(storedPwd && storedPwd === cleanPwd);
    if (!passwordMatches && storedHash) {
      const candidateHash = await hashPasswordSha256(cleanPwd);
      passwordMatches = candidateHash === storedHash;
    }

    if (!passwordMatches) {
      return { ok: false, error: 'Incorrect custom staff password.' };
    }

    setPendingInviteStaff(null);
    setSession({
      role: 'staff',
      staffId: staffMember.id,
      displayName: staffMember.fullName,
      impersonatedByAdmin: false,
    });
    setActivePage('subject-assess');
    showToast(`Signed in as ${staffMember.fullName}`);
    return { ok: true };
  };

  const switchToStaffView = (staffId: string) => {
    const staffMember = db.staff.find((s) => s.id === staffId);
    if (!staffMember) return;
    setSession({
      role: 'staff',
      staffId: staffMember.id,
      displayName: staffMember.fullName,
      impersonatedByAdmin: true,
    });
    setActivePage('subject-assess');
    showToast(`Switched to Staff Portal: ${staffMember.fullName}`, 'info');
  };

  const switchBackToAdmin = () => {
    setSession({ role: 'admin', displayName: 'ADMINISTRATOR' });
    setActivePage('dashboard');
    showToast('Returned to Administrator Portal', 'info');
  };

  const logout = () => {
    setSession(null);
    setActivePage('dashboard');
    try {
      localStorage.removeItem(ACTIVE_PAGE_STORAGE_KEY);
      if (typeof window !== 'undefined' && window.location.hash.startsWith('#page=')) {
        window.history.replaceState(
          null,
          '',
          window.location.pathname + window.location.search
        );
      }
    } catch {
      // Ignore
    }
    showToast('Signed out of portal', 'info');
  };

  const changeAdminPassword = (currentPwd: string, newPwd: string) => {
    if (currentPwd !== db.adminPassword) {
      return { ok: false, error: 'Current password is incorrect.' };
    }
    if (newPwd.trim().length < 4) {
      return { ok: false, error: 'New password must be at least 4 characters.' };
    }
    setDb((prev) => ({ ...prev, adminPassword: newPwd.trim() }));
    showToast('Administrator password updated');
    return { ok: true };
  };

  // Students
  const admitStudent = (studentData: Omit<Student, 'id' | 'admittedAt'>): Student => {
    const num = String(db.students.length + 10).padStart(4, '0');
    const newStudent: Student = {
      ...studentData,
      id: `stu-${Date.now()}`,
      serialNumber: studentData.serialNumber.trim() || `S/26/${num}`,
      admittedAt: new Date().toISOString().slice(0, 10),
    };
    setDb((prev) => {
      const genKey = makeClassTermKey(
        prev.schoolInfo.activeSession,
        prev.schoolInfo.activeTerm,
        newStudent.classId
      );
      const nextGenerated = { ...prev.generatedResults };
      delete nextGenerated[genKey];
      return {
        ...prev,
        students: [newStudent, ...prev.students],
        generatedResults: nextGenerated,
      };
    });
    showToast(`Student ${newStudent.lastName} ${newStudent.firstName} admitted`);
    return newStudent;
  };

  const updateStudent = (id: string, patch: Partial<Student>) => {
    setDb((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
    showToast('Student record updated');
  };

  const deleteStudents = (ids: string[]) => {
    const idSet = new Set(ids);
    if (idSet.size === 0) return;

    setDb((prev) => {
      const nextScoreSheets = { ...prev.scoreSheets };
      for (const key of Object.keys(nextScoreSheets)) {
        const sheet = nextScoreSheets[key];
        let changed = false;
        const nextScores = { ...sheet.scores };
        for (const sid of idSet) {
          if (sid in nextScores) {
            delete nextScores[sid];
            changed = true;
          }
        }
        if (changed) {
          nextScoreSheets[key] = { ...sheet, scores: nextScores };
        }
      }

      const nextExtraSheets = { ...prev.extraSheets };
      for (const key of Object.keys(nextExtraSheets)) {
        const sheet = nextExtraSheets[key];
        let changed = false;
        const nextScores = { ...sheet.scores };
        for (const sid of idSet) {
          if (sid in nextScores) {
            delete nextScores[sid];
            changed = true;
          }
        }
        if (changed) {
          nextExtraSheets[key] = { ...sheet, scores: nextScores };
        }
      }

      const nextBehaviours = { ...prev.behaviours };
      for (const key of Object.keys(nextBehaviours)) {
        const studentIdPart = key.split('__').pop();
        if (studentIdPart && idSet.has(studentIdPart)) {
          delete nextBehaviours[key];
        }
      }

      const nextRemarks = { ...prev.remarks };
      for (const key of Object.keys(nextRemarks)) {
        const studentIdPart = key.split('__').pop();
        if (studentIdPart && idSet.has(studentIdPart)) {
          delete nextRemarks[key];
        }
      }

      return {
        ...prev,
        students: prev.students.filter((s) => !idSet.has(s.id)),
        scoreSheets: nextScoreSheets,
        extraSheets: nextExtraSheets,
        behaviours: nextBehaviours,
        remarks: nextRemarks,
      };
    });

    showToast(
      idSet.size === 1 ? 'Student deleted' : `${idSet.size} students deleted`,
      'info'
    );
  };

  const deleteStudent = (id: string) => {
    deleteStudents([id]);
  };

  const toggleStudentMode = (id: string) => {
    setDb((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === id ? { ...s, mode: s.mode === 'Active' ? 'Suspended' : 'Active' } : s
      ),
    }));
  };

  const updateStudentSubjects = (studentId: string, subjectIds: string[]) => {
    setDb((prev) => ({
      ...prev,
      students: prev.students.map((s) => {
        if (s.id !== studentId) return s;
        const cls = prev.classes.find((c) => c.id === s.classId);
        const classSubs = cls?.subjectIds || [];
        const excludedSubjectIds = classSubs.filter((id) => !subjectIds.includes(id));
        return { ...s, subjectIds, excludedSubjectIds };
      }),
    }));
    showToast('Student subjects updated (only affects this student)');
  };

  const toggleStudentSubjectExclusion = (
    studentId: string,
    subjectId: string,
    offered: boolean
  ) => {
    const stu = db.students.find((s) => s.id === studentId);
    if (
      stu &&
      db.generatedResults[
        makeClassTermKey(db.schoolInfo.activeSession, db.schoolInfo.activeTerm, stu.classId)
      ]?.status === 'Ready'
    ) {
      showToast(
        'Result for this class is generated and locked. Re-open it on Generate Result to edit.',
        'error'
      );
      return;
    }
    const sub = db.subjects.find((sb) => sb.id === subjectId);
    const stuName = stu ? getStudentFullName(stu) : 'Student';
    const subName = sub?.name || 'Subject';

    setDb((prev) => ({
      ...prev,
      students: prev.students.map((s) => {
        if (s.id !== studentId) return s;
        const cls = prev.classes.find((c) => c.id === s.classId);
        const currentOffered = getStudentOfferedSubjectIds(s, cls);
        const currentExcluded = new Set(s.excludedSubjectIds || []);

        if (offered) {
          currentExcluded.delete(subjectId);
          const nextSubjects = currentOffered.includes(subjectId)
            ? currentOffered
            : [...currentOffered, subjectId];
          return {
            ...s,
            subjectIds: nextSubjects,
            excludedSubjectIds: Array.from(currentExcluded),
          };
        } else {
          currentExcluded.add(subjectId);
          const nextSubjects = currentOffered.filter((id) => id !== subjectId);
          return {
            ...s,
            subjectIds: nextSubjects,
            excludedSubjectIds: Array.from(currentExcluded),
          };
        }
      }),
    }));

    showToast(
      offered
        ? `Restored ${subName} for ${stuName}`
        : `Removed ${subName} from ${stuName} only (other students unaffected)`
    );
  };

  const updateStudentResultSetting = (studentId: string, resultSetting: StudentResultSetting) => {
    setDb((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === studentId ? { ...s, resultSetting } : s)),
    }));
    showToast('Student result settings saved');
  };

  const bulkPromoteStudents = (fromClassId: string, toClassId: string): number => {
    const targetClass = db.classes.find((c) => c.id === toClassId);
    if (!targetClass) return 0;
    let count = 0;
    setDb((prev) => ({
      ...prev,
      students: prev.students.map((s) => {
        if (s.classId === fromClassId && s.mode === 'Active') {
          count++;
          return {
            ...s,
            classId: toClassId,
            subclass: 'NONE',
            type: 'OLD',
            subjectIds: targetClass.subjectIds,
          };
        }
        return s;
      }),
    }));
    showToast(`Promoted students to ${targetClass.name}`);
    return count;
  };

  // Parents
  const admitParent = (parentData: Omit<Parent, 'id'>): Parent => {
    const newParent: Parent = {
      ...parentData,
      id: `par-${Date.now()}`,
    };
    setDb((prev) => ({ ...prev, parents: [newParent, ...prev.parents] }));
    showToast(`Parent ${newParent.fullName} added`);
    return newParent;
  };

  const updateParent = (id: string, patch: Partial<Parent>) => {
    setDb((prev) => ({
      ...prev,
      parents: prev.parents.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
    showToast('Parent record updated');
  };

  const deleteParent = (id: string) => {
    setDb((prev) => ({
      ...prev,
      parents: prev.parents.filter((p) => p.id !== id),
      students: prev.students.map((s) => (s.parentId === id ? { ...s, parentId: null } : s)),
    }));
    showToast('Parent removed', 'info');
  };

  const linkStudentParent = (studentId: string, parentId: string | null) => {
    setDb((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === studentId ? { ...s, parentId } : s)),
    }));
    showToast(parentId ? 'Parent linked to student' : 'Parent unlinked');
  };

  // Staff
  const employStaff = (staffData: Omit<Staff, 'id' | 'employedAt'>): Staff => {
    const codeNum = String(db.staff.length + 1).padStart(3, '0');
    const newStaff: Staff = {
      ...staffData,
      id: `stf-${Date.now()}`,
      staffCode: staffData.staffCode.trim() || `STF/${codeNum}`,
      employedAt: new Date().toISOString().slice(0, 10),
    };
    setDb((prev) => ({ ...prev, staff: [newStaff, ...prev.staff] }));
    showToast(`Employed ${newStaff.fullName} with custom password`);
    return newStaff;
  };

  const updateStaff = (id: string, patch: Partial<Staff>) => {
    setDb((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
    showToast('Staff record updated');
  };

  const deleteStaff = (id: string) => {
    setDb((prev) => ({
      ...prev,
      staff: prev.staff.filter((s) => s.id !== id),
      subjectAllocations: prev.subjectAllocations.filter((a) => a.staffId !== id),
      classTeacherAllocations: prev.classTeacherAllocations.filter((a) => a.staffId !== id),
    }));
    showToast('Staff removed', 'info');
  };

  const toggleStaffMode = (id: string) => {
    setDb((prev) => ({
      ...prev,
      staff: prev.staff.map((s) =>
        s.id === id ? { ...s, mode: s.mode === 'Active' ? 'Inactive' : 'Active' } : s
      ),
    }));
  };

  const updateStaffPassword = (staffId: string, newPassword: string) => {
    setDb((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === staffId ? { ...s, password: newPassword } : s)),
    }));
    showToast('Staff custom password updated');
  };

  const assignSubjectTeacher = (classId: string, subjectId: string, staffId: string) => {
    setDb((prev) => {
      const existingIdx = prev.subjectAllocations.findIndex(
        (a) => a.classId === classId && a.subjectId === subjectId
      );
      if (existingIdx >= 0) {
        const updated = [...prev.subjectAllocations];
        updated[existingIdx] = { ...updated[existingIdx], staffId };
        return { ...prev, subjectAllocations: updated };
      }
      return {
        ...prev,
        subjectAllocations: [
          ...prev.subjectAllocations,
          { id: `alloc-${Date.now()}`, classId, subjectId, staffId },
        ],
      };
    });
    showToast('Subject teacher assigned');
  };

  const removeSubjectAllocation = (allocationId: string) => {
    setDb((prev) => ({
      ...prev,
      subjectAllocations: prev.subjectAllocations.filter((a) => a.id !== allocationId),
    }));
    showToast('Subject teacher unassigned', 'info');
  };

  const assignClassTeacher = (classId: string, subclass: string, staffId: string) => {
    setDb((prev) => {
      const existingIdx = prev.classTeacherAllocations.findIndex(
        (a) => a.classId === classId && a.subclass === subclass
      );
      if (existingIdx >= 0) {
        const updated = [...prev.classTeacherAllocations];
        updated[existingIdx] = { ...updated[existingIdx], staffId };
        return { ...prev, classTeacherAllocations: updated };
      }
      return {
        ...prev,
        classTeacherAllocations: [
          ...prev.classTeacherAllocations,
          { id: `ct-${Date.now()}`, classId, subclass, staffId },
        ],
      };
    });
    showToast('Class teacher assigned');
  };

  const removeClassTeacherAllocation = (allocationId: string) => {
    setDb((prev) => ({
      ...prev,
      classTeacherAllocations: prev.classTeacherAllocations.filter((a) => a.id !== allocationId),
    }));
    showToast('Class teacher removed', 'info');
  };

  // Classes & Subjects
  const addClass = (name: string, group: ClassGroup, promotionalAverage: number): SchoolClass => {
    const newClass: SchoolClass = {
      id: `cls-${Date.now()}`,
      name: name.toUpperCase().trim(),
      group,
      promotionalAverage,
      enabledTerms: ['1st Term', '2nd Term', '3rd Term'],
      subclasses: [],
      subjectIds: [],
    };
    setDb((prev) => ({ ...prev, classes: [...prev.classes, newClass] }));
    showToast(`Class ${newClass.name} created`);
    return newClass;
  };

  const updateClass = (id: string, patch: Partial<SchoolClass>) => {
    setDb((prev) => ({
      ...prev,
      classes: prev.classes.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
    showToast('Class updated');
  };

  const deleteClass = (id: string) => {
    setDb((prev) => ({
      ...prev,
      classes: prev.classes.filter((c) => c.id !== id),
      subjectAllocations: prev.subjectAllocations.filter((a) => a.classId !== id),
      classTeacherAllocations: prev.classTeacherAllocations.filter((a) => a.classId !== id),
    }));
    showToast('Class deleted', 'info');
  };

  const addSubclassToClass = (classId: string, subclassName: string) => {
    const clean = subclassName.toUpperCase().trim();
    if (!clean) return;
    setDb((prev) => ({
      ...prev,
      classes: prev.classes.map((c) =>
        c.id === classId && !c.subclasses.includes(clean)
          ? { ...c, subclasses: [...c.subclasses, clean] }
          : c
      ),
    }));
    showToast(`Subclass ${clean} assigned`);
  };

  const removeSubclassFromClass = (classId: string, subclassName: string) => {
    setDb((prev) => ({
      ...prev,
      classes: prev.classes.map((c) =>
        c.id === classId
          ? { ...c, subclasses: c.subclasses.filter((s) => s !== subclassName) }
          : c
      ),
    }));
  };

  const toggleClassTerm = (classId: string, term: TermName) => {
    setDb((prev) => ({
      ...prev,
      classes: prev.classes.map((c) => {
        if (c.id !== classId) return c;
        const exists = c.enabledTerms.includes(term);
        return {
          ...c,
          enabledTerms: exists
            ? c.enabledTerms.filter((t) => t !== term)
            : [...c.enabledTerms, term],
        };
      }),
    }));
  };

  const updateClassSubjects = (classId: string, subjectIds: string[]) => {
    setDb((prev) => {
      const oldClass = prev.classes.find((c) => c.id === classId);
      const oldSubs = oldClass?.subjectIds || [];
      const addedSubs = subjectIds.filter((id) => !oldSubs.includes(id));
      const removedSet = new Set(oldSubs.filter((id) => !subjectIds.includes(id)));

      const nextGenerated = { ...prev.generatedResults };
      if (addedSubs.length > 0) {
        const genKey = makeClassTermKey(
          prev.schoolInfo.activeSession,
          prev.schoolInfo.activeTerm,
          classId
        );
        delete nextGenerated[genKey];
      }

      return {
        ...prev,
        classes: prev.classes.map((c) => (c.id === classId ? { ...c, subjectIds } : c)),
        generatedResults: nextGenerated,
        students: prev.students.map((stu) => {
          if (stu.classId !== classId) return stu;
          const excluded = new Set(stu.excludedSubjectIds || []);
          const current = getStudentOfferedSubjectIds(stu, oldClass).filter(
            (id) => !removedSet.has(id)
          );
          for (const addId of addedSubs) {
            if (!excluded.has(addId) && !current.includes(addId)) {
              current.push(addId);
            }
          }
          return {
            ...stu,
            subjectIds: current,
            excludedSubjectIds: Array.from(excluded).filter((id) => subjectIds.includes(id)),
          };
        }),
      };
    });
    showToast('Class subjects allocated');
  };

  const addSubject = (
    name: string,
    shortForm: string,
    group: SubjectGroup
  ): Subject => {
    const newSubject: Subject = {
      id: `sub-${Date.now()}`,
      name: name.toUpperCase().trim(),
      shortForm: shortForm.toUpperCase().trim() || name.toUpperCase().slice(0, 6),
      group,
    };
    setDb((prev) => ({ ...prev, subjects: [newSubject, ...prev.subjects] }));
    showToast(`Subject ${newSubject.name} created`);
    return newSubject;
  };

  const updateSubject = (id: string, patch: Partial<Subject>) => {
    setDb((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
    showToast('Subject updated');
  };

  const deleteSubject = (id: string) => {
    setDb((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== id),
      classes: prev.classes.map((c) => ({
        ...c,
        subjectIds: c.subjectIds.filter((sid) => sid !== id),
      })),
    }));
    showToast('Subject deleted', 'info');
  };

  // Result Computation & Settings
  const saveSubjectScores = (
    sessionName: string,
    term: TermName,
    classId: string,
    subjectId: string,
    scores: Record<string, StudentScoreEntry>,
    status: 'Draft' | 'Submitted'
  ) => {
    const key = makeSheetKey(sessionName, term, classId, subjectId);
    const genKey = makeClassTermKey(sessionName, term, classId);
    if (db.generatedResults[genKey]?.status === 'Ready') {
      showToast(
        'Result for this class is generated and locked. Re-open it on Generate Result to edit.',
        'error'
      );
      return;
    }
    setDb((prev) => {
      const nextGenerated = { ...prev.generatedResults };
      if (status !== 'Submitted') {
        delete nextGenerated[genKey];
      }
      return {
        ...prev,
        generatedResults: nextGenerated,
        scoreSheets: {
          ...prev.scoreSheets,
          [key]: {
            key,
            session: sessionName,
            term,
            classId,
            subjectId,
            status,
            updatedBy: session?.displayName || 'ADMINISTRATOR',
            updatedAt: new Date().toISOString(),
            scores,
          },
        },
      };
    });
    showToast(status === 'Submitted' ? 'Scores submitted successfully' : 'Score draft saved');
  };

  const saveSingleStudentScores = (
    sessionName: string,
    term: TermName,
    classId: string,
    studentId: string,
    subjectScores: Record<string, StudentScoreEntry>,
    status: 'Draft' | 'Submitted'
  ) => {
    const genKey = makeClassTermKey(sessionName, term, classId);
    if (db.generatedResults[genKey]?.status === 'Ready') {
      showToast(
        'Result for this class is generated and locked. Re-open it on Generate Result to edit.',
        'error'
      );
      return;
    }
    setDb((prev) => {
      const nextSheets = { ...prev.scoreSheets };
      const nextGenerated = { ...prev.generatedResults };
      if (status !== 'Submitted') {
        delete nextGenerated[genKey];
      }
      for (const [subjectId, entry] of Object.entries(subjectScores)) {
        const key = makeSheetKey(sessionName, term, classId, subjectId);
        const existing = nextSheets[key];
        const nextStatus =
          existing?.status === 'Submitted' && status === 'Draft' ? 'Submitted' : status;
        nextSheets[key] = {
          key,
          session: sessionName,
          term,
          classId,
          subjectId,
          status: nextStatus,
          updatedBy: session?.displayName || 'ADMINISTRATOR',
          updatedAt: new Date().toISOString(),
          scores: {
            ...(existing?.scores || {}),
            [studentId]: entry,
          },
        };
      }
      return {
        ...prev,
        generatedResults: nextGenerated,
        scoreSheets: nextSheets,
      };
    });
    showToast(
      status === 'Submitted'
        ? 'Student subject scores submitted'
        : 'Student score draft saved'
    );
  };

  const saveExtraScores = (
    sessionName: string,
    term: TermName,
    classId: string,
    subjectId: string,
    title: string,
    maxScore: number,
    scores: Record<string, number>
  ) => {
    const key = makeSheetKey(sessionName, term, classId, subjectId);
    const genKey = makeClassTermKey(sessionName, term, classId);
    if (db.generatedResults[genKey]?.status === 'Ready') {
      showToast(
        'Result for this class is generated and locked. Re-open it on Generate Result to edit.',
        'error'
      );
      return;
    }
    setDb((prev) => ({
      ...prev,
      extraSheets: {
        ...prev.extraSheets,
        [key]: {
          key,
          session: sessionName,
          term,
          classId,
          subjectId,
          title,
          maxScore,
          scores,
          updatedAt: new Date().toISOString(),
        },
      },
    }));
    showToast('Extra assessment scores saved');
  };

  const saveStudentBehaviour = (
    sessionName: string,
    term: TermName,
    studentId: string,
    record: Omit<StudentBehaviourRecord, 'key'>
  ) => {
    const stu = db.students.find((s) => s.id === studentId);
    if (
      stu &&
      db.generatedResults[makeClassTermKey(sessionName, term, stu.classId)]?.status === 'Ready'
    ) {
      showToast(
        'Result for this class is generated and locked. Re-open it on Generate Result to edit.',
        'error'
      );
      return;
    }
    const key = makeStudentTermKey(sessionName, term, studentId);
    setDb((prev) => ({
      ...prev,
      behaviours: {
        ...prev.behaviours,
        [key]: { key, ...record },
      },
    }));
    showToast('Behaviour & attendance saved');
  };

  const saveStudentRemark = (
    sessionName: string,
    term: TermName,
    studentId: string,
    record: Omit<StudentRemarkRecord, 'key'>
  ) => {
    const stu = db.students.find((s) => s.id === studentId);
    if (
      stu &&
      db.generatedResults[makeClassTermKey(sessionName, term, stu.classId)]?.status === 'Ready'
    ) {
      showToast(
        'Result for this class is generated and locked. Re-open it on Generate Result to edit.',
        'error'
      );
      return;
    }
    const key = makeStudentTermKey(sessionName, term, studentId);
    setDb((prev) => ({
      ...prev,
      remarks: {
        ...prev.remarks,
        [key]: { key, ...record },
      },
    }));
    showToast('Student remarks saved');
  };

  const generateClassResult = (
    sessionName: string,
    term: TermName,
    classId: string
  ): { ok: boolean; error?: string } => {
    const cls = db.classes.find((c) => c.id === classId);
    const summary = computeClassResults(db, sessionName, term, classId);
    if (!summary || !summary.isComplete) {
      const reason =
        summary?.incompleteReasons[0] ||
        'All subjects and student scores must be completed and submitted before generating.';
      showToast(`Cannot generate ${cls?.name || 'class'} result: ${reason}`, 'error');
      return { ok: false, error: reason };
    }
    const key = makeClassTermKey(sessionName, term, classId);
    setDb((prev) => ({
      ...prev,
      generatedResults: {
        ...prev.generatedResults,
        [key]: {
          key,
          session: sessionName,
          term,
          classId,
          status: 'Ready',
          generatedAt: new Date().toISOString(),
          generatedBy: session?.displayName || 'ADMINISTRATOR',
        },
      },
    }));
    showToast(`Results assembled & generated for ${cls?.name || 'class'}`);
    return { ok: true };
  };

  const unpublishClassResult = (sessionName: string, term: TermName, classId: string) => {
    const key = makeClassTermKey(sessionName, term, classId);
    setDb((prev) => {
      const next = { ...prev.generatedResults };
      delete next[key];
      return { ...prev, generatedResults: next };
    });
    showToast('Class result re-opened for editing', 'info');
  };

  const updateScoreSettings = (group: ClassGroup, components: ScoreComponentConfig[]) => {
    setDb((prev) => ({
      ...prev,
      scoreSettings: { ...prev.scoreSettings, [group]: components },
    }));
    showToast(`Score configuration updated for ${group}`);
  };

  const updateGradeSettings = (group: ClassGroup, rules: GradeRule[]) => {
    setDb((prev) => ({
      ...prev,
      gradeSettings: { ...prev.gradeSettings, [group]: rules },
    }));
    showToast(`Grade scale updated for ${group}`);
  };

  const updateStaffSettings = (staffSettings: StaffPortalSettings) => {
    setDb((prev) => ({ ...prev, staffSettings }));
    showToast('Staff permissions & settings saved');
  };

  const updateHeadSettings = (headSettings: SchoolHeadSettings) => {
    setDb((prev) => ({ ...prev, headSettings }));
    showToast('School Head settings saved');
  };

  // School & Extras
  const updateSchoolInfo = (patch: Partial<SchoolInfo>) => {
    setDb((prev) => ({ ...prev, schoolInfo: { ...prev.schoolInfo, ...patch } }));
    showToast('School configuration updated');
  };

  const switchSessionTerm = (sessionName: string, term: TermName) => {
    setDb((prev) => ({
      ...prev,
      schoolInfo: { ...prev.schoolInfo, activeSession: sessionName, activeTerm: term },
    }));
    showToast(`Switched active term to ${sessionName} ${term}`);
  };

  const addAcademicSession = (sessionName: string) => {
    const clean = sessionName.trim();
    if (!clean) return;
    setDb((prev) => ({
      ...prev,
      schoolInfo: {
        ...prev.schoolInfo,
        availableSessions: prev.schoolInfo.availableSessions.includes(clean)
          ? prev.schoolInfo.availableSessions
          : [...prev.schoolInfo.availableSessions, clean],
      },
    }));
    showToast(`Session ${clean} added`);
  };

  const addSmsUnits = (units: number) => {
    if (units <= 0) return;
    setDb((prev) => ({
      ...prev,
      smsUnits: prev.smsUnits + units,
    }));
    showToast(`Added ${units} SMS units to balance`);
  };

  const addPost = (post: Omit<PortalPost, 'id' | 'createdAt' | 'likes'>) => {
    const newPost: PortalPost = {
      ...post,
      id: `post-${Date.now()}`,
      createdAt: new Date().toISOString(),
      likes: 0,
    };
    setDb((prev) => ({ ...prev, posts: [newPost, ...prev.posts] }));
    showToast('Announcement published');
  };

  const likePost = (id: string) => {
    setDb((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === id ? { ...p, likes: p.likes + 1 } : p)),
    }));
  };

  const deletePost = (id: string) => {
    setDb((prev) => ({
      ...prev,
      posts: prev.posts.filter((p) => p.id !== id),
    }));
  };

  const sendSms = (recipientGroup: string, recipientCount: number, message: string): boolean => {
    if (db.smsUnits < recipientCount) {
      showToast('Insufficient SMS units. Use Top Up SMS Units to add credits.', 'error');
      return false;
    }
    setDb((prev) => ({
      ...prev,
      smsUnits: Math.max(0, prev.smsUnits - recipientCount),
      smsLogs: [
        {
          id: `sms-${Date.now()}`,
          recipientGroup,
          recipientCount,
          message,
          unitsUsed: recipientCount,
          sentAt: new Date().toISOString(),
        },
        ...prev.smsLogs,
      ],
    }));
    showToast(`SMS queued & logged for ${recipientCount} recipient(s)`);
    return true;
  };

  const addAdmissionInquiry = (inq: Omit<AdmissionInquiry, 'id' | 'status' | 'submittedAt'>) => {
    const entry: AdmissionInquiry = {
      ...inq,
      id: `adm-${Date.now()}`,
      status: 'Pending',
      submittedAt: new Date().toISOString().slice(0, 10),
    };
    setDb((prev) => ({ ...prev, admissionInquiries: [entry, ...prev.admissionInquiries] }));
    showToast('Admission inquiry logged');
  };

  const approveAdmissionInquiry = (id: string) => {
    const inq = db.admissionInquiries.find((i) => i.id === id);
    if (!inq) return;
    const parts = inq.applicantName.trim().split(/\s+/);
    const lastName = parts[0] || inq.applicantName;
    const firstName = parts.slice(1).join(' ') || 'STUDENT';
    const targetCls = db.classes.find((c) => c.id === inq.desiredClassId);
    const num = String(db.students.length + 10).padStart(4, '0');

    const newStu: Student = {
      id: `stu-${Date.now()}`,
      serialNumber: `S/26/${num}`,
      lastName: lastName.toUpperCase(),
      firstName: firstName.toUpperCase(),
      otherName: '',
      classId: inq.desiredClassId,
      subclass: 'NONE',
      email: inq.parentEmail,
      gender: inq.gender,
      religion: 'CHRISTIANITY',
      dateOfBirth: inq.dateOfBirth,
      type: 'NEW',
      passportUrl: '',
      medicalInfo: '',
      parentId: null,
      subjectIds: targetCls?.subjectIds || [],
      mode: 'Active',
      resultSetting: { exemptFromPosition: false, holdResult: false, specialNote: '' },
      admittedAt: new Date().toISOString().slice(0, 10),
    };

    setDb((prev) => ({
      ...prev,
      students: [newStu, ...prev.students],
      admissionInquiries: prev.admissionInquiries.map((i) =>
        i.id === id ? { ...i, status: 'Approved' } : i
      ),
    }));
    showToast(`${inq.applicantName} approved and admitted to ${targetCls?.name || 'class'}`);
  };

  const declineAdmissionInquiry = (id: string) => {
    setDb((prev) => ({
      ...prev,
      admissionInquiries: prev.admissionInquiries.map((i) =>
        i.id === id ? { ...i, status: 'Declined' } : i
      ),
    }));
    showToast('Admission inquiry declined', 'info');
  };

  const saveCbtAssessment = (cbt: CbtAssessment) => {
    setDb((prev) => {
      const exists = prev.cbtAssessments.some((item) => item.id === cbt.id);
      return {
        ...prev,
        cbtAssessments: exists
          ? prev.cbtAssessments.map((item) => (item.id === cbt.id ? cbt : item))
          : [cbt, ...prev.cbtAssessments],
      };
    });
    showToast('CBT assessment saved');
  };

  const deleteCbtAssessment = (id: string) => {
    setDb((prev) => ({
      ...prev,
      cbtAssessments: prev.cbtAssessments.filter((item) => item.id !== id),
    }));
    showToast('CBT assessment removed', 'info');
  };

  const markNotificationRead = (id: string) => {
    setDb((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const markAllNotificationsRead = () => {
    setDb((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  };

  const importDatabase = (data: PortalDatabase) => {
    const prevSnapshot = lastSyncedDbRef.current;
    const hydrated = {
      ...hydrateDatabase(data),
      metaUpdatedAt: Date.now(),
    };
    if (cloudAuthorizedRef.current) {
      skipNextServerPushRef.current = true;
      setDbRaw(hydrated);
      dbRef.current = hydrated;
      void pushDbToServer(hydrated);
      syncQueueRef.current = syncQueueRef.current.then(async () => {
        setCloudSyncing(true);
        try {
          await pushFullDatabaseToFirestore(hydrated, prevSnapshot);
          lastSyncedDbRef.current = hydrated;
          setLastCloudSyncAt(Date.now());
        } catch (err) {
          setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
        } finally {
          setCloudSyncing(false);
        }
      });
    } else {
      setDbRaw(hydrated);
      dbRef.current = hydrated;
      void pushDbToServer(hydrated);
    }
    showToast('Portal database restored from backup');
  };

  const resetDemoData = () => {
    const prevSnapshot = lastSyncedDbRef.current;
    const fresh: PortalDatabase = {
      ...INITIAL_PORTAL_DATA,
      metaUpdatedAt: Date.now(),
    };
    skipNextServerPushRef.current = true;
    setDbRaw(fresh);
    dbRef.current = fresh;
    void pushDbToServer(fresh);
    if (cloudAuthorizedRef.current) {
      syncQueueRef.current = syncQueueRef.current.then(async () => {
        setCloudSyncing(true);
        try {
          await pushFullDatabaseToFirestore(fresh, prevSnapshot);
          lastSyncedDbRef.current = fresh;
          setLastCloudSyncAt(Date.now());
        } catch (err) {
          setFatalCloudError(err instanceof Error ? err : new Error(String(err)));
        } finally {
          setCloudSyncing(false);
        }
      });
    }
    showToast('All portal data cleared', 'info');
  };

  if (fatalCloudError) {
    throw fatalCloudError;
  }

  return (
    <PortalContext.Provider
      value={{
        db,
        session,
        activePage,
        setActivePage,
        sidebarOpen,
        setSidebarOpen,
        commandPaletteOpen,
        setCommandPaletteOpen,
        toasts,
        showToast,
        cloudAuthReady,
        firebaseUser,
        cloudAuthorized,
        cloudSyncing,
        cloudError,
        lastCloudSyncAt,
        connectCloudDatabase,
        disconnectCloudDatabase,
        loginAsAdmin,
        loginAsStaff,
        refreshFromServer,
        pendingInviteStaff,
        clearPendingInviteStaff: () => setPendingInviteStaff(null),
        switchToStaffView,
        switchBackToAdmin,
        logout,
        changeAdminPassword,
        currentStaff,
        admitStudent,
        updateStudent,
        deleteStudent,
        deleteStudents,
        toggleStudentMode,
        updateStudentSubjects,
        toggleStudentSubjectExclusion,
        updateStudentResultSetting,
        bulkPromoteStudents,
        admitParent,
        updateParent,
        deleteParent,
        linkStudentParent,
        employStaff,
        updateStaff,
        deleteStaff,
        toggleStaffMode,
        updateStaffPassword,
        assignSubjectTeacher,
        removeSubjectAllocation,
        assignClassTeacher,
        removeClassTeacherAllocation,
        addClass,
        updateClass,
        deleteClass,
        addSubclassToClass,
        removeSubclassFromClass,
        toggleClassTerm,
        updateClassSubjects,
        addSubject,
        updateSubject,
        deleteSubject,
        saveSubjectScores,
        saveSingleStudentScores,
        saveExtraScores,
        saveStudentBehaviour,
        saveStudentRemark,
        generateClassResult,
        unpublishClassResult,
        updateScoreSettings,
        updateGradeSettings,
        updateStaffSettings,
        updateHeadSettings,
        updateSchoolInfo,
        switchSessionTerm,
        addAcademicSession,
        addSmsUnits,
        addPost,
        likePost,
        deletePost,
        sendSms,
        addAdmissionInquiry,
        approveAdmissionInquiry,
        declineAdmissionInquiry,
        saveCbtAssessment,
        deleteCbtAssessment,
        markNotificationRead,
        markAllNotificationsRead,
        importDatabase,
        resetDemoData,
      }}
    >
      {children}
    </PortalContext.Provider>
  );
};

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used inside PortalProvider');
  return ctx;
}
