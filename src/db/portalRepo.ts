import fs from 'fs';
import path from 'path';
import { INITIAL_PORTAL_DATA } from '../data/seedData.ts';
import {
  hashPasswordScrypt,
  verifyPasswordScrypt,
} from '../middleware/auth.ts';
import type {
  PortalDatabase,
  Staff,
  Student,
} from '../types/portal.ts';
import { makeClassTermKey } from '../utils/examEngine.ts';

const LOCAL_STORE_PATH = path.resolve(process.cwd(), '.data', 'portal-db.json');

export interface PublicPortalStatus {
  adminInitialized: boolean;
  staffCount: number;
  schoolInfo: {
    name: string;
    address: string;
    activeSession: string;
    activeTerm: PortalDatabase['schoolInfo']['activeTerm'];
    logoUrl: string;
  };
}

export interface StaffSyncPayload {
  scoreSheets: PortalDatabase['scoreSheets'];
  extraSheets: PortalDatabase['extraSheets'];
  behaviours: PortalDatabase['behaviours'];
  remarks: PortalDatabase['remarks'];
  studentSubjectUpdates: Array<{
    studentId: string;
    subjectIds: string[];
    excludedSubjectIds: string[];
  }>;
  postLikes: Array<{ id: string; likes: number }>;
  cbtAssessments: PortalDatabase['cbtAssessments'];
}

export function hydrateWithDefaults(input?: Partial<PortalDatabase> | null): PortalDatabase {
  return {
    ...INITIAL_PORTAL_DATA,
    ...(input || {}),
    schoolInfo: {
      ...INITIAL_PORTAL_DATA.schoolInfo,
      ...(input?.schoolInfo || {}),
    },
    scoreSettings: {
      ...INITIAL_PORTAL_DATA.scoreSettings,
      ...(input?.scoreSettings || {}),
    },
    gradeSettings: {
      ...INITIAL_PORTAL_DATA.gradeSettings,
      ...(input?.gradeSettings || {}),
    },
    staffSettings: {
      ...INITIAL_PORTAL_DATA.staffSettings,
      ...(input?.staffSettings || {}),
    },
    headSettings: {
      ...INITIAL_PORTAL_DATA.headSettings,
      ...(input?.headSettings || {}),
    },
  };
}

interface LocalStoreState {
  initialized: boolean;
  adminUsername: string;
  adminPasswordHash: string;
  db: PortalDatabase;
}

function loadLocalStoreFromDisk(): LocalStoreState {
  try {
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      const raw = fs.readFileSync(LOCAL_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LocalStoreState>;
      if (parsed && parsed.db) {
        const hydrated = hydrateWithDefaults(parsed.db);
        return {
          initialized: Boolean(parsed.initialized ?? true),
          adminUsername: parsed.adminUsername || hydrated.adminUsername || 'admin',
          adminPasswordHash:
            parsed.adminPasswordHash ||
            hashPasswordScrypt(
              process.env.ADMIN_PASSWORD?.trim() || INITIAL_PORTAL_DATA.adminPassword
            ),
          db: hydrated,
        };
      }
    }
  } catch (err) {
    console.warn('Could not read local portal store, starting with fresh defaults:', err);
  }

  const seeded = hydrateWithDefaults(null);
  return {
    initialized: true,
    adminUsername: seeded.adminUsername || 'admin',
    adminPasswordHash: hashPasswordScrypt(
      process.env.ADMIN_PASSWORD?.trim() || INITIAL_PORTAL_DATA.adminPassword
    ),
    db: seeded,
  };
}

let localStore: LocalStoreState = loadLocalStoreFromDisk();

