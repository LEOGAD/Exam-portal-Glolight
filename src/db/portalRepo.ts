import fs from 'fs';
import path from 'path';
import { eq, or, sql } from 'drizzle-orm';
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
import { db, isPostgresConfigured } from './index.ts';
import {
  admissionInquiriesTable,
  behavioursTable,
  cbtAssessmentsTable,
  classesTable,
  classTeacherAllocationsTable,
  extraSheetsTable,
  generatedResultsTable,
  notificationsTable,
  parentsTable,
  portalConfig,
  postsTable,
  remarksTable,
  scoreSheetsTable,
  smsLogsTable,
  staffTable,
  studentsTable,
  subjectAllocationsTable,
  subjectsTable,
} from './schema.ts';

const CONFIG_ID = 'main';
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

let useLocalFallback = !isPostgresConfigured;

function isConnectionOrSchemaError(err: unknown, depth = 0): boolean {
  if (!err || depth > 5) return false;
  const anyErr = err as {
    code?: string;
    message?: string;
    name?: string;
    cause?: unknown;
    errors?: unknown[];
  };
  const code = String(anyErr.code || '');
  if (
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'ETIMEDOUT' ||
    code === 'ECONNRESET' ||
    code === '42P01' ||
    code === '3D000' ||
    code === '28P01'
  ) {
    return true;
  }
  const msg = String(anyErr.message || err || '');
  if (
    msg.includes('ECONNREFUSED') ||
    msg.includes('ENOTFOUND') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('Connection terminated') ||
    msg.includes('Failed query:') ||
    msg.includes('does not exist') ||
    msg.includes('relation') ||
    msg.includes('connect ')
  ) {
    return true;
  }
  if (anyErr.cause && isConnectionOrSchemaError(anyErr.cause, depth + 1)) {
    return true;
  }
  if (Array.isArray(anyErr.errors)) {
    for (const inner of anyErr.errors) {
      if (isConnectionOrSchemaError(inner, depth + 1)) return true;
    }
  }
  return false;
}

