import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { DEFAULT_SPECIAL_GRADE_RULES, INITIAL_PORTAL_DATA } from '../data/seedData';
import {
  AdmissionInquiry,
  AuthSession,
  CbtAssessment,
  ClassGroup,
  FeePaymentRecord,
  FeeStructureItem,
  GradeRule,
  InventoryItem,
  InventoryTransaction,
  Parent,
  PortalDatabase,
  PortalNotification,
  PortalPageId,
  PortalPost,
  SchoolClass,
  SchoolExpenseRecord,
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
import {
  calculateDatabaseRichnessScore,
  hashPasswordSha256,
  mergePortalDatabases,
  parseStaffInviteHash,
  shrinkOversizedDataUrl,
} from '../utils/portalSync';
import {
  broadcastPortalSync,
  fetchPortalDbFromSupabase,
  fetchPortalVersionFromSupabase,
  isSupabaseClientConfigured,
  savePortalDbToSupabase,
  subscribePortalDbChanges,
} from '../utils/supabaseClient';

const DB_STORAGE_KEY = 'glolight_exam_portal_db_v2';
const DIRTY_STORAGE_KEY = 'glolight_exam_portal_dirty_v1';
const LEGACY_DB_STORAGE_KEY = 'glolight_exam_portal_db_v1';
const SESSION_STORAGE_KEY = 'glolight_exam_portal_session_v1';
const ACTIVE_PAGE_STORAGE_KEY = 'glolight_exam_portal_active_page_v1';
const LOCAL_BROADCAST_CHANNEL = 'glolight_portal_db_sync';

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
  'annual-result',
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
  'inventory',
  'finance',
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
  loginAsAdmin: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginAsStaff: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  refreshFromServer: () => Promise<PortalDatabase>;
  syncWithServer: () => Promise<{
    ok: boolean;
    source?: string;
    supabaseConfigured?: boolean;
    supabaseSaved?: boolean;
    error?: string;
  }>;
  pendingInviteStaff: { username: string; fullName: string } | null;
  clearPendingInviteStaff: () => void;
  supabaseSetupGuide: { error: string; sqlSchema: string } | null;
  dismissSupabaseSetupGuide: () => void;
  switchToStaffView: (staffId: string) => void;
  switchBackToAdmin: () => void;
  logout: () => void;
  changeAdminPassword: (currentPwd: string, newPwd: string) => { ok: boolean; error?: string };
  currentStaff: Staff | null;

  // Students
  admitStudent: (student: Omit<Student, 'id' | 'admittedAt'>) => Student | null;
  updateStudent: (id: string, patch: Partial<Student>) => void;
  deleteStudent: (id: string) => void;
  deleteStudents: (ids: string[]) => void;
  toggleStudentMode: (id: string) => void;
  updateStudentSubjects: (studentId: string, subjectIds: string[]) => void;
  toggleStudentSubjectExclusion: (studentId: string, subjectId: string, offered: boolean) => void;
  updateStudentResultSetting: (studentId: string, setting: StudentResultSetting) => void;
  toggleSpecialStudent: (studentId: string) => void;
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
  deleteStaffMembers: (ids: string[]) => void;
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
    status: 'Draft' | 'Submitted',
    options?: {
      silent?: boolean;
      preserveSubmittedStatus?: boolean;
      editedStudentIds?: string[];
    }
  ) => void;
  saveSingleStudentScores: (
    sessionName: string,
    term: TermName,
    classId: string,
    studentId: string,
    subjectScores: Record<string, StudentScoreEntry>,
    status: 'Draft' | 'Submitted',
    options?: { silent?: boolean }
  ) => void;
  bulkApplyUploadedScores: (
    sessionName: string,
    term: TermName,
    items: {
      classId: string;
      subjectId: string;
      studentId: string;
      entry: Partial<StudentScoreEntry>;
    }[],
    status: 'Draft' | 'Submitted'
  ) => { appliedCount: number; sheetsUpdated: number; skippedLockedCount: number };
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
    record: Omit<StudentBehaviourRecord, 'key'>,
    options?: { silent?: boolean }
  ) => void;
  saveBulkBehaviours: (
    sessionName: string,
    term: TermName,
    classId: string,
    records: Record<string, Omit<StudentBehaviourRecord, 'key'>>,
    options?: { silent?: boolean }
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
  updateSpecialGradeSettings: (rules: GradeRule[]) => void;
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
  saveInventoryItem: (item: InventoryItem) => void;
  deleteInventoryItem: (id: string) => void;
  recordInventoryTransaction: (tx: InventoryTransaction) => void;
  saveFeeStructure: (item: FeeStructureItem) => void;
  deleteFeeStructure: (id: string) => void;
  recordFeePayment: (payment: FeePaymentRecord) => void;
  deleteFeePayment: (id: string) => void;
  saveExpense: (expense: SchoolExpenseRecord) => void;
  deleteExpense: (id: string) => void;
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
    classes: (Array.isArray(rest.classes) && rest.classes.length > 0
      ? rest.classes
      : INITIAL_PORTAL_DATA.classes
    ).map((c) => ({
      ...c,
      subjectIds: Array.isArray(c.subjectIds) ? c.subjectIds : [],
      subclasses: Array.isArray(c.subclasses) ? c.subclasses : [],
      enabledTerms:
        Array.isArray(c.enabledTerms) && c.enabledTerms.length > 0
          ? c.enabledTerms
          : ['1st Term', '2nd Term', '3rd Term'],
    })),
    subjects:
      Array.isArray(rest.subjects) && rest.subjects.length > 0
        ? rest.subjects
        : INITIAL_PORTAL_DATA.subjects,
    students: (Array.isArray(rest.students) && rest.students.length > 0
      ? rest.students
      : INITIAL_PORTAL_DATA.students
    ).map((s) => {
      const isSpecial = Boolean(s.isSpecialStudent);
      return {
        ...s,
        excludedSubjectIds: Array.isArray(s.excludedSubjectIds) ? s.excludedSubjectIds : [],
        subjectIds: Array.isArray(s.subjectIds) ? s.subjectIds : [],
        passportUrl: typeof s.passportUrl === 'string' ? s.passportUrl : '',
        mode: s.mode || 'Active',
        isSpecialStudent: isSpecial,
        resultSetting: {
          exemptFromPosition: isSpecial ? true : Boolean(s.resultSetting?.exemptFromPosition),
          holdResult: Boolean(s.resultSetting?.holdResult),
          specialNote: s.resultSetting?.specialNote || '',
        },
      };
    }),
    specialGradeSettings:
      Array.isArray(rest.specialGradeSettings) && rest.specialGradeSettings.length > 0
        ? rest.specialGradeSettings
        : DEFAULT_SPECIAL_GRADE_RULES.map((r) => ({ ...r })),
    staff:
      Array.isArray(rest.staff) && rest.staff.length > 0
        ? rest.staff
        : INITIAL_PORTAL_DATA.staff,
    scoreSheets:
      rest.scoreSheets && Object.keys(rest.scoreSheets).length > 0
        ? rest.scoreSheets
        : INITIAL_PORTAL_DATA.scoreSheets,
    inventory: Array.isArray(rest.inventory) ? rest.inventory : INITIAL_PORTAL_DATA.inventory,
    inventoryTransactions: Array.isArray(rest.inventoryTransactions)
      ? rest.inventoryTransactions
      : INITIAL_PORTAL_DATA.inventoryTransactions,
    feeStructures: Array.isArray(rest.feeStructures)
      ? rest.feeStructures
      : INITIAL_PORTAL_DATA.feeStructures,
    feePayments: Array.isArray(rest.feePayments)
      ? rest.feePayments
      : INITIAL_PORTAL_DATA.feePayments,
    expenses: Array.isArray(rest.expenses)
      ? rest.expenses
      : INITIAL_PORTAL_DATA.expenses,
    headSettings: {
      ...INITIAL_PORTAL_DATA.headSettings,
      ...(rest.headSettings || {}),
      autoGenerateClassTeacherRemark:
        rest.headSettings?.autoGenerateClassTeacherRemark ?? true,
      classTeacherRemarkBrackets:
        rest.headSettings?.classTeacherRemarkBrackets &&
        rest.headSettings.classTeacherRemarkBrackets.length > 0
          ? rest.headSettings.classTeacherRemarkBrackets
          : INITIAL_PORTAL_DATA.headSettings.classTeacherRemarkBrackets,
    },
  };
}

