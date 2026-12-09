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

const LEGACY_DB_STORAGE_KEY_V2 = 'glolight_exam_portal_db_v2';
const LEGACY_DB_STORAGE_KEY_V1 = 'glolight_exam_portal_db_v1';
const LEGACY_SESSION_STORAGE_KEY = 'glolight_exam_portal_session_v1';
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

export interface PublicPortalStatus {
  loaded: boolean;
  adminInitialized: boolean;
  staffCount: number;
  schoolInfo: {
    name: string;
    address: string;
    activeSession: string;
    activeTerm: TermName;
    logoUrl: string;
  };
}

interface PortalContextValue {
  db: PortalDatabase;
  session: AuthSession | null;
  publicStatus: PublicPortalStatus;
  activePage: PortalPageId;
  setActivePage: (page: PortalPageId) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  toasts: ToastItem[];
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;

  // Auth & Sync
  setupAdminAccount: (
    username: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  loginAsAdmin: (
    username: string,
    password: string
  ) => Promise<{ ok: boolean; needsSetup?: boolean; error?: string }>;
  resetAdminPassword: (
    newPassword: string,
    username?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  loginAsStaff: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  refreshFromServer: () => Promise<PortalDatabase>;
  switchToStaffView: (staffId: string) => void;
  switchBackToAdmin: () => void;
  logout: () => void;
  changeAdminPassword: (
    currentPwd: string,
    newPwd: string
  ) => Promise<{ ok: boolean; error?: string }>;
  changeStaffOwnPassword: (
    currentPwd: string,
    newPwd: string
  ) => Promise<{ ok: boolean; error?: string }>;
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
    Boolean(d.schoolInfo.logoUrl)
  );
}

function readLegacyLocalDbIfCustom(): PortalDatabase | null {
  try {
    localStorage.removeItem(LEGACY_DB_STORAGE_KEY_V1);
    localStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
    const raw = localStorage.getItem(LEGACY_DB_STORAGE_KEY_V2);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PortalDatabase> & {
        subscription?: { smsUnits?: number };
      };
      if (parsed && parsed.schoolInfo && Array.isArray(parsed.classes)) {
        const hydrated = hydrateDatabase(parsed);
        if (hasCustomPortalData(hydrated)) {
          return hydrated;
        }
      }
    }
  } catch {
    // Ignore invalid storage
  }
  return null;
}