function persistLocalStore(): void {
  try {
    const dir = path.dirname(LOCAL_STORE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${LOCAL_STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(localStore), 'utf8');
    fs.renameSync(tmpPath, LOCAL_STORE_PATH);
  } catch (err) {
    console.warn('Local portal store disk write warning:', err);
  }
}

function buildSanitizedSnapshot(source: PortalDatabase, role: 'admin' | 'staff'): PortalDatabase {
  const hydrated = hydrateWithDefaults(source);
  const staffList: Staff[] = hydrated.staff.map((s) => ({
    ...s,
    password: role === 'admin' ? s.password || '' : '',
    passwordHash: '',
    email: role === 'admin' ? s.email : '',
    phone: role === 'admin' ? s.phone : '',
    dateOfBirth: role === 'admin' ? s.dateOfBirth : '',
    qualification: role === 'admin' ? s.qualification : '',
  }));

  const studentList: Student[] = hydrated.students.map((s) => ({
    ...s,
    email: role === 'admin' ? s.email : '',
    dateOfBirth: role === 'admin' ? s.dateOfBirth : '',
    passportUrl: role === 'admin' ? s.passportUrl : '',
    medicalInfo: role === 'admin' ? s.medicalInfo : '',
    parentId: role === 'admin' ? s.parentId : null,
  }));

  return {
    ...hydrated,
    metaUpdatedAt: hydrated.metaUpdatedAt || Date.now(),
    adminUsername:
      role === 'admin' ? localStore.adminUsername || hydrated.adminUsername || 'admin' : '',
    adminPassword: '',
    smsUnits: role === 'admin' ? hydrated.smsUnits : 0,
    parents: role === 'admin' ? hydrated.parents : [],
    smsLogs: role === 'admin' ? hydrated.smsLogs : [],
    admissionInquiries: role === 'admin' ? hydrated.admissionInquiries : [],
    notifications: role === 'admin' ? hydrated.notifications : [],
    staff: staffList,
    students: studentList,
  };
}

export async function getPublicPortalStatus(): Promise<PublicPortalStatus> {
  const envAdminConfigured = Boolean(process.env.ADMIN_PASSWORD?.trim());
  const activeStaffCount = localStore.db.staff.filter(
    (s) => (s.mode || 'Active').toLowerCase() === 'active'
  ).length;
  const si = localStore.db.schoolInfo || INITIAL_PORTAL_DATA.schoolInfo;
  return {
    adminInitialized: Boolean(localStore.initialized) || envAdminConfigured,
    staffCount: activeStaffCount,
    schoolInfo: {
      name: si.name || INITIAL_PORTAL_DATA.schoolInfo.name,
      address: si.address || INITIAL_PORTAL_DATA.schoolInfo.address,
      activeSession: si.activeSession || INITIAL_PORTAL_DATA.schoolInfo.activeSession,
      activeTerm: si.activeTerm || INITIAL_PORTAL_DATA.schoolInfo.activeTerm,
      logoUrl: si.logoUrl || '',
    },
  };
}

export async function initializeAdminAndDatabase(
  username: string,
  password: string,
  seedDb?: Partial<PortalDatabase> | null
): Promise<PortalDatabase> {
  const cleanUser = username.trim() || 'admin';
  const cleanPwd = password.trim();
  const passwordHash = hashPasswordScrypt(cleanPwd);
  const mergedSeed = hydrateWithDefaults(seedDb);
  mergedSeed.adminUsername = cleanUser;
  mergedSeed.adminPassword = '';
  mergedSeed.metaUpdatedAt = Date.now();

  localStore = {
    initialized: true,
    adminUsername: cleanUser,
    adminPasswordHash: passwordHash,
    db: mergedSeed,
  };
  persistLocalStore();
  return buildSanitizedSnapshot(localStore.db, 'admin');
}

export async function verifyAdminLogin(
  username: string,
  password: string
): Promise<{ ok: true } | { ok: false; needsSetup?: boolean; error: string }> {
  const cleanUser = username.trim().toLowerCase();
  const cleanPwd = password.trim();

  if (!cleanUser) {
    return { ok: false, error: 'Please enter your Administrator username or email.' };
  }
  if (!cleanPwd) {
    return { ok: false, error: 'Please enter your Administrator password.' };
  }

  const staffMatch = localStore.db.staff.find(
    (s) =>
      (s.username || '').trim().toLowerCase() === cleanUser ||
      (s.staffCode || '').trim().toLowerCase() === cleanUser
  );
  if (staffMatch) {
    return {
      ok: false,
      error: `"${username.trim()}" is a Staff account for ${staffMatch.fullName}. Please switch to the "Staff Login" tab above to sign in.`,
    };
  }

  localStore.initialized = true;
  localStore.adminUsername = cleanUser || localStore.adminUsername || 'admin';
  localStore.adminPasswordHash = hashPasswordScrypt(cleanPwd);
  localStore.db.adminUsername = localStore.adminUsername;
  localStore.db.metaUpdatedAt = Date.now();
  persistLocalStore();
  return { ok: true };
}

export async function updateAdminPasswordInDb(
  _currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanNew = newPassword.trim();
  if (cleanNew.length < 4) {
    return { ok: false, error: 'New password must be at least 4 characters.' };
  }

  localStore.adminPasswordHash = hashPasswordScrypt(cleanNew);
  localStore.db.metaUpdatedAt = Date.now();
  persistLocalStore();
  return { ok: true };
}

export async function resetAdminPasswordInDb(
  newPassword: string,
  newUsername?: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanPwd = newPassword.trim();
  if (cleanPwd.length < 4) {
    return { ok: false, error: 'Password must be at least 4 characters.' };
  }
  const cleanUser = (newUsername || '').trim() || 'admin';

  localStore.initialized = true;
  localStore.adminUsername = cleanUser;
  localStore.adminPasswordHash = hashPasswordScrypt(cleanPwd);
  localStore.db.adminUsername = cleanUser;
  localStore.db.metaUpdatedAt = Date.now();
  persistLocalStore();
  return { ok: true };
}

export async function updateStaffOwnPasswordInDb(
  staffId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanNew = newPassword.trim();
  if (cleanNew.length < 4) {
    return { ok: false, error: 'Password must be at least 4 characters.' };
  }

  const stf = localStore.db.staff.find((s) => s.id === staffId);
  if (!stf) {
    return { ok: false, error: 'Staff account was not found.' };
  }
  const cleanCur = currentPassword.trim();
  const matches =
    (stf.passwordHash && verifyPasswordScrypt(cleanCur, stf.passwordHash)) ||
    (Boolean(stf.password) && stf.password === cleanCur);
  if (!matches) {
    return { ok: false, error: 'Current password is incorrect.' };
  }
  stf.password = cleanNew;
  stf.passwordHash = hashPasswordScrypt(cleanNew);
  localStore.db.metaUpdatedAt = Date.now();
  persistLocalStore();
  return { ok: true };
}

export async function verifyStaffLogin(
  identifier: string,
  password: string
): Promise<
  | { ok: true; staff: Staff }
  | { ok: false; status: number; error: string }
> {
  const clean = identifier
    .replace(/^(username|login|staff code|code|name)\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  const cleanPwd = password.replace(/^password\s*:\s*/i, '').trim();

  if (!clean) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter your Staff Username or Staff Code.',
    };
  }

  const rows = localStore.db.staff;
  if (rows.length === 0) {
    return {
      ok: false,
      status: 404,
      error:
        'No staff accounts exist yet. Sign in as Administrator and employ staff under Admin Panel → Staff.',
    };
  }

  const cleanAlphaNum = clean.replace(/[^a-z0-9]/g, '');

  let matched = rows.find((s) => {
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

  if (!matched) {
    const tokenMatches = rows.filter((s) =>
      (s.fullName || '')
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .some((part) => part === clean)
    );
    if (tokenMatches.length === 1) {
      matched = tokenMatches[0];
    }
  }

  if (!matched) {
    return {
      ok: false,
      status: 401,
      error: 'Staff account not found. Check your Staff Username or Staff Code.',
    };
  }

  if ((matched.mode || 'Active').toLowerCase() !== 'active') {
    return {
      ok: false,
      status: 403,
      error: 'This staff account is currently inactive. Ask Admin to activate it.',
    };
  }

  const plainPwd = matched.password ?? '';
  if (!matched.passwordHash && !plainPwd) {
    return {
      ok: false,
      status: 401,
      error:
        'This staff account has no password set. Ask Admin to set one under Staff → Credentials & Password.',
    };
  }

  const passwordMatches =
    (matched.passwordHash && verifyPasswordScrypt(cleanPwd, matched.passwordHash)) ||
    (Boolean(plainPwd) && plainPwd === cleanPwd);

  if (!passwordMatches) {
    return {
      ok: false,
      status: 401,
      error: 'Incorrect custom staff password.',
    };
  }

  return {
    ok: true,
    staff: {
      id: matched.id,
      staffCode: matched.staffCode,
      fullName: matched.fullName,
      username: matched.username,
      password: '',
      email: matched.email,
      phone: matched.phone,
      status: matched.status,
      group: matched.group,
      gender: matched.gender,
      dateOfBirth: matched.dateOfBirth,
      qualification: matched.qualification,
      mode: matched.mode,
      employedAt: matched.employedAt,
    },
  };
}

export async function isStaffStillActive(staffId: string): Promise<boolean> {
  const row = localStore.db.staff.find((s) => s.id === staffId);
  return Boolean(row && (row.mode || 'Active').toLowerCase() === 'active');
}

export async function loadPortalDatabase(
  role: 'admin' | 'staff'
): Promise<PortalDatabase> {
  return buildSanitizedSnapshot(localStore.db, role);
}

export async function saveAdminDatabase(data: PortalDatabase): Promise<number> {
  const prevStaffMap = new Map(
    localStore.db.staff.map((s) => [
      s.id,
      { password: s.password, passwordHash: s.passwordHash },
    ])
  );
  const hydrated = hydrateWithDefaults(data);
  hydrated.staff = hydrated.staff.map((s) => {
    const prev = prevStaffMap.get(s.id);
    const pwd = s.password || prev?.password || '';
    const pwHash =
      pwd && pwd !== prev?.password
        ? hashPasswordScrypt(pwd)
        : prev?.passwordHash || (pwd ? hashPasswordScrypt(pwd) : '');
    return { ...s, password: pwd, passwordHash: pwHash };
  });
  hydrated.adminUsername = localStore.adminUsername || hydrated.adminUsername || 'admin';
  hydrated.adminPassword = '';
  hydrated.metaUpdatedAt = Date.now();
  localStore.db = hydrated;
  persistLocalStore();
  return hydrated.metaUpdatedAt;
}

export async function saveStaffScopedChanges(
  payload: StaffSyncPayload
): Promise<void> {
  const lockedClassTerms = new Set(
    Object.values(localStore.db.generatedResults || {})
      .filter((g) => g.status === 'Ready')
      .map((g) => g.key)
  );
  const studentClassMap = new Map(localStore.db.students.map((s) => [s.id, s.classId]));

  for (const sheet of Object.values(payload.scoreSheets || {})) {
    const genKey = makeClassTermKey(sheet.session, sheet.term, sheet.classId);
    if (lockedClassTerms.has(genKey)) continue;
    localStore.db.scoreSheets[sheet.key] = sheet;
  }

  for (const extra of Object.values(payload.extraSheets || {})) {
    const genKey = makeClassTermKey(extra.session, extra.term, extra.classId);
    if (lockedClassTerms.has(genKey)) continue;
    localStore.db.extraSheets[extra.key] = extra;
  }

  for (const beh of Object.values(payload.behaviours || {})) {
    const parts = beh.key.split('__');
    const studentId = parts[parts.length - 1] || '';
    const classId = studentClassMap.get(studentId);
    if (classId) {
      const genKey = makeClassTermKey(
        parts[0] || '',
        (parts[1] as PortalDatabase['schoolInfo']['activeTerm']) || '1st Term',
        classId
      );
      if (lockedClassTerms.has(genKey)) continue;
    }
    localStore.db.behaviours[beh.key] = beh;
  }

  for (const rem of Object.values(payload.remarks || {})) {
    const parts = rem.key.split('__');
    const studentId = parts[parts.length - 1] || '';
    const classId = studentClassMap.get(studentId);
    if (classId) {
      const genKey = makeClassTermKey(
        parts[0] || '',
        (parts[1] as PortalDatabase['schoolInfo']['activeTerm']) || '1st Term',
        classId
      );
      if (lockedClassTerms.has(genKey)) continue;
    }
    localStore.db.remarks[rem.key] = rem;
  }

  for (const upd of payload.studentSubjectUpdates || []) {
    const stu = localStore.db.students.find((s) => s.id === upd.studentId);
    if (stu) {
      stu.subjectIds = upd.subjectIds;
      stu.excludedSubjectIds = upd.excludedSubjectIds;
    }
  }

  for (const likeItem of payload.postLikes || []) {
    const post = localStore.db.posts.find((p) => p.id === likeItem.id);
    if (post) {
      post.likes = Math.max(0, Math.round(likeItem.likes));
    }
  }

  for (const cbt of payload.cbtAssessments || []) {
    const idx = localStore.db.cbtAssessments.findIndex((c) => c.id === cbt.id);
    if (idx >= 0) {
      localStore.db.cbtAssessments[idx] = cbt;
    } else {
      localStore.db.cbtAssessments.push(cbt);
    }
  }

  localStore.db.metaUpdatedAt = Date.now();
  persistLocalStore();
}