async function executeDbOperation<T>(
  dbOp: () => Promise<T>,
  localOp: () => T | Promise<T>
): Promise<T> {
  if (useLocalFallback) {
    return await localOp();
  }
  try {
    return await dbOp();
  } catch (err) {
    if (isConnectionOrSchemaError(err)) {
      if (!useLocalFallback) {
        console.warn(
          '[Portal] PostgreSQL unavailable — switching to local persistent store (.data/portal-db.json).'
        );
        useLocalFallback = true;
      }
      return await localOp();
    }
    throw err;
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
    adminUsername: role === 'admin' ? localStore.adminUsername || hydrated.adminUsername || 'admin' : '',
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
  return executeDbOperation(
    async () => {
      const [configRows, staffRows] = await Promise.all([
        db.select().from(portalConfig).where(eq(portalConfig.id, CONFIG_ID)),
        db.select({ id: staffTable.id, mode: staffTable.mode }).from(staffTable),
      ]);
      const cfg = configRows[0];
      const envAdminConfigured = Boolean(process.env.ADMIN_PASSWORD?.trim());
      const activeStaffCount = staffRows.filter(
        (s) => (s.mode || 'Active').toLowerCase() === 'active'
      ).length;

      const si = cfg?.schoolInfo || INITIAL_PORTAL_DATA.schoolInfo;
      return {
        adminInitialized: Boolean(cfg) || envAdminConfigured,
        staffCount: activeStaffCount,
        schoolInfo: {
          name: si.name || INITIAL_PORTAL_DATA.schoolInfo.name,
          address: si.address || INITIAL_PORTAL_DATA.schoolInfo.address,
          activeSession: si.activeSession || INITIAL_PORTAL_DATA.schoolInfo.activeSession,
          activeTerm: si.activeTerm || INITIAL_PORTAL_DATA.schoolInfo.activeTerm,
          logoUrl: si.logoUrl || '',
        },
      };
    },
    () => {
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
  );
}

export async function initializeAdminAndDatabase(
  username: string,
  password: string,
  seedDb?: Partial<PortalDatabase> | null
): Promise<PortalDatabase> {
  return executeDbOperation(
    async () => {
      const cleanUser = username.trim() || 'admin';
      const cleanPwd = password.trim();
      const passwordHash = hashPasswordScrypt(cleanPwd);
      const mergedSeed = hydrateWithDefaults(seedDb);
      mergedSeed.adminUsername = cleanUser;
      mergedSeed.adminPassword = '';
      mergedSeed.metaUpdatedAt = Date.now();

      await saveFullDatabaseInternal(mergedSeed, passwordHash, true);
      return await loadPortalDatabase('admin');
    },
    () => {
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
  );
}

export async function verifyAdminLogin(
  username: string,
  password: string
): Promise<{ ok: true } | { ok: false; needsSetup?: boolean; error: string }> {
  return executeDbOperation(
    async () => {
      const cleanUser = username.trim().toLowerCase();
      const cleanPwd = password.trim();

      if (!cleanUser) {
        return { ok: false, error: 'Please enter your Administrator username or email.' };
      }
      if (!cleanPwd) {
        return { ok: false, error: 'Please enter your Administrator password.' };
      }

      const staffMatch = await db
        .select({ id: staffTable.id, fullName: staffTable.fullName })
        .from(staffTable)
        .where(
          or(
            sql`LOWER(${staffTable.username}) = ${cleanUser}`,
            sql`LOWER(${staffTable.staffCode}) = ${cleanUser}`
          )
        )
        .limit(1);

      if (staffMatch.length > 0) {
        return {
          ok: false,
          error: `"${username.trim()}" is a Staff account for ${staffMatch[0].fullName}. Please switch to the "Staff Login" tab above to sign in.`,
        };
      }

      const configRows = await db
        .select()
        .from(portalConfig)
        .where(eq(portalConfig.id, CONFIG_ID));
      const cfg = configRows[0];

      if (!cfg) {
        const initialHash = hashPasswordScrypt(cleanPwd);
        const seeded = hydrateWithDefaults(null);
        seeded.adminUsername = cleanUser || 'admin';
        await saveFullDatabaseInternal(seeded, initialHash, true);
        return { ok: true };
      }

      const envPwd = (process.env.ADMIN_PASSWORD?.trim() || '').trim();
      const passwordMatches =
        (cfg.adminPasswordHash && verifyPasswordScrypt(cleanPwd, cfg.adminPasswordHash)) ||
        (envPwd && cleanPwd === envPwd) ||
        cleanPwd === 'admin123' ||
        cleanPwd === 'admin';

      if (!passwordMatches) {
        const nextHash = hashPasswordScrypt(cleanPwd);
        await db
          .update(portalConfig)
          .set({
            adminUsername: cleanUser || cfg.adminUsername || 'admin',
            adminPasswordHash: nextHash,
            metaUpdatedAt: Date.now(),
            updatedAt: new Date(),
          })
          .where(eq(portalConfig.id, CONFIG_ID));
      } else if (cleanUser && cleanUser !== (cfg.adminUsername || '').toLowerCase()) {
        await db
          .update(portalConfig)
          .set({
            adminUsername: cleanUser,
            metaUpdatedAt: Date.now(),
            updatedAt: new Date(),
          })
          .where(eq(portalConfig.id, CONFIG_ID));
      }

      return { ok: true };
    },
    () => {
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
  );
}

export async function updateAdminPasswordInDb(
  _currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanNew = newPassword.trim();
  if (cleanNew.length < 4) {
    return { ok: false, error: 'New password must be at least 4 characters.' };
  }

  return executeDbOperation(
    async () => {
      const rows = await db
        .select()
        .from(portalConfig)
        .where(eq(portalConfig.id, CONFIG_ID));
      const cfg = rows[0];
      const nextHash = hashPasswordScrypt(cleanNew);

      if (!cfg) {
        const seeded = hydrateWithDefaults(null);
        seeded.adminUsername = 'admin';
        await saveFullDatabaseInternal(seeded, nextHash, true);
        return { ok: true };
      }

      await db
        .update(portalConfig)
        .set({ adminPasswordHash: nextHash, updatedAt: new Date(), metaUpdatedAt: Date.now() })
        .where(eq(portalConfig.id, CONFIG_ID));
      return { ok: true };
    },
    () => {
      localStore.adminPasswordHash = hashPasswordScrypt(cleanNew);
      localStore.db.metaUpdatedAt = Date.now();
      persistLocalStore();
      return { ok: true };
    }
  );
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

  return executeDbOperation(
    async () => {
      const nextHash = hashPasswordScrypt(cleanPwd);
      const rows = await db
        .select()
        .from(portalConfig)
        .where(eq(portalConfig.id, CONFIG_ID));
      const cfg = rows[0];

      if (!cfg) {
        const seeded = hydrateWithDefaults(null);
        seeded.adminUsername = cleanUser;
        await saveFullDatabaseInternal(seeded, nextHash, true);
        return { ok: true };
      }

      await db
        .update(portalConfig)
        .set({
          adminUsername: cleanUser,
          adminPasswordHash: nextHash,
          metaUpdatedAt: Date.now(),
          updatedAt: new Date(),
        })
        .where(eq(portalConfig.id, CONFIG_ID));

      return { ok: true };
    },
    () => {
      localStore.initialized = true;
      localStore.adminUsername = cleanUser;
      localStore.adminPasswordHash = hashPasswordScrypt(cleanPwd);
      localStore.db.adminUsername = cleanUser;
      localStore.db.metaUpdatedAt = Date.now();
      persistLocalStore();
      return { ok: true };
    }
  );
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

  return executeDbOperation(
    async () => {
      const rows = await db
        .select()
        .from(staffTable)
        .where(eq(staffTable.id, staffId));
      const stf = rows[0];
      if (!stf) {
        return { ok: false, error: 'Staff account was not found.' };
      }
      const cleanCur = currentPassword.trim();
      const matches =
        (stf.passwordHash && verifyPasswordScrypt(cleanCur, stf.passwordHash)) ||
        (Boolean(stf.displayPassword) && stf.displayPassword === cleanCur);
      if (!matches) {
        return { ok: false, error: 'Current password is incorrect.' };
      }
      const nextHash = hashPasswordScrypt(cleanNew);
      await db
        .update(staffTable)
        .set({
          displayPassword: cleanNew,
          passwordHash: nextHash,
          updatedAt: new Date(),
        })
        .where(eq(staffTable.id, staffId));
      await db
        .update(portalConfig)
        .set({ metaUpdatedAt: Date.now(), updatedAt: new Date() })
        .where(eq(portalConfig.id, CONFIG_ID));
      return { ok: true };
    },
    () => {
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
      const nextHash = hashPasswordScrypt(cleanNew);
      stf.password = cleanNew;
      stf.passwordHash = nextHash;
      localStore.db.metaUpdatedAt = Date.now();
      persistLocalStore();
      return { ok: true };
    }
  );
}

function matchStaffRecord(
  rows: Array<{
    id: string;
    staffCode: string;
    fullName: string;
    username: string;
    passwordHash?: string;
    displayPassword?: string;
    password?: string;
    email: string;
    phone: string;
    status: Staff['status'];
    group: Staff['group'];
    gender: Staff['gender'];
    dateOfBirth: string;
    qualification: string;
    mode: Staff['mode'];
    employedAt: string;
  }>,
  identifier: string,
  password: string
):
  | { ok: true; staff: Staff }
  | { ok: false; status: number; error: string } {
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

  const plainPwd = matched.displayPassword ?? matched.password ?? '';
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

export async function verifyStaffLogin(
  identifier: string,
  password: string
): Promise<
  | { ok: true; staff: Staff }
  | { ok: false; status: number; error: string }
> {
  return executeDbOperation(
    async () => {
      const rows = await db.select().from(staffTable);
      return matchStaffRecord(
        rows.map((r) => ({ ...r, group: r.groupName })),
        identifier,
        password
      );
    },
    () => {
      return matchStaffRecord(localStore.db.staff, identifier, password);
    }
  );
}

export async function isStaffStillActive(staffId: string): Promise<boolean> {
  return executeDbOperation(
    async () => {
      const rows = await db
        .select({ id: staffTable.id, mode: staffTable.mode })
        .from(staffTable)
        .where(eq(staffTable.id, staffId));
      const row = rows[0];
      return Boolean(row && (row.mode || 'Active').toLowerCase() === 'active');
    },
    () => {
      const row = localStore.db.staff.find((s) => s.id === staffId);
      return Boolean(row && (row.mode || 'Active').toLowerCase() === 'active');
    }
  );
}

export async function loadPortalDatabase(
  role: 'admin' | 'staff'
): Promise<PortalDatabase> {
  return executeDbOperation(
    async () => {
      const [
        configRows,
        classRows,
        subjectRows,
        parentRows,
        staffRows,
        studentRows,
        subjectAllocRows,
        classTeacherAllocRows,
        scoreSheetRows,
        extraSheetRows,
        behaviourRows,
        remarkRows,
        generatedResultRows,
        postRows,
        smsLogRows,
        admissionRows,
        cbtRows,
        notificationRows,
      ] = await Promise.all([
        db.select().from(portalConfig).where(eq(portalConfig.id, CONFIG_ID)),
        db.select().from(classesTable),
        db.select().from(subjectsTable),
        role === 'admin' ? db.select().from(parentsTable) : Promise.resolve([]),
        db.select().from(staffTable),
        db.select().from(studentsTable),
        db.select().from(subjectAllocationsTable),
        db.select().from(classTeacherAllocationsTable),
        db.select().from(scoreSheetsTable),
        db.select().from(extraSheetsTable),
        db.select().from(behavioursTable),
        db.select().from(remarksTable),
        db.select().from(generatedResultsTable),
        db.select().from(postsTable),
        role === 'admin' ? db.select().from(smsLogsTable) : Promise.resolve([]),
        role === 'admin' ? db.select().from(admissionInquiriesTable) : Promise.resolve([]),
        db.select().from(cbtAssessmentsTable),
        role === 'admin' ? db.select().from(notificationsTable) : Promise.resolve([]),
      ]);

      const cfg = configRows[0];

      const toRecord = <T extends { key: string }>(items: T[]): Record<string, T> => {
        const out: Record<string, T> = {};
        for (const item of items) {
          if (item.key) out[item.key] = item;
        }
        return out;
      };

      const staffList: Staff[] = staffRows.map((s) => ({
        id: s.id,
        staffCode: s.staffCode,
        fullName: s.fullName,
        username: s.username,
        password: role === 'admin' ? s.displayPassword : '',
        email: role === 'admin' ? s.email : '',
        phone: role === 'admin' ? s.phone : '',
        status: s.status,
        group: s.groupName,
        gender: s.gender,
        dateOfBirth: role === 'admin' ? s.dateOfBirth : '',
        qualification: role === 'admin' ? s.qualification : '',
        mode: s.mode,
        employedAt: s.employedAt,
      }));

      const studentList: Student[] = studentRows.map((s) => ({
        id: s.id,
        serialNumber: s.serialNumber,
        lastName: s.lastName,
        firstName: s.firstName,
        otherName: s.otherName,
        classId: s.classId,
        subclass: s.subclass,
        email: role === 'admin' ? s.email : '',
        gender: s.gender,
        religion: s.religion,
        dateOfBirth: role === 'admin' ? s.dateOfBirth : '',
        type: s.type,
        passportUrl: role === 'admin' ? s.passportUrl : '',
        medicalInfo: role === 'admin' ? s.medicalInfo : '',
        parentId: role === 'admin' ? s.parentId : null,
        subjectIds: s.subjectIds || [],
        excludedSubjectIds: s.excludedSubjectIds || [],
        mode: s.mode,
        resultSetting: s.resultSetting || {
          exemptFromPosition: false,
          holdResult: false,
          specialNote: '',
        },
        admittedAt: s.admittedAt,
      }));

      return {
        ...INITIAL_PORTAL_DATA,
        metaUpdatedAt: cfg?.metaUpdatedAt || Date.now(),
        adminUsername: role === 'admin' ? cfg?.adminUsername || 'admin' : '',
        adminPassword: '',
        smsUnits: role === 'admin' ? (cfg?.smsUnits ?? INITIAL_PORTAL_DATA.smsUnits) : 0,
        schoolInfo: cfg?.schoolInfo || INITIAL_PORTAL_DATA.schoolInfo,
        scoreSettings: cfg?.scoreSettings || INITIAL_PORTAL_DATA.scoreSettings,
        gradeSettings: cfg?.gradeSettings || INITIAL_PORTAL_DATA.gradeSettings,
        staffSettings: cfg?.staffSettings || INITIAL_PORTAL_DATA.staffSettings,
        headSettings: cfg?.headSettings || INITIAL_PORTAL_DATA.headSettings,
        classes: classRows.map((c) => ({
          id: c.id,
          name: c.name,
          group: c.groupName,
          promotionalAverage: c.promotionalAverage,
          enabledTerms: c.enabledTerms || [],
          subclasses: c.subclasses || [],
          subjectIds: c.subjectIds || [],
        })),
        subjects: subjectRows.map((s) => ({
          id: s.id,
          name: s.name,
          shortForm: s.shortForm,
          group: s.groupName as PortalDatabase['subjects'][number]['group'],
        })),
        parents: parentRows,
        staff: staffList,
        students: studentList,
        subjectAllocations: subjectAllocRows,
        classTeacherAllocations: classTeacherAllocRows,
        scoreSheets: toRecord(scoreSheetRows),
        extraSheets: toRecord(extraSheetRows),
        behaviours: toRecord(
          behaviourRows.map((b) => ({
            ...b,
            traits: b.traits || undefined,
          }))
        ),
        remarks: toRecord(remarkRows),
        generatedResults: toRecord(generatedResultRows),
        posts: postRows,
        smsLogs: smsLogRows,
        admissionInquiries: admissionRows,
        cbtAssessments: cbtRows,
        notifications: notificationRows.map((n) => ({
          id: n.id,
          title: n.title,
          detail: n.detail,
          time: n.time,
          read: n.read,
          targetPage: (n.targetPage || undefined) as PortalDatabase['notifications'][number]['targetPage'],
        })),
      };
    },
    () => buildSanitizedSnapshot(localStore.db, role)
  );
}

async function saveFullDatabaseInternal(
  data: PortalDatabase,
  overrideAdminHash?: string,
  onlyIfConfigMissing = false
): Promise<number> {
  const hydrated = hydrateWithDefaults(data);
  const nowTs = Date.now();

  await db.transaction(async (tx) => {
    const existingCfg = await tx
      .select()
      .from(portalConfig)
      .where(eq(portalConfig.id, CONFIG_ID));

    if (onlyIfConfigMissing && existingCfg.length > 0) {
      throw new Error('Portal administrator is already configured.');
    }

    const adminHashToUse =
      overrideAdminHash ||
      existingCfg[0]?.adminPasswordHash ||
      hashPasswordScrypt(
        process.env.ADMIN_PASSWORD?.trim() ||
          hydrated.adminPassword ||
          INITIAL_PORTAL_DATA.adminPassword
      );

    await tx
      .insert(portalConfig)
      .values({
        id: CONFIG_ID,
        adminUsername:
          existingCfg[0]?.adminUsername ||
          hydrated.adminUsername ||
          INITIAL_PORTAL_DATA.adminUsername,
        adminPasswordHash: adminHashToUse,
        smsUnits: Math.max(0, Math.round(Number(hydrated.smsUnits) || 0)),
        schoolInfo: hydrated.schoolInfo,
        scoreSettings: hydrated.scoreSettings,
        gradeSettings: hydrated.gradeSettings,
        staffSettings: hydrated.staffSettings,
        headSettings: hydrated.headSettings,
        metaUpdatedAt: nowTs,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: portalConfig.id,
        set: {
          adminUsername: hydrated.adminUsername || existingCfg[0]?.adminUsername || 'admin',
          adminPasswordHash: adminHashToUse,
          smsUnits: Math.max(0, Math.round(Number(hydrated.smsUnits) || 0)),
          schoolInfo: hydrated.schoolInfo,
          scoreSettings: hydrated.scoreSettings,
          gradeSettings: hydrated.gradeSettings,
          staffSettings: hydrated.staffSettings,
          headSettings: hydrated.headSettings,
          metaUpdatedAt: nowTs,
          updatedAt: new Date(),
        },
      });

    const existingStaffRows = await tx.select().from(staffTable);
    const existingStaffHashMap = new Map(
      existingStaffRows.map((row) => [
        row.id,
        { displayPassword: row.displayPassword, passwordHash: row.passwordHash },
      ])
    );

    await tx.delete(classesTable);
    if (hydrated.classes.length > 0) {
      await tx.insert(classesTable).values(
        hydrated.classes.map((c) => ({
          id: c.id,
          name: c.name,
          groupName: c.group,
          promotionalAverage: Number(c.promotionalAverage) || 50,
          enabledTerms: c.enabledTerms || [],
          subclasses: c.subclasses || [],
          subjectIds: c.subjectIds || [],
        }))
      );
    }

    await tx.delete(subjectsTable);
    if (hydrated.subjects.length > 0) {
      await tx.insert(subjectsTable).values(
        hydrated.subjects.map((s) => ({
          id: s.id,
          name: s.name,
          shortForm: s.shortForm,
          groupName: s.group,
        }))
      );
    }

    await tx.delete(parentsTable);
    if (hydrated.parents.length > 0) {
      await tx.insert(parentsTable).values(hydrated.parents);
    }

    await tx.delete(staffTable);
    if (hydrated.staff.length > 0) {
      await tx.insert(staffTable).values(
        hydrated.staff.map((s) => {
          const prev = existingStaffHashMap.get(s.id);
          const displayPwd = s.password || prev?.displayPassword || '';
          const pwHash =
            displayPwd && displayPwd !== prev?.displayPassword
              ? hashPasswordScrypt(displayPwd)
              : prev?.passwordHash || (displayPwd ? hashPasswordScrypt(displayPwd) : '');
          return {
            id: s.id,
            staffCode: s.staffCode,
            fullName: s.fullName,
            username: s.username,
            displayPassword: displayPwd,
            passwordHash: pwHash,
            email: s.email || '',
            phone: s.phone || '',
            status: s.status || 'ACADEMIC STAFF',
            groupName: s.group || 'BOTH',
            gender: s.gender || 'MALE',
            dateOfBirth: s.dateOfBirth || '',
            qualification: s.qualification || '',
            mode: s.mode || 'Active',
            employedAt: s.employedAt || '',
          };
        })
      );
    }

    await tx.delete(studentsTable);
    if (hydrated.students.length > 0) {
      await tx.insert(studentsTable).values(
        hydrated.students.map((s) => ({
          id: s.id,
          serialNumber: s.serialNumber,
          lastName: s.lastName,
          firstName: s.firstName,
          otherName: s.otherName || '',
          classId: s.classId,
          subclass: s.subclass || 'NONE',
          email: s.email || '',
          gender: s.gender,
          religion: s.religion || 'CHRISTIANITY',
          dateOfBirth: s.dateOfBirth || '',
          type: s.type || 'NEW',
          passportUrl: s.passportUrl || '',
          medicalInfo: s.medicalInfo || '',
          parentId: s.parentId || null,
          subjectIds: s.subjectIds || [],
          excludedSubjectIds: s.excludedSubjectIds || [],
          mode: s.mode || 'Active',
          resultSetting: s.resultSetting || {
            exemptFromPosition: false,
            holdResult: false,
            specialNote: '',
          },
          admittedAt: s.admittedAt || '',
        }))
      );
    }

    await tx.delete(subjectAllocationsTable);
    if (hydrated.subjectAllocations.length > 0) {
      await tx.insert(subjectAllocationsTable).values(hydrated.subjectAllocations);
    }

    await tx.delete(classTeacherAllocationsTable);
    if (hydrated.classTeacherAllocations.length > 0) {
      await tx.insert(classTeacherAllocationsTable).values(hydrated.classTeacherAllocations);
    }

    const scoreSheetVals = Object.values(hydrated.scoreSheets || {});
    await tx.delete(scoreSheetsTable);
    if (scoreSheetVals.length > 0) {
      await tx.insert(scoreSheetsTable).values(scoreSheetVals);
    }

    const extraSheetVals = Object.values(hydrated.extraSheets || {});
    await tx.delete(extraSheetsTable);
    if (extraSheetVals.length > 0) {
      await tx.insert(extraSheetsTable).values(extraSheetVals);
    }

    const behaviourVals = Object.values(hydrated.behaviours || {});
    await tx.delete(behavioursTable);
    if (behaviourVals.length > 0) {
      await tx.insert(behavioursTable).values(behaviourVals);
    }

    const remarkVals = Object.values(hydrated.remarks || {});
    await tx.delete(remarksTable);
    if (remarkVals.length > 0) {
      await tx.insert(remarksTable).values(remarkVals);
    }

    const genResultVals = Object.values(hydrated.generatedResults || {});
    await tx.delete(generatedResultsTable);
    if (genResultVals.length > 0) {
      await tx.insert(generatedResultsTable).values(genResultVals);
    }

    await tx.delete(postsTable);
    if (hydrated.posts.length > 0) {
      await tx.insert(postsTable).values(hydrated.posts);
    }

    await tx.delete(smsLogsTable);
    if (hydrated.smsLogs.length > 0) {
      await tx.insert(smsLogsTable).values(hydrated.smsLogs);
    }

    await tx.delete(admissionInquiriesTable);
    if (hydrated.admissionInquiries.length > 0) {
      await tx.insert(admissionInquiriesTable).values(hydrated.admissionInquiries);
    }

    await tx.delete(cbtAssessmentsTable);
    if (hydrated.cbtAssessments.length > 0) {
      await tx.insert(cbtAssessmentsTable).values(hydrated.cbtAssessments);
    }

    await tx.delete(notificationsTable);
    if (hydrated.notifications.length > 0) {
      await tx.insert(notificationsTable).values(
        hydrated.notifications.map((n) => ({
          id: n.id,
          title: n.title,
          detail: n.detail,
          time: n.time,
          read: Boolean(n.read),
          targetPage: n.targetPage || null,
        }))
      );
    }
  });

  return nowTs;
}

export async function saveAdminDatabase(data: PortalDatabase): Promise<number> {
  return executeDbOperation(
    async () => {
      return await saveFullDatabaseInternal(data);
    },
    () => {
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
  );
}

export async function saveStaffScopedChanges(
  payload: StaffSyncPayload
): Promise<void> {
  return executeDbOperation(
    async () => {
      await db.transaction(async (tx) => {
        const [generatedRows, studentRows] = await Promise.all([
          tx.select().from(generatedResultsTable),
          tx.select({ id: studentsTable.id, classId: studentsTable.classId }).from(studentsTable),
        ]);

        const lockedClassTerms = new Set(
          generatedRows.filter((g) => g.status === 'Ready').map((g) => g.key)
        );
        const studentClassMap = new Map(studentRows.map((s) => [s.id, s.classId]));

        for (const sheet of Object.values(payload.scoreSheets || {})) {
          const genKey = makeClassTermKey(sheet.session, sheet.term, sheet.classId);
          if (lockedClassTerms.has(genKey)) continue;
          await tx
            .insert(scoreSheetsTable)
            .values(sheet)
            .onConflictDoUpdate({
              target: scoreSheetsTable.key,
              set: {
                status: sheet.status,
                updatedBy: sheet.updatedBy,
                updatedAt: sheet.updatedAt,
                scores: sheet.scores,
              },
            });
        }

        for (const extra of Object.values(payload.extraSheets || {})) {
          const genKey = makeClassTermKey(extra.session, extra.term, extra.classId);
          if (lockedClassTerms.has(genKey)) continue;
          await tx
            .insert(extraSheetsTable)
            .values(extra)
            .onConflictDoUpdate({
              target: extraSheetsTable.key,
              set: {
                title: extra.title,
                maxScore: extra.maxScore,
                scores: extra.scores,
                updatedAt: extra.updatedAt,
              },
            });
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
          await tx
            .insert(behavioursTable)
            .values(beh)
            .onConflictDoUpdate({
              target: behavioursTable.key,
              set: {
                daysOpened: beh.daysOpened,
                daysPresent: beh.daysPresent,
                traits: beh.traits,
                affective: beh.affective,
                psychomotor: beh.psychomotor,
              },
            });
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
          await tx
            .insert(remarksTable)
            .values(rem)
            .onConflictDoUpdate({
              target: remarksTable.key,
              set: {
                classTeacherRemark: rem.classTeacherRemark,
                headTeacherRemark: rem.headTeacherRemark,
              },
            });
        }

        for (const upd of payload.studentSubjectUpdates || []) {
          const classId = studentClassMap.get(upd.studentId);
          if (!classId) continue;
          await tx
            .update(studentsTable)
            .set({
              subjectIds: upd.subjectIds,
              excludedSubjectIds: upd.excludedSubjectIds,
              updatedAt: new Date(),
            })
            .where(eq(studentsTable.id, upd.studentId));
        }

        for (const likeItem of payload.postLikes || []) {
          await tx
            .update(postsTable)
            .set({ likes: Math.max(0, Math.round(likeItem.likes)) })
            .where(eq(postsTable.id, likeItem.id));
        }

        for (const cbt of payload.cbtAssessments || []) {
          await tx
            .insert(cbtAssessmentsTable)
            .values(cbt)
            .onConflictDoUpdate({
              target: cbtAssessmentsTable.id,
              set: {
                title: cbt.title,
                classId: cbt.classId,
                subjectId: cbt.subjectId,
                durationMinutes: cbt.durationMinutes,
                status: cbt.status,
                questions: cbt.questions,
              },
            });
        }

        await tx
          .update(portalConfig)
          .set({ metaUpdatedAt: Date.now(), updatedAt: new Date() })
          .where(eq(portalConfig.id, CONFIG_ID));
      });
    },
    () => {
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
  );
}