function clearLegacyLocalStorage(): void {
  try {
    localStorage.removeItem(LEGACY_DB_STORAGE_KEY_V2);
    localStorage.removeItem(LEGACY_DB_STORAGE_KEY_V1);
    localStorage.removeItem(LEGACY_SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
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

const DEFAULT_PUBLIC_STATUS: PublicPortalStatus = {
  loaded: false,
  adminInitialized: true,
  staffCount: 0,
  schoolInfo: {
    name: INITIAL_PORTAL_DATA.schoolInfo.name,
    address: INITIAL_PORTAL_DATA.schoolInfo.address,
    activeSession: INITIAL_PORTAL_DATA.schoolInfo.activeSession,
    activeTerm: INITIAL_PORTAL_DATA.schoolInfo.activeTerm,
    logoUrl: INITIAL_PORTAL_DATA.schoolInfo.logoUrl || '',
  },
};

export const PortalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDbRaw] = useState<PortalDatabase>(INITIAL_PORTAL_DATA);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [publicStatus, setPublicStatus] = useState<PublicPortalStatus>(DEFAULT_PUBLIC_STATUS);
  const [activePage, setActivePage] = useState<PortalPageId>(loadInitialActivePage);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [mutationSeq, setMutationSeq] = useState(0);

  // Strictly in-memory session token (never stored in localStorage/sessionStorage)
  const authTokenRef = useRef<string | null>(null);
  const dbRef = useRef(db);
  dbRef.current = db;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const publicStatusRef = useRef(publicStatus);
  publicStatusRef.current = publicStatus;
  const pendingMutationRef = useRef(false);
  const inFlightSaveRef = useRef(false);
  const lastSyncedStudentsRef = useRef<Student[]>([]);
  const syncQueueRef = useRef<Promise<void>>(Promise.resolve());

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const setDb: React.Dispatch<React.SetStateAction<PortalDatabase>> = useCallback((updater) => {
    pendingMutationRef.current = true;
    setDbRaw((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      return {
        ...next,
        metaUpdatedAt: Date.now(),
      };
    });
    setMutationSeq((n) => n + 1);
  }, []);

  const apiRequestJson = useCallback(
    async <T,>(
      url: string,
      init?: RequestInit,
      retries = 2
    ): Promise<{ ok: boolean; status: number; data: T | null; errorMessage?: string }> => {
      for (let attempt = 0; attempt <= retries; attempt++) {
        try {
          const res = await fetch(url, {
            credentials: 'same-origin',
            cache: 'no-store',
            ...init,
          });
          const text = await res.text();
          const contentType = res.headers.get('content-type') || '';

          if (res.status === 502 || res.status === 503 || res.status === 504) {
            if (attempt < retries) {
              await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
              continue;
            }
            return {
              ok: false,
              status: res.status,
              data: null,
              errorMessage: 'Server is still starting up. Please wait a few seconds and try again.',
            };
          }

          if (contentType.includes('text/html') || text.trimStart().startsWith('<')) {
            if (res.url.includes('__cookie_check') || text.includes('__cookie_check')) {
              return {
                ok: false,
                status: res.status,
                data: null,
                errorMessage: 'Preview session expired. Please refresh the browser page and sign in again.',
              };
            }
            if (attempt < retries) {
              await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
              continue;
            }
            return {
              ok: false,
              status: res.status,
              data: null,
              errorMessage: `Unexpected server response (${res.status}). Please reload the page and try again.`,
            };
          }

          let parsed: T | null = null;
          if (text) {
            parsed = JSON.parse(text) as T;
          }
          return {
            ok: res.ok,
            status: res.status,
            data: parsed,
          };
        } catch {
          if (attempt < retries) {
            await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
            continue;
          }
          return {
            ok: false,
            status: 0,
            data: null,
            errorMessage: 'Network error reaching the portal server. Please refresh and try again.',
          };
        }
      }
      return {
        ok: false,
        status: 0,
        data: null,
        errorMessage: 'Unable to reach portal server. Please try again.',
      };
    },
    []
  );

  const fetchPublicStatus = useCallback(async (): Promise<PublicPortalStatus> => {
    const res = await apiRequestJson<{
      adminInitialized?: boolean;
      staffCount?: number;
      schoolInfo?: PublicPortalStatus['schoolInfo'];
    }>('/api/portal/public-status');
    if (!res.ok || !res.data) return publicStatusRef.current;

    const nextStatus: PublicPortalStatus = {
      loaded: true,
      adminInitialized: Boolean(res.data.adminInitialized),
      staffCount: Number(res.data.staffCount) || 0,
      schoolInfo: res.data.schoolInfo || DEFAULT_PUBLIC_STATUS.schoolInfo,
    };
    setPublicStatus(nextStatus);
    if (!sessionRef.current) {
      setDbRaw((prev) => ({
        ...prev,
        schoolInfo: {
          ...prev.schoolInfo,
          name: nextStatus.schoolInfo.name,
          address: nextStatus.schoolInfo.address,
          activeSession: nextStatus.schoolInfo.activeSession,
          activeTerm: nextStatus.schoolInfo.activeTerm,
          logoUrl: nextStatus.schoolInfo.logoUrl,
        },
      }));
    }
    return nextStatus;
  }, [apiRequestJson]);

  const refreshFromServer = useCallback(async (): Promise<PortalDatabase> => {
    const token = authTokenRef.current;
    if (!token) {
      await fetchPublicStatus();
      return dbRef.current;
    }

    if (pendingMutationRef.current || inFlightSaveRef.current) {
      return dbRef.current;
    }

    try {
      const res = await fetch('/api/portal/state', {
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.status === 401 || res.status === 403) {
        authTokenRef.current = null;
        setSession(null);
        setDbRaw(INITIAL_PORTAL_DATA);
        await fetchPublicStatus();
        showToast('Your portal session expired. Please sign in again.', 'info');
        return INITIAL_PORTAL_DATA;
      }
      if (!res.ok) return dbRef.current;
      const payload = (await res.json()) as { ok?: boolean; db?: Partial<PortalDatabase> };
      if (
        payload.ok &&
        payload.db &&
        !pendingMutationRef.current &&
        !inFlightSaveRef.current
      ) {
        const hydrated = hydrateDatabase(payload.db);
        setDbRaw(hydrated);
        dbRef.current = hydrated;
        lastSyncedStudentsRef.current = hydrated.students;
        return hydrated;
      }
    } catch {
      // Transient network error
    }
    return dbRef.current;
  }, [fetchPublicStatus, showToast]);

  // Initial public status load
  useEffect(() => {
    void fetchPublicStatus();
  }, [fetchPublicStatus]);

  // Global cross-device live sync: refresh on focus & periodic interval
  useEffect(() => {
    const onFocus = () => {
      if (authTokenRef.current) {
        void refreshFromServer();
      } else {
        void fetchPublicStatus();
      }
    };
    window.addEventListener('focus', onFocus);

    const interval = setInterval(() => {
      if (authTokenRef.current && !pendingMutationRef.current && !inFlightSaveRef.current) {
        void refreshFromServer();
      }
    }, 15000);

    return () => {
      window.removeEventListener('focus', onFocus);
      clearInterval(interval);
    };
  }, [fetchPublicStatus, refreshFromServer]);

  // Debounced transactional persistence to Cloud SQL PostgreSQL on local edits
  useEffect(() => {
    if (mutationSeq === 0) return;

    const timer = setTimeout(() => {
      const token = authTokenRef.current;
      const currentSession = sessionRef.current;
      const targetSnapshot = dbRef.current;

      if (!token || !currentSession) {
        pendingMutationRef.current = false;
        return;
      }

      syncQueueRef.current = syncQueueRef.current.then(async () => {
        const activeToken = authTokenRef.current;
        const activeSess = sessionRef.current;
        if (!activeToken || !activeSess) {
          pendingMutationRef.current = false;
          return;
        }

        inFlightSaveRef.current = true;
        pendingMutationRef.current = false;
        try {
          const isAdminWrite =
            activeSess.role === 'admin' || Boolean(activeSess.impersonatedByAdmin);

          if (isAdminWrite) {
            const res = await fetch('/api/portal/admin/state', {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${activeToken}`,
              },
              body: JSON.stringify({ db: targetSnapshot }),
            });
            if (res.status === 401 || res.status === 403) {
              authTokenRef.current = null;
              setSession(null);
              showToast('Administrator session expired. Please sign in again.', 'error');
              return;
            }
            if (!res.ok) {
              showToast('Could not save changes to server. Please try again.', 'error');
              return;
            }
            lastSyncedStudentsRef.current = targetSnapshot.students;
          } else {
            const prevMap = new Map(
              lastSyncedStudentsRef.current.map((s) => [s.id, s])
            );
            const studentSubjectUpdates = targetSnapshot.students
              .filter((s) => {
                const prev = prevMap.get(s.id);
                if (!prev) return false;
                return (
                  JSON.stringify(prev.subjectIds || []) !==
                    JSON.stringify(s.subjectIds || []) ||
                  JSON.stringify(prev.excludedSubjectIds || []) !==
                    JSON.stringify(s.excludedSubjectIds || [])
                );
              })
              .map((s) => ({
                studentId: s.id,
                subjectIds: s.subjectIds || [],
                excludedSubjectIds: s.excludedSubjectIds || [],
              }));

            const res = await fetch('/api/portal/staff/state', {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${activeToken}`,
              },
              body: JSON.stringify({
                scoreSheets: targetSnapshot.scoreSheets,
                extraSheets: targetSnapshot.extraSheets,
                behaviours: targetSnapshot.behaviours,
                remarks: targetSnapshot.remarks,
                studentSubjectUpdates,
                postLikes: targetSnapshot.posts.map((p) => ({
                  id: p.id,
                  likes: p.likes,
                })),
                cbtAssessments: targetSnapshot.cbtAssessments,
              }),
            });
            if (res.status === 401 || res.status === 403) {
              authTokenRef.current = null;
              setSession(null);
              showToast('Staff session expired or inactive. Please sign in again.', 'error');
              return;
            }
            if (!res.ok) {
              showToast('Could not save staff updates to server.', 'error');
              return;
            }
            lastSyncedStudentsRef.current = targetSnapshot.students;
          }
        } catch {
          showToast('Connection error while saving changes.', 'error');
        } finally {
          inFlightSaveRef.current = false;
        }
      });
    }, 150);

    return () => clearTimeout(timer);
  }, [mutationSeq, showToast]);

  useEffect(() => {
    if (!session) return;
    try {
      localStorage.setItem(ACTIVE_PAGE_STORAGE_KEY, activePage);
      if (typeof window !== 'undefined') {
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

  const currentStaff =
    session?.role === 'staff' && session.staffId
      ? db.staff.find((s) => s.id === session.staffId) || null
      : null;

  // Auth
  const setupAdminAccount = async (
    username: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const legacySeed = readLegacyLocalDbIfCustom();
    const res = await apiRequestJson<{
      ok?: boolean;
      token?: string;
      db?: Partial<PortalDatabase>;
      error?: string;
    }>('/api/auth/admin/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: username.trim() || 'admin',
        password,
        initialDb: legacySeed,
      }),
    });
    if (!res.ok || !res.data?.ok || !res.data.token || !res.data.db) {
      return {
        ok: false,
        error:
          res.data?.error ||
          res.errorMessage ||
          'Could not initialize Administrator account.',
      };
    }

    clearLegacyLocalStorage();
    const hydrated = hydrateDatabase(res.data.db);
    authTokenRef.current = res.data.token;
    pendingMutationRef.current = false;
    setDbRaw(hydrated);
    dbRef.current = hydrated;
    lastSyncedStudentsRef.current = hydrated.students;
    setPublicStatus((prev) => ({ ...prev, loaded: true, adminInitialized: true }));
    setSession({ role: 'admin', displayName: 'ADMINISTRATOR' });
    setActivePage('dashboard');
    showToast('Administrator account created & signed in');
    return { ok: true };
  };

  const loginAsAdmin = async (
    username: string,
    password: string
  ): Promise<{ ok: boolean; needsSetup?: boolean; error?: string }> => {
    const localSnapshot = readLegacyLocalDbIfCustom();
    const res = await apiRequestJson<{
      ok?: boolean;
      needsSetup?: boolean;
      token?: string;
      db?: Partial<PortalDatabase>;
      error?: string;
    }>('/api/auth/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        password,
        localDbSnapshot: localSnapshot,
      }),
    });
    if (!res.ok || !res.data?.ok || !res.data.token || !res.data.db) {
      if (res.data?.needsSetup) {
        setPublicStatus((prev) => ({ ...prev, loaded: true, adminInitialized: false }));
      }
      return {
        ok: false,
        needsSetup: res.data?.needsSetup,
        error:
          res.data?.error ||
          res.errorMessage ||
          'Invalid Administrator credentials.',
      };
    }

    if (localSnapshot) {
      clearLegacyLocalStorage();
    }
    const hydrated = hydrateDatabase(res.data.db);
    authTokenRef.current = res.data.token;
    pendingMutationRef.current = false;
    setDbRaw(hydrated);
    dbRef.current = hydrated;
    lastSyncedStudentsRef.current = hydrated.students;
    setSession({ role: 'admin', displayName: 'ADMINISTRATOR' });
    setActivePage('dashboard');
    showToast('Signed in as Administrator');
    return { ok: true };
  };

  const resetAdminPassword = async (
    newPassword: string,
    username?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const localSnapshot = readLegacyLocalDbIfCustom();
    const res = await apiRequestJson<{
      ok?: boolean;
      token?: string;
      db?: Partial<PortalDatabase>;
      error?: string;
    }>('/api/auth/admin/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        newPassword,
        username: (username || '').trim() || 'admin',
        localDbSnapshot: localSnapshot,
      }),
    });
    if (!res.ok || !res.data?.ok || !res.data.token || !res.data.db) {
      return {
        ok: false,
        error:
          res.data?.error ||
          res.errorMessage ||
          'Could not reset Administrator credentials.',
      };
    }

    clearLegacyLocalStorage();
    const hydrated = hydrateDatabase(res.data.db);
    authTokenRef.current = res.data.token;
    pendingMutationRef.current = false;
    setDbRaw(hydrated);
    dbRef.current = hydrated;
    lastSyncedStudentsRef.current = hydrated.students;
    setPublicStatus((prev) => ({ ...prev, loaded: true, adminInitialized: true }));
    setSession({ role: 'admin', displayName: 'ADMINISTRATOR' });
    setActivePage('dashboard');
    showToast('Administrator credentials set & signed in');
    return { ok: true };
  };

  const loginAsStaff = async (
    identifier: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiRequestJson<{
      ok?: boolean;
      token?: string;
      staff?: Staff;
      db?: Partial<PortalDatabase>;
      error?: string;
    }>('/api/auth/staff/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    if (!res.ok || !res.data?.ok || !res.data.token || !res.data.staff || !res.data.db) {
      return {
        ok: false,
        error: res.data?.error || res.errorMessage || 'Unable to sign in.',
      };
    }

    const hydrated = hydrateDatabase(res.data.db);
    authTokenRef.current = res.data.token;
    pendingMutationRef.current = false;
    setDbRaw(hydrated);
    dbRef.current = hydrated;
    lastSyncedStudentsRef.current = hydrated.students;
    setSession({
      role: 'staff',
      staffId: res.data.staff.id,
      displayName: res.data.staff.fullName,
      impersonatedByAdmin: false,
    });
    setActivePage('subject-assess');
    showToast(`Signed in as ${res.data.staff.fullName}`);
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
    authTokenRef.current = null;
    pendingMutationRef.current = false;
    setSession(null);
    setActivePage('dashboard');
    setDbRaw({
      ...INITIAL_PORTAL_DATA,
      schoolInfo: {
        ...INITIAL_PORTAL_DATA.schoolInfo,
        ...publicStatusRef.current.schoolInfo,
      },
    });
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
    void fetchPublicStatus();
    showToast('Signed out of portal', 'info');
  };

  const changeAdminPassword = async (
    currentPwd: string,
    newPwd: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const token = authTokenRef.current;
    if (!token) return { ok: false, error: 'Not signed in.' };
    if (newPwd.trim().length < 4) {
      return { ok: false, error: 'New password must be at least 4 characters.' };
    }
    try {
      const res = await fetch('/api/auth/admin/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword: currentPwd, newPassword: newPwd.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'Could not update password.' };
      }
      showToast('Administrator password updated');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to update password.' };
    }
  };

  const changeStaffOwnPassword = async (
    currentPwd: string,
    newPwd: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const token = authTokenRef.current;
    if (!token) return { ok: false, error: 'Not signed in.' };
    if (newPwd.trim().length < 4) {
      return { ok: false, error: 'Password must be at least 4 characters.' };
    }
    try {
      const res = await fetch('/api/auth/staff/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword: currentPwd, newPassword: newPwd.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'Could not update password.' };
      }
      showToast('Staff password updated');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to update password.' };
    }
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
      staff: prev.staff.map((s) =>
        s.id === staffId ? { ...s, password: newPassword, passwordHash: '' } : s
      ),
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
    const hydrated = {
      ...hydrateDatabase(data),
      metaUpdatedAt: Date.now(),
    };
    setDb(hydrated);
    showToast('Portal database restored from backup');
  };

  const resetDemoData = () => {
    const fresh: PortalDatabase = {
      ...INITIAL_PORTAL_DATA,
      metaUpdatedAt: Date.now(),
    };
    setDb(fresh);
    showToast('All portal data cleared', 'info');
  };

  return (
    <PortalContext.Provider
      value={{
        db,
        session,
        publicStatus,
        activePage,
        setActivePage,
        sidebarOpen,
        setSidebarOpen,
        commandPaletteOpen,
        setCommandPaletteOpen,
        toasts,
        showToast,
        setupAdminAccount,
        loginAsAdmin,
        resetAdminPassword,
        loginAsStaff,
        refreshFromServer,
        switchToStaffView,
        switchBackToAdmin,
        logout,
        changeAdminPassword,
        changeStaffOwnPassword,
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