function hasCustomPortalData(d: PortalDatabase): boolean {
  return (
    d.staff.length > 0 ||
    d.classes.length > 0 ||
    d.students.length > 0 ||
    d.subjects.length > 0 ||
    d.parents.length > 0 ||
    d.posts.length > 0 ||
    d.cbtAssessments.length > 0 ||
    d.admissionInquiries.length > 0 ||
    (d.feeStructures?.length || 0) > 0 ||
    (d.feePayments?.length || 0) > 0 ||
    (d.expenses?.length || 0) > 0 ||
    (d.inventoryTransactions?.length || 0) > (INITIAL_PORTAL_DATA.inventoryTransactions?.length || 0) ||
    Object.keys(d.scoreSheets || {}).length > 0 ||
    Boolean(d.schoolInfo.stampUrl) ||
    Boolean(d.schoolInfo.logoUrl) ||
    d.schoolInfo.name !== INITIAL_PORTAL_DATA.schoolInfo.name ||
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

function loadInitialDirtyFlag(): boolean {
  try {
    return localStorage.getItem(DIRTY_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function persistDbToLocalStorage(data: PortalDatabase, dirty?: boolean): void {
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(data));
  } catch {
    try {
      localStorage.removeItem(LEGACY_DB_STORAGE_KEY);
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Handle storage quota gracefully without dropping dirty flag
    }
  }
  if (dirty !== undefined) {
    try {
      localStorage.setItem(DIRTY_STORAGE_KEY, dirty ? '1' : '0');
    } catch {
      // Ignore storage error
    }
  }
}

export const PortalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDbRaw] = useState<PortalDatabase>(loadInitialDb);
  const [session, setSession] = useState<AuthSession | null>(loadInitialSession);
  const [activePage, setActivePage] = useState<PortalPageId>(loadInitialActivePage);
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [pendingInviteStaff, setPendingInviteStaff] = useState<{
    username: string;
    fullName: string;
  } | null>(null);
  const [supabaseSetupGuide, setSupabaseSetupGuide] = useState<{
    error: string;
    sqlSchema: string;
  } | null>(null);

  const dbRef = useRef(db);
  const serverReadyRef = useRef(false);
  const lastServerReachableRef = useRef(false);
  const lastSyncedDbRef = useRef<PortalDatabase | null>(null);
  const lastSyncedVersionRef = useRef<number>(0);
  const recentPushedVersionsRef = useRef<Set<number>>(new Set());
  const isDirtyRef = useRef<boolean>(loadInitialDirtyFlag());
  const inFlightPushRef = useRef<Promise<boolean> | null>(null);
  const pendingRepushRef = useRef<boolean>(false);
  const inFlightRefreshRef = useRef<Promise<PortalDatabase> | null>(null);
  const pendingRefreshForceRef = useRef<boolean>(false);
  const lastVersionCheckAtRef = useRef<number>(0);
  const pushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fastPushRef = useRef<boolean>(false);
  const lastBeaconVerRef = useRef<number>(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef<number>(0);
  const mediaCleanupDoneRef = useRef<boolean>(false);
  const tabIdRef = useRef<string>(`tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const localBcRef = useRef<BroadcastChannel | null>(null);
  const showToastRef = useRef<
    (message: string, type?: 'success' | 'error' | 'info') => void
  >(() => {});

  const notifySameBrowserTabs = useCallback((metaUpdatedAt: number, dirty: boolean) => {
    try {
      localBcRef.current?.postMessage({
        sender: tabIdRef.current,
        metaUpdatedAt,
        dirty,
      });
    } catch {
      // BroadcastChannel unavailable
    }
  }, []);

  const registerPushedVersion = (ver: number) => {
    if (!ver) return;
    recentPushedVersionsRef.current.add(ver);
    if (recentPushedVersionsRef.current.size > 20) {
      const oldest = recentPushedVersionsRef.current.values().next().value;
      if (oldest !== undefined) recentPushedVersionsRef.current.delete(oldest);
    }
  };

  const setDb: React.Dispatch<React.SetStateAction<PortalDatabase>> = useCallback((updater) => {
    isDirtyRef.current = true;
    if (inFlightPushRef.current) {
      pendingRepushRef.current = true;
    }
    retryCountRef.current = 0;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    const next = typeof updater === 'function' ? updater(dbRef.current) : updater;
    const stamped: PortalDatabase = {
      ...next,
      metaUpdatedAt: Math.max(Date.now(), (dbRef.current.metaUpdatedAt || 0) + 1),
    };
    dbRef.current = stamped;
    persistDbToLocalStorage(stamped, true);
    setDbRaw(stamped);
    notifySameBrowserTabs(stamped.metaUpdatedAt || 0, true);
  }, [notifySameBrowserTabs]);

  const flushPushToServer = useCallback(async (forceOverwrite = false): Promise<boolean> => {
    if (pushTimerRef.current) {
      clearTimeout(pushTimerRef.current);
      pushTimerRef.current = null;
    }
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    if (inFlightPushRef.current) {
      pendingRepushRef.current = true;
      return inFlightPushRef.current;
    }

    fastPushRef.current = false;
    const run = (async (): Promise<boolean> => {
      let lastSuccess = true;
      let lastErrorMessage = '';
      const hadPriorRetry = retryCountRef.current > 0;
      try {
        do {
          pendingRepushRef.current = false;
          let candidate = dbRef.current;
          let attempts = 0;
          let pushedThisRound = false;

          const pushViaApiFallback = async (
            originalCandidate: PortalDatabase,
            expectedVerForApi: number
          ): Promise<{ ok: boolean; conflict?: boolean; nextCandidate?: PortalDatabase }> => {
            try {
              const plannedVerForApi = Math.max(
                Date.now(),
                (expectedVerForApi || 0) + 1,
                originalCandidate.metaUpdatedAt || 0
              );
              registerPushedVersion(plannedVerForApi);
              const payloadToPush: PortalDatabase = {
                ...originalCandidate,
                metaUpdatedAt: plannedVerForApi,
              };
              const controller = new AbortController();
              const timeout = setTimeout(() => controller.abort(), 20_000);
              const res = await fetch('/api/portal-db', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  db: payloadToPush,
                  expectedUpdatedAt: forceOverwrite ? undefined : expectedVerForApi,
                  force: forceOverwrite,
                }),
                signal: controller.signal,
              });
              clearTimeout(timeout);

              if (res.status === 409) {
                const conflictJson = (await res.json()) as {
                  conflict?: boolean;
                  remoteDb?: Partial<PortalDatabase> | null;
                  remoteUpdatedAtNum?: number;
                };
                if (conflictJson.remoteDb) {
                  const previousBase = lastSyncedDbRef.current;
                  const serverDb = hydrateDatabase(conflictJson.remoteDb);
                  const remoteVer = conflictJson.remoteUpdatedAtNum || serverDb.metaUpdatedAt || 0;
                  lastSyncedVersionRef.current = remoteVer;
                  lastSyncedDbRef.current = serverDb;
                  lastServerReachableRef.current = true;
                  const latestLocal = dbRef.current;
                  const merged = mergePortalDatabases(previousBase, latestLocal, serverDb, true);
                  isDirtyRef.current = true;
                  dbRef.current = merged;
                  persistDbToLocalStorage(merged, true);
                  setDbRaw(merged);
                  return { ok: false, conflict: true, nextCandidate: merged };
                }
              }

              if (res.ok) {
                const json = (await res.json()) as { updatedAtNum?: number };
                const ver = json.updatedAtNum || payloadToPush.metaUpdatedAt || Date.now();
                registerPushedVersion(ver);
                lastSyncedVersionRef.current = ver;
                const syncedSnapshot: PortalDatabase = {
                  ...originalCandidate,
                  metaUpdatedAt: ver,
                };
                lastSyncedDbRef.current = syncedSnapshot;
                if (dbRef.current === originalCandidate) {
                  isDirtyRef.current = false;
                  dbRef.current = syncedSnapshot;
                  persistDbToLocalStorage(syncedSnapshot, false);
                  setDbRaw(syncedSnapshot);
                }
                lastServerReachableRef.current = true;
                retryCountRef.current = 0;
                notifySameBrowserTabs(ver, isDirtyRef.current);
                if (isSupabaseClientConfigured()) {
                  void broadcastPortalSync(ver);
                }
                return { ok: true };
              }
              lastErrorMessage = `Server returned ${res.status}`;
              return { ok: false };
            } catch (err) {
              lastErrorMessage =
                err instanceof Error && err.name === 'AbortError'
                  ? 'Saving portal database timed out.'
                  : 'Network error while saving.';
              return { ok: false };
            }
          };

          while (attempts < 4) {
            attempts += 1;

            if (isSupabaseClientConfigured()) {
              const expectedVer = forceOverwrite ? 0 : lastSyncedVersionRef.current;
              const plannedVer = Math.max(Date.now(), (expectedVer || 0) + 1);
              registerPushedVersion(plannedVer);

              const res = await savePortalDbToSupabase(
                candidate,
                expectedVer,
                plannedVer,
                forceOverwrite
              );

              if (res.ok && res.updatedAtNum) {
                registerPushedVersion(res.updatedAtNum);
                lastSyncedVersionRef.current = res.updatedAtNum;
                const syncedSnapshot: PortalDatabase = {
                  ...candidate,
                  metaUpdatedAt: res.updatedAtNum,
                };
                lastSyncedDbRef.current = syncedSnapshot;
                if (dbRef.current === candidate) {
                  isDirtyRef.current = false;
                  dbRef.current = syncedSnapshot;
                  persistDbToLocalStorage(syncedSnapshot, false);
                  setDbRaw(syncedSnapshot);
                }
                lastServerReachableRef.current = true;
                retryCountRef.current = 0;
                pushedThisRound = true;
                notifySameBrowserTabs(res.updatedAtNum, isDirtyRef.current);
                void broadcastPortalSync(res.updatedAtNum);
                break;
              }

              if (res.conflict && res.remoteDb) {
                const previousBase = lastSyncedDbRef.current;
                const serverDb = hydrateDatabase(res.remoteDb);
                const remoteVer = res.remoteUpdatedAtNum || serverDb.metaUpdatedAt || 0;
                lastSyncedVersionRef.current = remoteVer;
                lastSyncedDbRef.current = serverDb;
                lastServerReachableRef.current = true;

                if (forceOverwrite) {
                  continue;
                }

                const latestLocal = dbRef.current;
                const merged = mergePortalDatabases(previousBase, latestLocal, serverDb, true);
                candidate = merged;
                isDirtyRef.current = true;
                dbRef.current = merged;
                persistDbToLocalStorage(merged, true);
                setDbRaw(merged);
                continue;
              }

              // Direct Supabase failed — try server API fallback before giving up
              lastErrorMessage = res.error || 'Failed to sync with database.';
              const apiRes = await pushViaApiFallback(
                candidate,
                forceOverwrite ? 0 : lastSyncedVersionRef.current
              );
              if (apiRes.ok) {
                pushedThisRound = true;
                break;
              }
              if (apiRes.conflict && apiRes.nextCandidate) {
                candidate = apiRes.nextCandidate;
                continue;
              }
              lastSuccess = false;
              break;
            } else {
              const apiRes = await pushViaApiFallback(
                candidate,
                forceOverwrite ? 0 : lastSyncedVersionRef.current
              );
              if (apiRes.ok) {
                pushedThisRound = true;
                break;
              }
              if (apiRes.conflict && apiRes.nextCandidate) {
                candidate = apiRes.nextCandidate;
                continue;
              }
              lastSuccess = false;
              break;
            }
          }

          if (!pushedThisRound && lastSuccess) {
            const apiRes = await pushViaApiFallback(candidate, lastSyncedVersionRef.current);
            if (apiRes.ok) {
              pushedThisRound = true;
            } else {
              lastSuccess = false;
              if (!lastErrorMessage) {
                lastErrorMessage = 'Sync conflict — retrying automatically.';
              }
            }
          }

          forceOverwrite = false;
          if (!pushedThisRound) {
            break;
          }
        } while (pendingRepushRef.current || isDirtyRef.current);
      } finally {
        inFlightPushRef.current = null;
      }

      if (lastSuccess && !isDirtyRef.current && hadPriorRetry) {
        if (dbRef.current.adminUsername) {
          // Toast will show on admin panel / if admin is active
          showToastRef.current('Database synced online — changes are now live.', 'success');
        }
      }

      if (!lastSuccess && isDirtyRef.current) {
        const delays = [4_000, 10_000, 25_000, 45_000];
        const delay = delays[Math.min(retryCountRef.current, delays.length - 1)] ?? 45_000;
        if (retryCountRef.current === 3 && lastErrorMessage) {
          showToastRef.current(
            `Database sync delayed (${lastErrorMessage}). Changes are saved locally and will keep retrying automatically.`,
            'error'
          );
        }
        retryCountRef.current += 1;
        retryTimerRef.current = setTimeout(() => {
          retryTimerRef.current = null;
          if (isDirtyRef.current && serverReadyRef.current) {
            void flushPushToServer();
          }
        }, delay);
      }

      return lastSuccess;
    })();

    inFlightPushRef.current = run;
    return run;
  }, []);

  const refreshFromServer = useCallback(
    async (forceFull = false): Promise<PortalDatabase> => {
      if (inFlightRefreshRef.current) {
        if (forceFull) {
          pendingRefreshForceRef.current = true;
        }
        return inFlightRefreshRef.current;
      }

      const run = (async (): Promise<PortalDatabase> => {
        let currentForce = forceFull;
        do {
          pendingRefreshForceRef.current = false;
          try {
            if (
              !currentForce &&
              (isDirtyRef.current ||
                inFlightPushRef.current ||
                pendingRepushRef.current ||
                loadInitialDirtyFlag())
            ) {
              return dbRef.current;
            }
            const now = Date.now();
            if (!currentForce && now - lastVersionCheckAtRef.current < 3_000 && lastSyncedVersionRef.current > 0) {
              return dbRef.current;
            }
            lastVersionCheckAtRef.current = now;

            const fetchVersionViaApi = async () => {
              try {
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), 3_500);
                const verRes = await fetch('/api/portal-db/version', { signal: controller.signal });
                clearTimeout(timeout);
                if (!verRes.ok) return null;
                const ver = (await verRes.json()) as { exists?: boolean; updatedAtNum?: number };
                return { ok: true, exists: Boolean(ver.exists), updatedAtNum: ver.updatedAtNum || 0 };
              } catch {
                return null;
              }
            };

            const fetchDbViaApi = async (): Promise<{
              exists?: boolean;
              db?: Partial<PortalDatabase> | null;
              updatedAtNum?: number;
              error?: string;
            } | null> => {
              try {
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), 15_000);
                const res = await fetch('/api/portal-db', { signal: controller.signal });
                clearTimeout(timeout);
                if (!res.ok) return null;
                return (await res.json()) as {
                  exists?: boolean;
                  db?: Partial<PortalDatabase> | null;
                  updatedAtNum?: number;
                };
              } catch {
                return null;
              }
            };

            // Fast lightweight version check before pulling full JSONB payload
            if (!currentForce && lastSyncedVersionRef.current > 0) {
              let ver: { ok: boolean; exists: boolean; updatedAtNum: number } | null = null;
              if (isSupabaseClientConfigured()) {
                const sbVer = await fetchPortalVersionFromSupabase();
                if (sbVer?.ok) {
                  ver = sbVer;
                }
              }
              if (!ver) {
                ver = await fetchVersionViaApi();
              }

              if (ver?.ok) {
                lastServerReachableRef.current = true;
                if (ver.exists && ver.updatedAtNum <= lastSyncedVersionRef.current) {
                  if (isDirtyRef.current && !inFlightPushRef.current) {
                    void flushPushToServer();
                  }
                  continue;
                }
              } else {
                lastServerReachableRef.current = false;
                continue;
              }
            }

            let data: {
              exists?: boolean;
              db?: Partial<PortalDatabase> | null;
              updatedAtNum?: number;
              error?: string;
            } | null = null;

            if (isSupabaseClientConfigured()) {
              data = await fetchPortalDbFromSupabase();
            }
            if (!data || data.error) {
              data = await fetchDbViaApi();
            }
            if (!data || data.error) {
              lastServerReachableRef.current = false;
              continue;
            }
            lastServerReachableRef.current = true;

            const localDb = dbRef.current;
            const localHasData = hasCustomPortalData(localDb);
            const localTime = localDb.metaUpdatedAt || 0;
            const dirtyOrPushing =
              isDirtyRef.current ||
              Boolean(inFlightPushRef.current) ||
              pendingRepushRef.current ||
              (!currentForce && loadInitialDirtyFlag());

            if (data && data.exists && data.db && data.db.schoolInfo && Array.isArray(data.db.classes)) {
              const serverDb = hydrateDatabase(data.db);
              const serverHasData = hasCustomPortalData(serverDb);
              const remoteVer = data.updatedAtNum || serverDb.metaUpdatedAt || 0;

              // Ignore older or concurrent background snapshot while an upload is active or local is ahead
              if (!currentForce && dirtyOrPushing) {
                continue;
              }
              if (
                !currentForce &&
                !dirtyOrPushing &&
                remoteVer > 0 &&
                ((lastSyncedVersionRef.current > 0 && remoteVer <= lastSyncedVersionRef.current) ||
                  (localTime > 0 && remoteVer < localTime))
              ) {
                continue;
              }

              const localRichness = calculateDatabaseRichnessScore(localDb);
              const serverRichness = calculateDatabaseRichnessScore(serverDb);

              // Strict Anti-Backdating Rule:
              // If server database is richer or equal in data (passports, exclusions, scores, subjects),
              // or local has no unsaved edits, adopt or non-destructively merge with server.
              // A degraded or backdated local state is NEVER allowed to strip or overwrite server data!
              if (serverRichness >= localRichness || !dirtyOrPushing) {
                const targetDb = dirtyOrPushing
                  ? mergePortalDatabases(lastSyncedDbRef.current, localDb, serverDb, false)
                  : serverDb;
                lastSyncedDbRef.current = serverDb;
                lastSyncedVersionRef.current = Math.max(remoteVer, targetDb.metaUpdatedAt || 0);
                isDirtyRef.current = dirtyOrPushing;
                dbRef.current = targetDb;
                persistDbToLocalStorage(targetDb, dirtyOrPushing);
                setDbRaw(targetDb);
                notifySameBrowserTabs(lastSyncedVersionRef.current, dirtyOrPushing);
                if (dirtyOrPushing) {
                  await flushPushToServer();
                }
                continue;
              }

              // Local has richer data with pending un-confirmed edits: merge non-destructively
              const merged = mergePortalDatabases(
                lastSyncedDbRef.current,
                localDb,
                serverDb,
                true
              );
              lastSyncedDbRef.current = serverDb;
              lastSyncedVersionRef.current = Math.max(remoteVer, merged.metaUpdatedAt || 0);
              isDirtyRef.current = true;
              dbRef.current = merged;
              persistDbToLocalStorage(merged, true);
              setDbRaw(merged);
              notifySameBrowserTabs(merged.metaUpdatedAt || 0, true);
              await flushPushToServer();
              continue;
            }

            if (data && !data.exists && (localHasData || localTime > 0)) {
              isDirtyRef.current = true;
              await flushPushToServer();
            }
          } catch {
            lastServerReachableRef.current = false;
          }
          currentForce = true;
        } while (pendingRefreshForceRef.current);
        return dbRef.current;
      })().finally(() => {
        inFlightRefreshRef.current = null;
      });

      inFlightRefreshRef.current = run;
      return run;
    },
    [flushPushToServer, notifySameBrowserTabs]
  );

  const syncWithServer = useCallback(async (): Promise<{
    ok: boolean;
    source?: string;
    supabaseConfigured?: boolean;
    supabaseSaved?: boolean;
    error?: string;
  }> => {
    try {
      const startedSnapshot = dbRef.current;
      let currentCandidate = startedSnapshot;
      const directSupabaseConfigured = isSupabaseClientConfigured();
      let directSupabaseSaved = false;
      let directError: string | undefined;

      let remoteVerForDirect = 0;
      let directSavedVer = 0;
      if (directSupabaseConfigured) {
        const verRes = await fetchPortalVersionFromSupabase(true);
        if (verRes && !verRes.ok) {
          directError = verRes.error || 'Unable to reach online database.';
        } else if (verRes?.ok) {
          remoteVerForDirect = verRes.exists ? verRes.updatedAtNum || 0 : 0;
          const needPull =
            verRes.exists &&
            (lastSyncedVersionRef.current === 0 ||
              remoteVerForDirect === 0 ||
              remoteVerForDirect > lastSyncedVersionRef.current);

          if (needPull) {
            const remoteRes = await fetchPortalDbFromSupabase(true);
            if (remoteRes?.error) {
              directError = remoteRes.error;
            } else if (
              remoteRes?.exists &&
              remoteRes.db &&
              remoteRes.db.schoolInfo &&
              Array.isArray(remoteRes.db.classes)
            ) {
              remoteVerForDirect = remoteRes.updatedAtNum || remoteVerForDirect;
              const serverDb = hydrateDatabase(remoteRes.db);
              currentCandidate = mergePortalDatabases(
                lastSyncedDbRef.current,
                currentCandidate,
                serverDb,
                true
              );
            }
          }

          const needPush =
            !directError &&
            (isDirtyRef.current ||
              needPull ||
              remoteVerForDirect === 0 ||
              (currentCandidate.metaUpdatedAt || 0) > remoteVerForDirect);

          if (!directError && !needPush && remoteVerForDirect > 0) {
            directSupabaseSaved = true;
            directSavedVer = remoteVerForDirect;
          } else if (!directError && needPush) {
            const saveRes = await savePortalDbToSupabase(
              currentCandidate,
              remoteVerForDirect,
              undefined,
              remoteVerForDirect === 0,
              true
            );
            if (saveRes.ok && saveRes.updatedAtNum) {
              directSupabaseSaved = true;
              directSavedVer = saveRes.updatedAtNum;
              currentCandidate = { ...currentCandidate, metaUpdatedAt: saveRes.updatedAtNum };
              registerPushedVersion(saveRes.updatedAtNum);
              void broadcastPortalSync(saveRes.updatedAtNum);
            } else if (saveRes.conflict && saveRes.remoteDb) {
              const latestServerDb = hydrateDatabase(saveRes.remoteDb);
              const mergedAfterConflict = mergePortalDatabases(
                lastSyncedDbRef.current,
                currentCandidate,
                latestServerDb,
                true
              );
              currentCandidate = mergedAfterConflict;
            } else if (saveRes.error) {
              directError = saveRes.error;
            }
          }
        }
      }

      const syncController = new AbortController();
      const syncTimeout = setTimeout(() => syncController.abort(), 25_000);
      let res: Response;
      try {
        res = await fetch('/api/portal-db/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            db: currentCandidate,
            skipSupabasePush: directSupabaseSaved,
            supabaseSavedVer: directSavedVer,
          }),
          signal: syncController.signal,
        });
      } finally {
        clearTimeout(syncTimeout);
      }

      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          exists?: boolean;
          db?: Partial<PortalDatabase> | null;
          source?: string;
          updatedAtNum?: number;
          supabase?: { configured?: boolean; saved?: boolean; error?: string | null };
        };

        const supabaseConfigured = Boolean(data.supabase?.configured || directSupabaseConfigured);
        const supabaseSaved = Boolean(data.supabase?.saved || directSupabaseSaved);
        const canClearDirty = !supabaseConfigured || supabaseSaved;
        const hasConcurrentEdit = dbRef.current !== startedSnapshot;

        if (data.exists && data.db && data.db.schoolInfo && Array.isArray(data.db.classes)) {
          const synced = hydrateDatabase(data.db);
          const ver = data.updatedAtNum || synced.metaUpdatedAt || Date.now();
          synced.metaUpdatedAt = ver;
          lastSyncedDbRef.current = synced;
          lastSyncedVersionRef.current = ver;
          if (hasConcurrentEdit) {
            const merged = mergePortalDatabases(startedSnapshot, dbRef.current, synced, true);
            isDirtyRef.current = true;
            dbRef.current = merged;
            persistDbToLocalStorage(merged, true);
            setDbRaw(merged);
            notifySameBrowserTabs(merged.metaUpdatedAt || ver, true);
          } else {
            isDirtyRef.current = !canClearDirty;
            dbRef.current = synced;
            persistDbToLocalStorage(synced, !canClearDirty);
            setDbRaw(synced);
            notifySameBrowserTabs(ver, !canClearDirty);
          }
        } else if (!hasConcurrentEdit) {
          const ver = currentCandidate.metaUpdatedAt || Date.now();
          lastSyncedDbRef.current = currentCandidate;
          lastSyncedVersionRef.current = ver;
          isDirtyRef.current = !canClearDirty;
          dbRef.current = currentCandidate;
          persistDbToLocalStorage(currentCandidate, !canClearDirty);
          setDbRaw(currentCandidate);
        }

        const errMsg = !supabaseSaved ? data.supabase?.error || directError : undefined;
        const isSetupGuideError =
          typeof errMsg === 'string' &&
          /permission denied|does not exist|schema cache|row-level security|42501|42P01|PGRST205/i.test(
            errMsg
          );
        if (supabaseSaved) {
          setSupabaseSetupGuide(null);
        } else if (isSetupGuideError && errMsg) {
          try {
            const statusRes = await fetch('/api/database-status');
            const statusData = (await statusRes.json()) as {
              supabase?: { sqlSchema?: string };
            };
            setSupabaseSetupGuide({
              error: errMsg,
              sqlSchema: statusData.supabase?.sqlSchema || '',
            });
          } catch {
            // ignore optional status guide fetch error
          }
        }
        return {
          ok: true,
          source: data.source || (directSupabaseSaved ? 'supabase' : 'local'),
          supabaseConfigured,
          supabaseSaved,
          error: errMsg,
        };
      }

      if (directSupabaseSaved) {
        const ver = currentCandidate.metaUpdatedAt || Date.now();
        const hasConcurrentEdit = dbRef.current !== startedSnapshot;
        lastSyncedDbRef.current = currentCandidate;
        lastSyncedVersionRef.current = ver;
        if (!hasConcurrentEdit) {
          isDirtyRef.current = false;
          dbRef.current = currentCandidate;
          persistDbToLocalStorage(currentCandidate, false);
          setDbRaw(currentCandidate);
        }
        setSupabaseSetupGuide(null);
        return {
          ok: true,
          source: 'supabase',
          supabaseConfigured: true,
          supabaseSaved: true,
        };
      }

      return {
        ok: false,
        supabaseConfigured: directSupabaseConfigured,
        supabaseSaved: false,
        error: directError || `Server sync returned ${res.status}`,
      };
    } catch (err) {
      return {
        ok: false,
        supabaseConfigured: isSupabaseClientConfigured(),
        supabaseSaved: false,
        error: err instanceof Error ? err.message : 'Unable to reach online database.',
      };
    }
  }, [notifySameBrowserTabs]);

  const runOneTimeMediaOptimization = useCallback(() => {
    if (mediaCleanupDoneRef.current) return;
    mediaCleanupDoneRef.current = true;

    const current = dbRef.current;
    const hasBloatedPassports = current.students.some(
      (s) => s.passportUrl && s.passportUrl.length > 22_000
    );
    const hasBloatedLogo = Boolean(
      current.schoolInfo.logoUrl && current.schoolInfo.logoUrl.length > 22_000
    );
    const hasBloatedStamp = Boolean(
      current.schoolInfo.stampUrl && current.schoolInfo.stampUrl.length > 22_000
    );

    if (!hasBloatedPassports && !hasBloatedLogo && !hasBloatedStamp) return;

    void (async () => {
      const nextStudents = hasBloatedPassports
        ? await Promise.all(
            current.students.map(async (s) =>
              s.passportUrl && s.passportUrl.length > 22_000
                ? {
                    ...s,
                    passportUrl: await shrinkOversizedDataUrl(
                      s.passportUrl,
                      260,
                      16_000,
                      'image/jpeg',
                      'passport'
                    ),
                  }
                : s
            )
          )
        : current.students;

      const nextLogo =
        hasBloatedLogo && current.schoolInfo.logoUrl
          ? await shrinkOversizedDataUrl(current.schoolInfo.logoUrl, 220, 16_000, 'image/png')
          : current.schoolInfo.logoUrl || '';
      const nextStamp =
        hasBloatedStamp && current.schoolInfo.stampUrl
          ? await shrinkOversizedDataUrl(current.schoolInfo.stampUrl, 240, 16_000, 'image/jpeg')
          : current.schoolInfo.stampUrl || '';

      setDb((prev) => {
        const passportMap = new Map(nextStudents.map((s) => [s.id, s.passportUrl]));
        return {
          ...prev,
          students: prev.students.map((s) => {
            const shrunk = passportMap.get(s.id);
            return shrunk && s.passportUrl.length > 20_000 && shrunk.length < s.passportUrl.length
              ? { ...s, passportUrl: shrunk }
              : s;
          }),
          schoolInfo: {
            ...prev.schoolInfo,
            logoUrl:
              (prev.schoolInfo.logoUrl?.length || 0) > 22_000 &&
              nextLogo.length < (prev.schoolInfo.logoUrl?.length || 0)
                ? nextLogo
                : prev.schoolInfo.logoUrl,
            stampUrl:
              (prev.schoolInfo.stampUrl?.length || 0) > 22_000 &&
              nextStamp.length < (prev.schoolInfo.stampUrl?.length || 0)
                ? nextStamp
                : prev.schoolInfo.stampUrl,
          },
        };
      });
    })();
  }, [setDb]);

  // Process portable #staff-invite=... URL links & hydrate from shared server DB on startup
  useEffect(() => {
    let active = true;
    (async () => {
      const invite =
        typeof window !== 'undefined' ? parseStaffInviteHash(window.location.hash) : null;

      if (invite) {
        isDirtyRef.current = true;
        const prev = dbRef.current;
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
          specialGradeSettings: invite.specialGradeSettings || prev.specialGradeSettings,
          staffSettings: invite.staffSettings || prev.staffSettings,
          headSettings: invite.headSettings || prev.headSettings,
          scoreSheets:
            invite.scoreSheets && Object.keys(invite.scoreSheets).length > 0
              ? { ...prev.scoreSheets, ...invite.scoreSheets }
              : prev.scoreSheets,
          staff: mergedStaff,
        };
        dbRef.current = next;
        persistDbToLocalStorage(next, true);
        setDbRaw(next);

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
          void flushPushToServer();
        }
        return;
      }

      await refreshFromServer(true);
      if (active) {
        serverReadyRef.current = true;
        if (isDirtyRef.current && !inFlightPushRef.current) {
          void flushPushToServer();
        }
        if (lastServerReachableRef.current) {
          runOneTimeMediaOptimization();
        } else {
          // If server was still starting up, automatically retry hydration in the background
          const retryDelays = [1500, 3000, 6000, 12000];
          for (const delay of retryDelays) {
            await new Promise((r) => setTimeout(r, delay));
            if (!active || lastServerReachableRef.current) break;
            await refreshFromServer(true);
            if (active && lastServerReachableRef.current) {
              if (isDirtyRef.current && !inFlightPushRef.current) {
                void flushPushToServer();
              }
              runOneTimeMediaOptimization();
              break;
            }
          }
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshFromServer, flushPushToServer, runOneTimeMediaOptimization]);

  // Refresh latest staff/school DB when returning to browser tab, poll periodically, & flush pending edits on hide/close
  useEffect(() => {
    const onFocus = () => {
      if (isDirtyRef.current || inFlightPushRef.current || pendingRepushRef.current) {
        if (isDirtyRef.current && serverReadyRef.current && !inFlightPushRef.current) {
          void flushPushToServer();
        }
      } else {
        void refreshFromServer();
      }
    };
    const onOnline = () => {
      retryCountRef.current = 0;
      if (isDirtyRef.current || inFlightPushRef.current || pendingRepushRef.current) {
        if (isDirtyRef.current && serverReadyRef.current && !inFlightPushRef.current) {
          void flushPushToServer();
        }
      } else {
        void refreshFromServer(true);
      }
    };
    const flushNow = (useBeacon = false) => {
      persistDbToLocalStorage(dbRef.current, isDirtyRef.current ? true : undefined);
      if (isDirtyRef.current) {
        const currentVer = dbRef.current.metaUpdatedAt || 0;
        if (currentVer > 0 && lastBeaconVerRef.current === currentVer && inFlightPushRef.current) {
          return;
        }
        if (
          useBeacon &&
          currentVer !== lastBeaconVerRef.current &&
          typeof navigator !== 'undefined' &&
          typeof navigator.sendBeacon === 'function'
        ) {
          lastBeaconVerRef.current = currentVer;
          try {
            const payload = JSON.stringify({
              db: dbRef.current,
              expectedUpdatedAt: lastSyncedVersionRef.current,
            });
            navigator.sendBeacon(
              '/api/portal-db/beacon',
              new Blob([payload], { type: 'application/json' })
            );
          } catch {
            // Ignore beacon serialization errors and fall back to async push
          }
        }
        if (serverReadyRef.current && !inFlightPushRef.current) {
          lastBeaconVerRef.current = currentVer;
          void flushPushToServer();
        }
      }
    };
    const onUnload = () => flushNow(true);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushNow(false);
      } else if (document.visibilityState === 'visible') {
        if (isDirtyRef.current || inFlightPushRef.current || pendingRepushRef.current) {
          if (isDirtyRef.current && serverReadyRef.current && !inFlightPushRef.current && !retryTimerRef.current) {
            void flushPushToServer();
          }
        } else {
          void refreshFromServer();
        }
      }
    };

    const syncInterval = setInterval(() => {
      if (isDirtyRef.current || inFlightPushRef.current || pendingRepushRef.current) {
        if (
          isDirtyRef.current &&
          serverReadyRef.current &&
          !inFlightPushRef.current &&
          !pushTimerRef.current &&
          !retryTimerRef.current
        ) {
          void flushPushToServer();
        }
        return;
      }
      if (document.visibilityState === 'visible' && !inFlightRefreshRef.current) {
        void refreshFromServer(false);
      }
    }, 15_000);

    const applyLocalSiblingSync = () => {
      try {
        const raw = localStorage.getItem(DB_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<PortalDatabase>;
        if (!parsed || !parsed.schoolInfo || !Array.isArray(parsed.classes)) return;
        const siblingDb = hydrateDatabase(parsed);
        const siblingVer = siblingDb.metaUpdatedAt || 0;
        const curVer = dbRef.current.metaUpdatedAt || 0;
        if (siblingVer > 0 && siblingVer <= curVer) return;
        const siblingDirty = loadInitialDirtyFlag();
        if (isDirtyRef.current) {
          const merged = mergePortalDatabases(lastSyncedDbRef.current, dbRef.current, siblingDb, true);
          dbRef.current = merged;
          setDbRaw(merged);
          persistDbToLocalStorage(merged, true);
          return;
        }
        dbRef.current = siblingDb;
        setDbRaw(siblingDb);
        if (!siblingDirty && siblingVer > 0) {
          lastSyncedDbRef.current = siblingDb;
          lastSyncedVersionRef.current = siblingVer;
        }
      } catch {
        // Ignore malformed localStorage read
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === DB_STORAGE_KEY) {
        applyLocalSiblingSync();
      }
    };

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(LOCAL_BROADCAST_CHANNEL);
        localBcRef.current = bc;
        bc.onmessage = (ev: MessageEvent<{ sender?: string; metaUpdatedAt?: number }>) => {
          if (ev.data?.sender && ev.data.sender !== tabIdRef.current) {
            applyLocalSiblingSync();
          }
        };
      } catch {
        bc = null;
      }
    }

    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    window.addEventListener('storage', onStorage);
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(syncInterval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pagehide', onUnload);
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (bc) {
        bc.close();
        if (localBcRef.current === bc) {
          localBcRef.current = null;
        }
      }
    };
  }, [refreshFromServer, flushPushToServer]);

  // Live cross-device sync via Supabase Realtime (postgres_changes + broadcast)
  useEffect(() => {
    if (!isSupabaseClientConfigured()) return;
    const unsubscribe = subscribePortalDbChanges(
      (remoteRaw, remoteUpdatedAtNum) => {
        if (!remoteRaw || !remoteRaw.schoolInfo || !Array.isArray(remoteRaw.classes)) return;
        const remoteVer = remoteUpdatedAtNum || remoteRaw.metaUpdatedAt || 0;

        // Ignore echo of our own push or stale out-of-order snapshots
        if (remoteVer > 0 && recentPushedVersionsRef.current.has(remoteVer)) {
          return;
        }
        if (
          remoteVer > 0 &&
          lastSyncedVersionRef.current > 0 &&
          remoteVer <= lastSyncedVersionRef.current
        ) {
          return;
        }
        if (inFlightPushRef.current) {
          return;
        }

        const serverDb = hydrateDatabase(remoteRaw);
        const localDb = dbRef.current;

        if (isDirtyRef.current) {
          const previousBase = lastSyncedDbRef.current;
          const merged = mergePortalDatabases(previousBase, localDb, serverDb, true);
          lastSyncedDbRef.current = serverDb;
          lastSyncedVersionRef.current = remoteVer;
          dbRef.current = merged;
          persistDbToLocalStorage(merged, true);
          setDbRaw(merged);
          void flushPushToServer();
          return;
        }

        lastSyncedDbRef.current = serverDb;
        lastSyncedVersionRef.current = remoteVer;
        dbRef.current = serverDb;
        persistDbToLocalStorage(serverDb, false);
        setDbRaw(serverDb);

        setSession((prevSession) => {
          if (
            prevSession?.role === 'staff' &&
            prevSession.staffId &&
            !serverDb.staff.some((s) => s.id === prevSession.staffId)
          ) {
            return prevSession.impersonatedByAdmin
              ? { role: 'admin', displayName: 'ADMINISTRATOR' }
              : null;
          }
          return prevSession;
        });
      },
      (remoteVer) => {
        if (remoteVer > 0 && recentPushedVersionsRef.current.has(remoteVer)) {
          return;
        }
        if (
          remoteVer > 0 &&
          lastSyncedVersionRef.current > 0 &&
          remoteVer <= lastSyncedVersionRef.current
        ) {
          return;
        }
        if (isDirtyRef.current || inFlightPushRef.current || pendingRepushRef.current) {
          return;
        }
        void refreshFromServer(false);
      }
    );
    return unsubscribe;
  }, [flushPushToServer, refreshFromServer]);

  // Batched server sync after local edits occur (localStorage is already written synchronously in setDb)
  useEffect(() => {
    if (!serverReadyRef.current || !isDirtyRef.current) {
      return;
    }

    if (pushTimerRef.current) {
      clearTimeout(pushTimerRef.current);
    }
    const debounceMs = fastPushRef.current ? 300 : 3_000;
    pushTimerRef.current = setTimeout(() => {
      pushTimerRef.current = null;
      void flushPushToServer();
    }, debounceMs);

    return () => {
      if (pushTimerRef.current) {
        clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
    };
  }, [db, flushPushToServer]);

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
  showToastRef.current = showToast;

  const currentStaff =
    session?.role === 'staff' && session.staffId
      ? db.staff.find((s) => s.id === session.staffId) || null
      : null;

  // Auth
  const loginAsAdmin = async (
    username: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    let latestDb = await refreshFromServer(!lastServerReachableRef.current);
    if (!lastServerReachableRef.current) {
      await new Promise((r) => setTimeout(r, 1200));
      latestDb = await refreshFromServer(true);
    }
    if (!lastServerReachableRef.current && !hasCustomPortalData(latestDb)) {
      return {
        ok: false,
        error: 'Unable to reach the school database right now. Please wait a few seconds and try again.',
      };
    }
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
    if (!latestDb.metaUpdatedAt) {
      const initialized = { ...latestDb, metaUpdatedAt: Date.now() };
      isDirtyRef.current = true;
      dbRef.current = initialized;
      persistDbToLocalStorage(initialized, true);
      setDbRaw(initialized);
      void flushPushToServer();
    }
    showToast('Signed in as Administrator');
    return { ok: true };
  };

  const loginAsStaff = async (
    identifier: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    let latestDb = await refreshFromServer(!lastServerReachableRef.current);
    if (!lastServerReachableRef.current && latestDb.staff.length === 0) {
      await new Promise((r) => setTimeout(r, 1200));
      latestDb = await refreshFromServer(true);
    }
    const clean = identifier
      .replace(/^(username|login|staff code|code|name)\s*:\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    const cleanPwd = password.replace(/^password\s*:\s*/i, '').trim();

    if (!clean) {
      return { ok: false, error: 'Please enter your Staff Username, Staff Code, Email, or Full Name.' };
    }

    const cleanAlphaNum = clean.replace(/[^a-z0-9]/g, '');

    let staffMember = latestDb.staff.find((s) => {
      const uname = (s.username || '').trim().toLowerCase();
      const scode = (s.staffCode || '').trim().toLowerCase();
      const scodeAlpha = scode.replace(/[^a-z0-9]/g, '');
      const semail = (s.email || '').trim().toLowerCase();
      const sname = (s.fullName || '').replace(/\s+/g, ' ').trim().toLowerCase();

      return (
        uname === clean ||
        scode === clean ||
        (cleanAlphaNum.length >= 3 && scodeAlpha === cleanAlphaNum) ||
        (semail && semail === clean) ||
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
      if (latestDb.staff.length === 0 && !lastServerReachableRef.current) {
        return {
          ok: false,
          error:
            'Unable to reach the school database right now. Please wait a few seconds and try signing in again.',
        };
      }
      return {
        ok: false,
        error:
          latestDb.staff.length === 0
            ? 'No staff accounts exist yet. Sign in as Administrator and employ staff under Admin Panel → Staff.'
            : 'Staff account not found. Check your Username, Staff Code, Email, or Full Name.',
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
    if (isDirtyRef.current && serverReadyRef.current) {
      void flushPushToServer();
    } else {
      void refreshFromServer();
    }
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
    if (isDirtyRef.current && serverReadyRef.current) {
      void flushPushToServer();
    } else {
      void refreshFromServer();
    }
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

  const isClassGeneratedInTerm = (
    sessionName: string,
    term: TermName,
    classId: string
  ): boolean => {
    const genKey = makeClassTermKey(sessionName, term, classId);
    return dbRef.current.generatedResults[genKey]?.status === 'Ready';
  };

  const isClassGeneratedActive = (classId: string): boolean =>
    isClassGeneratedInTerm(
      dbRef.current.schoolInfo.activeSession,
      dbRef.current.schoolInfo.activeTerm,
      classId
    );

  const blockIfClassGenerated = (
    classId: string,
    sessionName: string = dbRef.current.schoolInfo.activeSession,
    term: TermName = dbRef.current.schoolInfo.activeTerm
  ): boolean => {
    if (!classId || !isClassGeneratedInTerm(sessionName, term, classId)) {
      return false;
    }
    const clsName =
      dbRef.current.classes.find((c) => c.id === classId)?.name || 'This class';
    showToast(
      `${clsName} result (${sessionName} ${term}) is generated and locked. Re-open (ungenerate) it first before editing.`,
      'error'
    );
    return true;
  };

  // Students
  const admitStudent = (studentData: Omit<Student, 'id' | 'admittedAt'>): Student | null => {
    if (blockIfClassGenerated(studentData.classId)) {
      return null;
    }
    const num = String(dbRef.current.students.length + 10).padStart(4, '0');
    const isSpecial = Boolean(studentData.isSpecialStudent);
    const newStudent: Student = {
      ...studentData,
      id: `stu-${Date.now()}`,
      serialNumber: studentData.serialNumber.trim() || `S/26/${num}`,
      isSpecialStudent: isSpecial,
      resultSetting: {
        exemptFromPosition: isSpecial
          ? true
          : Boolean(studentData.resultSetting?.exemptFromPosition),
        holdResult: Boolean(studentData.resultSetting?.holdResult),
        specialNote: studentData.resultSetting?.specialNote || '',
      },
      admittedAt: new Date().toISOString().slice(0, 10),
    };
    setDb((prev) => ({
      ...prev,
      students: [newStudent, ...prev.students],
    }));
    showToast(`Student ${newStudent.lastName} ${newStudent.firstName} admitted`);
    return newStudent;
  };

  const updateStudent = (id: string, patch: Partial<Student>) => {
    const existing = dbRef.current.students.find((s) => s.id === id);
    if (existing) {
      const cls = dbRef.current.classes.find((c) => c.id === existing.classId);
      const existingSubjects = [...getStudentOfferedSubjectIds(existing, cls)].sort();
      const patchSubjects =
        patch.subjectIds !== undefined ? [...patch.subjectIds].sort() : null;
      const subjectsChanged =
        patchSubjects !== null &&
        (patchSubjects.length !== existingSubjects.length ||
          patchSubjects.some((sid, idx) => sid !== existingSubjects[idx]));

      const affectsAcademicMembership =
        (patch.classId !== undefined && patch.classId !== existing.classId) ||
        (patch.subclass !== undefined && patch.subclass !== existing.subclass) ||
        (patch.mode !== undefined && patch.mode !== existing.mode) ||
        subjectsChanged;
      if (affectsAcademicMembership) {
        if (blockIfClassGenerated(existing.classId)) return;
        if (patch.classId && patch.classId !== existing.classId) {
          if (blockIfClassGenerated(patch.classId)) return;
        }
      }
    }
    setDb((prev) => ({
      ...prev,
      students: prev.students.map((s) => {
        if (s.id !== id) return s;
        const nextIsSpecial =
          patch.isSpecialStudent !== undefined ? Boolean(patch.isSpecialStudent) : Boolean(s.isSpecialStudent);
        const baseResultSetting = patch.resultSetting
          ? { ...s.resultSetting, ...patch.resultSetting }
          : { ...s.resultSetting };
        return {
          ...s,
          ...patch,
          isSpecialStudent: nextIsSpecial,
          resultSetting: {
            ...baseResultSetting,
            exemptFromPosition: nextIsSpecial
              ? true
              : patch.resultSetting !== undefined
                ? Boolean(patch.resultSetting.exemptFromPosition)
                : patch.isSpecialStudent === false
                  ? false
                  : Boolean(baseResultSetting.exemptFromPosition),
          },
        };
      }),
    }));
    showToast('Student record updated');
  };

  const deleteStudents = (ids: string[]) => {
    const idSet = new Set(ids);
    if (idSet.size === 0) return;

    const affectedGenerated = dbRef.current.students.find(
      (s) => idSet.has(s.id) && isClassGeneratedActive(s.classId)
    );
    if (affectedGenerated) {
      blockIfClassGenerated(affectedGenerated.classId);
      return;
    }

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
    const stu = dbRef.current.students.find((s) => s.id === id);
    if (stu && blockIfClassGenerated(stu.classId)) return;
    setDb((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === id ? { ...s, mode: s.mode === 'Active' ? 'Suspended' : 'Active' } : s
      ),
    }));
  };

  const updateStudentSubjects = (studentId: string, subjectIds: string[]) => {
    const stu = dbRef.current.students.find((s) => s.id === studentId);
    if (stu && blockIfClassGenerated(stu.classId)) return;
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
    const stu = dbRef.current.students.find((s) => s.id === studentId);
    if (stu) {
      const activeGenKey = makeClassTermKey(
        dbRef.current.schoolInfo.activeSession,
        dbRef.current.schoolInfo.activeTerm,
        stu.classId
      );
      if (dbRef.current.generatedResults[activeGenKey]?.status === 'Ready') {
        showToast(
          'This class result is already generated. Re-open (ungenerate) the result first to modify subjects or scores.',
          'error'
        );
        return;
      }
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
      students: prev.students.map((s) =>
        s.id === studentId
          ? {
              ...s,
              resultSetting: {
                ...resultSetting,
                exemptFromPosition: s.isSpecialStudent ? true : Boolean(resultSetting.exemptFromPosition),
              },
            }
          : s
      ),
    }));
    showToast('Student result settings saved');
  };

  const toggleSpecialStudent = (studentId: string) => {
    const existing = dbRef.current.students.find((s) => s.id === studentId);
    if (!existing) return;
    const nextVal = !existing.isSpecialStudent;
    setDb((prev) => ({
      ...prev,
      students: prev.students.map((s) =>
        s.id === studentId
          ? {
              ...s,
              isSpecialStudent: nextVal,
              resultSetting: {
                ...s.resultSetting,
                exemptFromPosition: nextVal,
              },
            }
          : s
      ),
    }));
    const fullName = getStudentFullName(existing);
    showToast(
      nextVal
        ? `${fullName} highlighted as Special Student (special grading & no class/sub-class positioning)`
        : `Removed Special Student highlight from ${fullName}`,
      nextVal ? 'success' : 'info'
    );
  };

  const bulkPromoteStudents = (fromClassId: string, toClassId: string): number => {
    if (blockIfClassGenerated(fromClassId) || blockIfClassGenerated(toClassId)) {
      return 0;
    }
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

  const deleteStaffMembers = (ids: string[]) => {
    const idSet = new Set(ids);
    if (idSet.size === 0) return;

    setDb((prev) => ({
      ...prev,
      staff: prev.staff.filter((s) => !idSet.has(s.id)),
      subjectAllocations: prev.subjectAllocations.filter((a) => !idSet.has(a.staffId)),
      classTeacherAllocations: prev.classTeacherAllocations.filter((a) => !idSet.has(a.staffId)),
    }));

    if (session?.role === 'staff' && session.staffId && idSet.has(session.staffId)) {
      if (session.impersonatedByAdmin) {
        setSession({ role: 'admin', displayName: 'ADMINISTRATOR' });
      } else {
        setSession(null);
      }
    }

    showToast(
      idSet.size === 1 ? 'Staff deleted' : `${idSet.size} staff members deleted`,
      'info'
    );
  };

  const deleteStaff = (id: string) => {
    deleteStaffMembers([id]);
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
    if (blockIfClassGenerated(id)) return;
    setDb((prev) => ({
      ...prev,
      classes: prev.classes.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
    showToast('Class updated');
  };

  const deleteClass = (id: string) => {
    if (blockIfClassGenerated(id)) return;
    setDb((prev) => ({
      ...prev,
      classes: prev.classes.filter((c) => c.id !== id),
      subjectAllocations: prev.subjectAllocations.filter((a) => a.classId !== id),
      classTeacherAllocations: prev.classTeacherAllocations.filter((a) => a.classId !== id),
    }));
    showToast('Class deleted', 'info');
  };

  const addSubclassToClass = (classId: string, subclassName: string) => {
    if (blockIfClassGenerated(classId)) return;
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
    if (blockIfClassGenerated(classId)) return;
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
    if (blockIfClassGenerated(classId)) return;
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
    if (blockIfClassGenerated(classId)) return;
    setDb((prev) => {
      const oldClass = prev.classes.find((c) => c.id === classId);
      const oldSubs = oldClass?.subjectIds || [];
      const addedSubs = subjectIds.filter((id) => !oldSubs.includes(id));
      const removedSet = new Set(oldSubs.filter((id) => !subjectIds.includes(id)));

      return {
        ...prev,
        classes: prev.classes.map((c) => (c.id === classId ? { ...c, subjectIds } : c)),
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
    const generatedCls = dbRef.current.classes.find(
      (c) => c.subjectIds.includes(id) && isClassGeneratedActive(c.id)
    );
    if (generatedCls) {
      blockIfClassGenerated(generatedCls.id);
      return;
    }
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
    status: 'Draft' | 'Submitted',
    options?: {
      silent?: boolean;
      preserveSubmittedStatus?: boolean;
      editedStudentIds?: string[];
    }
  ) => {
    const key = makeSheetKey(sessionName, term, classId, subjectId);
    const genKey = makeClassTermKey(sessionName, term, classId);
    if (dbRef.current.generatedResults[genKey]?.status === 'Ready') {
      if (!options?.silent) {
        showToast(
          'Scores are locked because this class result has been generated. Re-open (ungenerate) the result first to edit scores.',
          'error'
        );
      }
      return;
    }
    setDb((prev) => {
      if (prev.generatedResults[genKey]?.status === 'Ready') {
        return prev;
      }
      const existing = prev.scoreSheets[key];
      const nextStatus =
        options?.preserveSubmittedStatus && existing?.status === 'Submitted' && status === 'Draft'
          ? 'Submitted'
          : status;
      let mergedScores = scores;
      if (options?.editedStudentIds) {
        const nextMap = { ...(existing?.scores || {}) };
        for (const sid of options.editedStudentIds) {
          if (scores[sid]) {
            nextMap[sid] = scores[sid];
          } else {
            delete nextMap[sid];
          }
        }
        mergedScores = nextMap;
      }
      return {
        ...prev,
        scoreSheets: {
          ...prev.scoreSheets,
          [key]: {
            key,
            session: sessionName,
            term,
            classId,
            subjectId,
            status: nextStatus,
            updatedBy: session?.displayName || 'ADMINISTRATOR',
            updatedAt: new Date().toISOString(),
            scores: mergedScores,
          },
        },
      };
    });
    if (!options?.silent) {
      showToast(status === 'Submitted' ? 'Scores submitted successfully' : 'Score draft saved');
    }
  };

  const saveSingleStudentScores = (
    sessionName: string,
    term: TermName,
    classId: string,
    studentId: string,
    subjectScores: Record<string, StudentScoreEntry>,
    status: 'Draft' | 'Submitted',
    options?: { silent?: boolean }
  ) => {
    const genKey = makeClassTermKey(sessionName, term, classId);
    if (dbRef.current.generatedResults[genKey]?.status === 'Ready') {
      if (!options?.silent) {
        showToast(
          'Scores are locked because this class result has been generated. Re-open (ungenerate) the result first to edit scores.',
          'error'
        );
      }
      return;
    }
    setDb((prev) => {
      if (prev.generatedResults[genKey]?.status === 'Ready') {
        return prev;
      }
      const nextSheets = { ...prev.scoreSheets };
      for (const [subjectId, entry] of Object.entries(subjectScores)) {
        const key = makeSheetKey(sessionName, term, classId, subjectId);
        const existing = nextSheets[key];
        const nextStatus =
          existing?.status === 'Submitted' && status === 'Draft' ? 'Submitted' : status;
        const nextScores = { ...(existing?.scores || {}) };
        const hasVal =
          Number(entry.ca1 || 0) > 0 ||
          Number(entry.ca2 || 0) > 0 ||
          Number(entry.ca3 || 0) > 0 ||
          Number(entry.exam || 0) > 0;
        if (hasVal) {
          nextScores[studentId] = entry;
        } else {
          delete nextScores[studentId];
        }
        nextSheets[key] = {
          key,
          session: sessionName,
          term,
          classId,
          subjectId,
          status: nextStatus,
          updatedBy: session?.displayName || 'ADMINISTRATOR',
          updatedAt: new Date().toISOString(),
          scores: nextScores,
        };
      }
      return {
        ...prev,
        scoreSheets: nextSheets,
      };
    });
    if (!options?.silent) {
      showToast(
        status === 'Submitted'
          ? 'Student subject scores submitted'
          : 'Student score draft saved'
      );
    }
  };

  const bulkApplyUploadedScores = (
    sessionName: string,
    term: TermName,
    items: {
      classId: string;
      subjectId: string;
      studentId: string;
      entry: Partial<StudentScoreEntry>;
    }[],
    status: 'Draft' | 'Submitted'
  ): { appliedCount: number; sheetsUpdated: number; skippedLockedCount: number } => {
    if (items.length === 0) {
      return { appliedCount: 0, sheetsUpdated: 0, skippedLockedCount: 0 };
    }

    let appliedCount = 0;
    let skippedLockedCount = 0;
    const touchedSheetKeys = new Set<string>();

    setDb((prev) => {
      const nextSheets = { ...prev.scoreSheets };

      for (const item of items) {
        const genKey = makeClassTermKey(sessionName, term, item.classId);
        if (prev.generatedResults[genKey]?.status === 'Ready') {
          skippedLockedCount++;
          continue;
        }

        const cls = prev.classes.find((c) => c.id === item.classId);
        const comps = (cls && prev.scoreSettings[cls.group]) || prev.scoreSettings.PRIMARY;
        const compMap = new Map(comps.map((c) => [c.key, c]));

        const key = makeSheetKey(sessionName, term, item.classId, item.subjectId);
        const existing = nextSheets[key];
        const nextStatus =
          existing?.status === 'Submitted' && status === 'Draft' ? 'Submitted' : status;
        const nextScores = { ...(existing?.scores || {}) };
        const prevEntry = nextScores[item.studentId] || { ca1: 0, ca2: 0, ca3: 0, exam: 0 };

        const clamp = (k: 'ca1' | 'ca2' | 'ca3' | 'exam', incoming: number | undefined) => {
          if (incoming === undefined) return prevEntry[k] || 0;
          const cfg = compMap.get(k);
          if (!cfg || !cfg.enabled) return prevEntry[k] || 0;
          return Math.min(cfg.max, Math.max(0, incoming));
        };

        const merged: StudentScoreEntry = {
          ca1: clamp('ca1', item.entry.ca1),
          ca2: clamp('ca2', item.entry.ca2),
          ca3: clamp('ca3', item.entry.ca3),
          exam: clamp('exam', item.entry.exam),
        };

        const hasVal =
          Number(merged.ca1 || 0) > 0 ||
          Number(merged.ca2 || 0) > 0 ||
          Number(merged.ca3 || 0) > 0 ||
          Number(merged.exam || 0) > 0;

        if (hasVal) {
          nextScores[item.studentId] = merged;
        } else {
          delete nextScores[item.studentId];
        }

        nextSheets[key] = {
          key,
          session: sessionName,
          term,
          classId: item.classId,
          subjectId: item.subjectId,
          status: nextStatus,
          updatedBy: session?.displayName || 'ADMINISTRATOR',
          updatedAt: new Date().toISOString(),
          scores: nextScores,
        };
        touchedSheetKeys.add(key);
        appliedCount++;
      }

      if (appliedCount === 0) return prev;
      return {
        ...prev,
        scoreSheets: nextSheets,
      };
    });

    if (appliedCount > 0) {
      showToast(
        `Uploaded scores for ${appliedCount} record(s) across ${touchedSheetKeys.size} subject sheet(s)`
      );
    } else if (skippedLockedCount > 0) {
      showToast('No scores uploaded because the target class result is generated (Locked).', 'error');
    }

    return {
      appliedCount,
      sheetsUpdated: touchedSheetKeys.size,
      skippedLockedCount,
    };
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
    if (blockIfClassGenerated(classId, sessionName, term)) return;
    const key = makeSheetKey(sessionName, term, classId, subjectId);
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
    record: Omit<StudentBehaviourRecord, 'key'>,
    options?: { silent?: boolean }
  ) => {
    const stu = dbRef.current.students.find((s) => s.id === studentId);
    if (stu && isClassGeneratedInTerm(sessionName, term, stu.classId)) {
      if (!options?.silent) {
        blockIfClassGenerated(stu.classId, sessionName, term);
      }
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
    if (!options?.silent) {
      showToast('Behaviour & attendance saved');
    }
  };

  const saveBulkBehaviours = (
    sessionName: string,
    term: TermName,
    classId: string,
    records: Record<string, Omit<StudentBehaviourRecord, 'key'>>,
    options?: { silent?: boolean }
  ) => {
    if (classId && isClassGeneratedInTerm(sessionName, term, classId)) {
      if (!options?.silent) {
        blockIfClassGenerated(classId, sessionName, term);
      }
      return;
    }
    const entries = Object.entries(records);
    if (entries.length === 0) return;
    setDb((prev) => {
      const nextBehaviours = { ...prev.behaviours };
      for (const [studentId, record] of entries) {
        const key = makeStudentTermKey(sessionName, term, studentId);
        nextBehaviours[key] = { key, ...record };
      }
      return {
        ...prev,
        behaviours: nextBehaviours,
      };
    });
    if (!options?.silent) {
      showToast('Behaviour & attendance saved');
    }
  };

  const saveStudentRemark = (
    sessionName: string,
    term: TermName,
    studentId: string,
    record: Omit<StudentRemarkRecord, 'key'>
  ) => {
    const stu = dbRef.current.students.find((s) => s.id === studentId);
    if (stu && blockIfClassGenerated(stu.classId, sessionName, term)) return;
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
    const latestDb = dbRef.current;
    const cls = latestDb.classes.find((c) => c.id === classId);
    const summary = computeClassResults(latestDb, sessionName, term, classId);
    if (!summary || !summary.isComplete) {
      const reason =
        summary?.incompleteReasons[0] ||
        'All subjects and student scores must be completed and submitted before generating.';
      showToast(`Cannot generate ${cls?.name || 'class'} result: ${reason}`, 'error');
      return { ok: false, error: reason };
    }
    const key = makeClassTermKey(sessionName, term, classId);
    fastPushRef.current = true;
    setDb((prev) => {
      const prevEntry = prev.generatedResults[key];
      const nextRev = (prevEntry?.rev || 0) + 1;
      return {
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
            rev: nextRev,
          },
        },
      };
    });
    showToast(`Results assembled & generated for ${cls?.name || 'class'}`);
    return { ok: true };
  };

  const unpublishClassResult = (sessionName: string, term: TermName, classId: string) => {
    const key = makeClassTermKey(sessionName, term, classId);
    fastPushRef.current = true;
    setDb((prev) => {
      const prevEntry = prev.generatedResults[key];
      const nextRev = (prevEntry?.rev || 0) + 1;
      return {
        ...prev,
        generatedResults: {
          ...prev.generatedResults,
          [key]: {
            key,
            session: sessionName,
            term,
            classId,
            status: 'Not Ready',
            generatedAt: new Date().toISOString(),
            generatedBy: session?.displayName || 'ADMINISTRATOR',
            rev: nextRev,
          },
        },
      };
    });
    showToast('Class result re-opened (ungenerated). Scores can now be edited.', 'info');
  };

  const updateScoreSettings = (group: ClassGroup, components: ScoreComponentConfig[]) => {
    const generatedCls = dbRef.current.classes.find(
      (c) => c.group === group && isClassGeneratedActive(c.id)
    );
    if (generatedCls) {
      blockIfClassGenerated(generatedCls.id);
      return;
    }
    setDb((prev) => ({
      ...prev,
      scoreSettings: { ...prev.scoreSettings, [group]: components },
    }));
    showToast(`Score configuration updated for ${group}`);
  };

  const updateGradeSettings = (group: ClassGroup, rules: GradeRule[]) => {
    const generatedCls = dbRef.current.classes.find(
      (c) => c.group === group && isClassGeneratedActive(c.id)
    );
    if (generatedCls) {
      blockIfClassGenerated(generatedCls.id);
      return;
    }
    setDb((prev) => ({
      ...prev,
      gradeSettings: { ...prev.gradeSettings, [group]: rules },
    }));
    showToast(`Grade scale updated for ${group}`);
  };

  const updateSpecialGradeSettings = (rules: GradeRule[]) => {
    const generatedSpecialCls = dbRef.current.classes.find(
      (c) =>
        isClassGeneratedActive(c.id) &&
        dbRef.current.students.some(
          (s) => s.classId === c.id && s.mode === 'Active' && Boolean(s.isSpecialStudent)
        )
    );
    if (generatedSpecialCls) {
      blockIfClassGenerated(generatedSpecialCls.id);
      return;
    }
    setDb((prev) => ({
      ...prev,
      specialGradeSettings: rules,
    }));
    showToast('Special Student grading scale updated');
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
    if (blockIfClassGenerated(inq.desiredClassId)) return;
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

  const saveInventoryItem = (item: InventoryItem) => {
    setDb((prev) => {
      const exists = (prev.inventory || []).some((i) => i.id === item.id);
      return {
        ...prev,
        inventory: exists
          ? prev.inventory.map((i) => (i.id === item.id ? item : i))
          : [item, ...(prev.inventory || [])],
      };
    });
  };

  const deleteInventoryItem = (id: string) => {
    setDb((prev) => ({
      ...prev,
      inventory: (prev.inventory || []).filter((i) => i.id !== id),
    }));
  };

  const recordInventoryTransaction = (tx: InventoryTransaction) => {
    setDb((prev) => {
      const items = prev.inventory || [];
      const item = items.find((i) => i.id === tx.itemId);
      let updatedItems = items;
      if (item) {
        const delta = tx.type === 'Restock' ? tx.quantity : -tx.quantity;
        const newQty = Math.max(0, item.quantity + delta);
        updatedItems = items.map((i) =>
          i.id === item.id ? { ...i, quantity: newQty, updatedAt: new Date().toISOString() } : i
        );
      }
      return {
        ...prev,
        inventory: updatedItems,
        inventoryTransactions: [tx, ...(prev.inventoryTransactions || [])],
      };
    });
  };

  const saveFeeStructure = (item: FeeStructureItem) => {
    setDb((prev) => {
      const list = prev.feeStructures || [];
      const exists = list.some((f) => f.id === item.id);
      return {
        ...prev,
        feeStructures: exists
          ? list.map((f) => (f.id === item.id ? item : f))
          : [item, ...list],
      };
    });
  };

  const deleteFeeStructure = (id: string) => {
    setDb((prev) => ({
      ...prev,
      feeStructures: (prev.feeStructures || []).filter((f) => f.id !== id),
    }));
  };

  const recordFeePayment = (payment: FeePaymentRecord) => {
    setDb((prev) => ({
      ...prev,
      feePayments: [payment, ...(prev.feePayments || [])],
    }));
  };

  const deleteFeePayment = (id: string) => {
    setDb((prev) => ({
      ...prev,
      feePayments: (prev.feePayments || []).filter((p) => p.id !== id),
    }));
  };

  const saveExpense = (expense: SchoolExpenseRecord) => {
    setDb((prev) => {
      const list = prev.expenses || [];
      const exists = list.some((e) => e.id === expense.id);
      return {
        ...prev,
        expenses: exists
          ? list.map((e) => (e.id === expense.id ? expense : e))
          : [expense, ...list],
      };
    });
  };

  const deleteExpense = (id: string) => {
    setDb((prev) => ({
      ...prev,
      expenses: (prev.expenses || []).filter((e) => e.id !== id),
    }));
  };

  const importDatabase = (data: PortalDatabase) => {
    const hydrated = {
      ...hydrateDatabase(data),
      metaUpdatedAt: Date.now(),
    };
    isDirtyRef.current = true;
    dbRef.current = hydrated;
    persistDbToLocalStorage(hydrated, true);
    setDbRaw(hydrated);
    showToast('Portal database restored; syncing online...');
    void flushPushToServer(true).then((ok) => {
      if (ok) {
        showToast('Portal data synced to database');
      }
    });
  };

  const resetDemoData = () => {
    const fresh: PortalDatabase = {
      ...INITIAL_PORTAL_DATA,
      metaUpdatedAt: Date.now(),
    };
    isDirtyRef.current = true;
    dbRef.current = fresh;
    persistDbToLocalStorage(fresh, true);
    setDbRaw(fresh);
    void flushPushToServer(true);
    showToast('All portal data cleared', 'info');
  };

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
        loginAsAdmin,
        loginAsStaff,
        refreshFromServer,
        syncWithServer,
        pendingInviteStaff,
        clearPendingInviteStaff: () => setPendingInviteStaff(null),
        supabaseSetupGuide,
        dismissSupabaseSetupGuide: () => setSupabaseSetupGuide(null),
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
        toggleSpecialStudent,
        bulkPromoteStudents,
        admitParent,
        updateParent,
        deleteParent,
        linkStudentParent,
        employStaff,
        updateStaff,
        deleteStaff,
        deleteStaffMembers,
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
        bulkApplyUploadedScores,
        saveExtraScores,
        saveStudentBehaviour,
        saveBulkBehaviours,
        saveStudentRemark,
        generateClassResult,
        unpublishClassResult,
        updateScoreSettings,
        updateGradeSettings,
        updateSpecialGradeSettings,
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
        saveInventoryItem,
        deleteInventoryItem,
        recordInventoryTransaction,
        saveFeeStructure,
        deleteFeeStructure,
        recordFeePayment,
        deleteFeePayment,
        saveExpense,
        deleteExpense,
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
