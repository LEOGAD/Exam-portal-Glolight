import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { GoogleGenAI, Type } from '@google/genai';

const gzipAsync = promisify(zlib.gzip);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, '.data');
const DB_FILE = path.join(DATA_DIR, 'portal-db.json');

function normalizeSupabaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const dashMatch = parsed.pathname.match(/\/dashboard\/project\/([a-z0-9]+)/i);
    if (parsed.hostname.endsWith('supabase.com') && dashMatch?.[1]) {
      return `https://${dashMatch[1]}.supabase.co`;
    }
    return parsed.origin;
  } catch {
    return trimmed;
  }
}

const DEFAULT_SUPABASE_URL = 'https://tvrpmdncrjelvopybqgh.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_2o4EVJU4tY1SQL-i6atAiw_YxvY3jVv';

const SUPABASE_URL = normalizeSupabaseUrl(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL
);
const SUPABASE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SERVICE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.SUPABASE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  DEFAULT_SUPABASE_KEY
).trim();
const PORTAL_TABLE = 'portal_state';
const PORTAL_ROW_ID = 'main';

const supabaseServer: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      })
    : null;

let supabaseBackoffUntil = 0;
let lastSupabaseFallbackMsg = '';
const SUPA_VERSION_TIMEOUT_MS = 4_500;
const SUPA_READ_TIMEOUT_MS = 10_000;
const SUPA_WRITE_TIMEOUT_MS = 12_000;

async function withSupaTimeout<T>(promise: PromiseLike<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function recordSupabaseFallback(message: string, code?: string | null) {
  const isSetupOrPerm =
    code === '42501' ||
    code === '42P01' ||
    code === 'PGRST205' ||
    /permission denied|does not exist|schema cache/i.test(message);
  const isTimeoutOrUpstream = /timed out|timeout|upstream|fetch failed|econn/i.test(message);
  supabaseBackoffUntil = Date.now() + (isSetupOrPerm ? 25_000 : isTimeoutOrUpstream ? 6_000 : 5_000);
  if (lastSupabaseFallbackMsg !== message) {
    lastSupabaseFallbackMsg = message;
    console.info(`[server] Using local storage fallback until Supabase ${PORTAL_TABLE} is accessible (${message}).`);
  }
}

function clearSupabaseFallback() {
  supabaseBackoffUntil = 0;
  lastSupabaseFallbackMsg = '';
}

interface StoredPayload {
  updatedAt: string;
  updatedAtNum?: number;
  db: Record<string, unknown>;
}

function getNumericVersion(payload: StoredPayload): number {
  if (typeof payload.updatedAtNum === 'number' && Number.isFinite(payload.updatedAtNum)) {
    return payload.updatedAtNum;
  }
  const meta = payload.db?.metaUpdatedAt;
  if (typeof meta === 'number' && Number.isFinite(meta)) {
    return meta;
  }
  const parsed = Date.parse(payload.updatedAt || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

function readStoredDb(): StoredPayload | null {
  try {
    const filePath = fs.existsSync(DB_FILE)
      ? DB_FILE
      : fs.existsSync(`${DB_FILE}.backup.json`)
        ? `${DB_FILE}.backup.json`
        : fs.existsSync(path.resolve(__dirname, 'src/data/bundledPortalDb.json'))
          ? path.resolve(__dirname, 'src/data/bundledPortalDb.json')
          : null;
    if (!filePath) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const dbObj = parsed.db && typeof parsed.db === 'object' ? parsed.db : parsed;
      return {
        updatedAt: parsed.updatedAt || new Date().toISOString(),
        updatedAtNum: parsed.updatedAtNum || getNumericVersion({ updatedAt: '', db: dbObj }),
        db: dbObj,
      };
    }
  } catch {
    // Ignore corrupted read and treat as uninitialized
  }
  return null;
}

function writeStoredDb(db: Record<string, unknown>): StoredPayload {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const updatedAtNum =
    typeof db.metaUpdatedAt === 'number' && Number.isFinite(db.metaUpdatedAt)
      ? db.metaUpdatedAt
      : Date.now();
  const payload: StoredPayload = {
    updatedAt: new Date().toISOString(),
    updatedAtNum,
    db,
  };
  const tmpFile = `${DB_FILE}.${Date.now()}-${Math.random().toString(36).slice(2)}.tmp`;
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(payload), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
    try {
      fs.copyFileSync(DB_FILE, `${DB_FILE}.backup.json`);
    } catch {
      // ignore backup copy failure
    }
  } catch (err) {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore cleanup failure
    }
    throw err;
  }
  return payload;
}

async function readSupabaseDb(): Promise<StoredPayload | null> {
  if (!supabaseServer || Date.now() < supabaseBackoffUntil) return readStoredDb();
  try {
    const { data, error } = await withSupaTimeout(
      supabaseServer
        .from(PORTAL_TABLE)
        .select('data, updated_at, updated_at_iso')
        .eq('id', PORTAL_ROW_ID)
        .maybeSingle(),
      SUPA_READ_TIMEOUT_MS,
      'Supabase read'
    );
    if (error) {
      recordSupabaseFallback(error.message, error.code);
      return readStoredDb();
    }
    clearSupabaseFallback();
    if (!data || !data.data || typeof data.data !== 'object') {
      return readStoredDb();
    }
    const dbObj = data.data as Record<string, unknown>;
    const updatedAtNum =
      typeof data.updated_at === 'number'
        ? data.updated_at
        : typeof data.updated_at === 'string'
          ? Number(data.updated_at) || 0
          : typeof dbObj.metaUpdatedAt === 'number'
            ? dbObj.metaUpdatedAt
            : 0;
    return {
      db: dbObj,
      updatedAt: (data.updated_at_iso as string) || new Date().toISOString(),
      updatedAtNum,
    };
  } catch (err) {
    recordSupabaseFallback(err instanceof Error ? err.message : String(err));
    return readStoredDb();
  }
}

async function readSupabaseVersion(): Promise<{ exists: boolean; updatedAtNum: number } | null> {
  if (!supabaseServer || Date.now() < supabaseBackoffUntil) {
    const stored = readStoredDb();
    return stored ? { exists: true, updatedAtNum: stored.updatedAtNum || 0 } : null;
  }
  try {
    const { data, error } = await withSupaTimeout(
      supabaseServer
        .from(PORTAL_TABLE)
        .select('updated_at')
        .eq('id', PORTAL_ROW_ID)
        .maybeSingle(),
      SUPA_VERSION_TIMEOUT_MS,
      'Supabase version check'
    );
    if (error) {
      recordSupabaseFallback(error.message, error.code);
      const stored = readStoredDb();
      return stored ? { exists: true, updatedAtNum: stored.updatedAtNum || 0 } : null;
    }
    clearSupabaseFallback();
    if (!data) {
      const stored = readStoredDb();
      return stored ? { exists: true, updatedAtNum: stored.updatedAtNum || 0 } : { exists: false, updatedAtNum: 0 };
    }
    const updatedAtNum =
      typeof data.updated_at === 'number'
        ? data.updated_at
        : typeof data.updated_at === 'string'
          ? Number(data.updated_at) || 0
          : 0;
    const stored = readStoredDb();
    if (stored && (stored.updatedAtNum || 0) > updatedAtNum) {
      return { exists: true, updatedAtNum: stored.updatedAtNum || 0 };
    }
    return { exists: true, updatedAtNum };
  } catch (err) {
    recordSupabaseFallback(err instanceof Error ? err.message : String(err));
    const stored = readStoredDb();
    return stored ? { exists: true, updatedAtNum: stored.updatedAtNum || 0 } : null;
  }
}

type ServerWriteResult =
  | { ok: true; payload: StoredPayload }
  | { ok: false; conflict: true; remoteDb: Record<string, unknown>; remoteUpdatedAtNum: number };

let serverWriteQueue: Promise<unknown> = Promise.resolve();

function enqueueServerWrite<T>(task: () => Promise<T>): Promise<T> {
  const next = serverWriteQueue.then(task, task);
  serverWriteQueue = next.catch(() => undefined);
  return next;
}

async function writeSupabaseDb(
  db: Record<string, unknown>,
  expectedUpdatedAt?: number,
  forceOverwrite = false
): Promise<ServerWriteResult> {
  return enqueueServerWrite(async () => {
    const stored = readStoredDb();
    const localVer = stored ? stored.updatedAtNum || 0 : 0;
    const verInfo =
      supabaseServer && Date.now() >= supabaseBackoffUntil
        ? await readSupabaseVersion()
        : null;
    const currentVer = Math.max(localVer, verInfo?.updatedAtNum || 0);

    if (!forceOverwrite && currentVer > 0) {
      if (
        expectedUpdatedAt === undefined ||
        expectedUpdatedAt === 0 ||
        currentVer > expectedUpdatedAt
      ) {
        const conflictPayload =
          stored && (stored.updatedAtNum || 0) >= currentVer
            ? stored
            : await readSupabaseDb();
        if (conflictPayload) {
          return {
            ok: false,
            conflict: true,
            remoteDb: conflictPayload.db,
            remoteUpdatedAtNum: conflictPayload.updatedAtNum || currentVer,
          };
        }
      }
    }

    const clientMeta =
      typeof db.metaUpdatedAt === 'number' && Number.isFinite(db.metaUpdatedAt)
        ? db.metaUpdatedAt
        : 0;
    const updatedAtNum = Math.max(
      clientMeta || Date.now(),
      (expectedUpdatedAt || 0) + 1,
      currentVer + 1
    );
    const stampedDb: Record<string, unknown> = {
      ...db,
      metaUpdatedAt: updatedAtNum,
    };

    // Always persist locally first so we never lose user data:
    const localPayload = writeStoredDb(stampedDb);
    void updatePortalSnapshotCache(localPayload).catch(() => {});
    if (!supabaseServer || Date.now() < supabaseBackoffUntil) {
      return { ok: true, payload: localPayload };
    }

    const updatedAtIso = localPayload.updatedAt;

    try {
      const { error } = await withSupaTimeout(
        supabaseServer.from(PORTAL_TABLE).upsert(
          {
            id: PORTAL_ROW_ID,
            data: stampedDb,
            updated_at: updatedAtNum,
            updated_at_iso: updatedAtIso,
          },
          { onConflict: 'id' }
        ),
        SUPA_WRITE_TIMEOUT_MS,
        'Supabase write'
      );
      if (error) {
        recordSupabaseFallback(error.message, error.code);
        return { ok: true, payload: localPayload };
      }
      clearSupabaseFallback();
      return { ok: true, payload: { updatedAt: updatedAtIso, updatedAtNum, db: stampedDb } };
    } catch (err) {
      recordSupabaseFallback(err instanceof Error ? err.message : String(err));
      return { ok: true, payload: localPayload };
    }
  });
}

function mergeSingleEntityServer(
  a: Record<string, unknown>,
  b: Record<string, unknown>
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...a, ...b };

  // Rule 1: Never drop a non-empty passportUrl with an empty string
  const passA = typeof a.passportUrl === 'string' ? a.passportUrl.trim() : '';
  const passB = typeof b.passportUrl === 'string' ? b.passportUrl.trim() : '';
  if (passA && !passB) {
    merged.passportUrl = a.passportUrl;
  } else if (!passA && passB) {
    merged.passportUrl = b.passportUrl;
  } else if (passA && passB) {
    merged.passportUrl = passB.length >= passA.length ? b.passportUrl : a.passportUrl;
  }

  // Rule 2: Never drop excludedSubjectIds (students removed from offering an elective)
  const exclA = Array.isArray(a.excludedSubjectIds) ? (a.excludedSubjectIds as string[]) : [];
  const exclB = Array.isArray(b.excludedSubjectIds) ? (b.excludedSubjectIds as string[]) : [];
  if (exclA.length > 0 || exclB.length > 0) {
    merged.excludedSubjectIds = Array.from(new Set([...exclA, ...exclB]));
  }

  // Rule 3: Never drop subjectIds on a class or student
  const subA = Array.isArray(a.subjectIds) ? (a.subjectIds as string[]) : [];
  const subB = Array.isArray(b.subjectIds) ? (b.subjectIds as string[]) : [];
  if (subA.length > 0 || subB.length > 0) {
    merged.subjectIds = Array.from(new Set([...subA, ...subB]));
  }

  // Rule 4: Never drop subclasses on a class
  const subclsA = Array.isArray(a.subclasses) ? (a.subclasses as string[]) : [];
  const subclsB = Array.isArray(b.subclasses) ? (b.subclasses as string[]) : [];
  if (subclsA.length > 0 || subclsB.length > 0) {
    merged.subclasses = Array.from(new Set([...subclsA, ...subclsB]));
  }

  // Rule 5: Never drop enabledTerms on a class
  const termsA = Array.isArray(a.enabledTerms) ? (a.enabledTerms as string[]) : [];
  const termsB = Array.isArray(b.enabledTerms) ? (b.enabledTerms as string[]) : [];
  if (termsA.length > 0 || termsB.length > 0) {
    merged.enabledTerms = Array.from(new Set([...termsA, ...termsB]));
  }

  // Rule 6: Preserve non-empty profile strings over empty strings
  const stringKeys = ['email', 'phone', 'qualification', 'medicalInfo', 'dateOfBirth', 'address', 'branchName'];
  for (const sk of stringKeys) {
    const valA = typeof a[sk] === 'string' ? (a[sk] as string).trim() : '';
    const valB = typeof b[sk] === 'string' ? (b[sk] as string).trim() : '';
    if (valA && !valB) merged[sk] = a[sk];
    else if (!valA && valB) merged[sk] = b[sk];
  }

  return merged;
}

function mergeEntityListsServer(
  primaryArr: unknown,
  secondaryArr: unknown
): Record<string, unknown>[] {
  const primaryList = Array.isArray(primaryArr) ? (primaryArr as Record<string, unknown>[]) : [];
  const secondaryList = Array.isArray(secondaryArr) ? (secondaryArr as Record<string, unknown>[]) : [];
  const map = new Map<string, Record<string, unknown>>();

  for (const item of secondaryList) {
    if (item && typeof item.id === 'string') {
      map.set(item.id, item);
    }
  }

  for (const item of primaryList) {
    if (item && typeof item.id === 'string') {
      const existing = map.get(item.id);
      if (existing) {
        map.set(item.id, mergeSingleEntityServer(existing, item));
      } else {
        map.set(item.id, item);
      }
    }
  }

  return Array.from(map.values());
}

function mergeScoresMapServer(
  rScores: Record<string, unknown>,
  lScores: Record<string, unknown>
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...rScores };
  for (const [studentId, lEntry] of Object.entries(lScores)) {
    const rEntry = rScores[studentId];
    if (rEntry && typeof rEntry === 'object' && lEntry && typeof lEntry === 'object') {
      const re = rEntry as Record<string, unknown>;
      const le = lEntry as Record<string, unknown>;
      const rHasScore =
        (Number(re.ca1) || 0) > 0 ||
        (Number(re.ca2) || 0) > 0 ||
        (Number(re.ca3) || 0) > 0 ||
        (Number(re.exam) || 0) > 0;
      const lHasScore =
        (Number(le.ca1) || 0) > 0 ||
        (Number(le.ca2) || 0) > 0 ||
        (Number(le.ca3) || 0) > 0 ||
        (Number(le.exam) || 0) > 0;
      if (!lHasScore && rHasScore) {
        merged[studentId] = rEntry; // Preserve existing scores!
      } else {
        merged[studentId] = {
          ...re,
          ...le,
          ca1: Number(le.ca1) || Number(re.ca1) || 0,
          ca2: Number(le.ca2) || Number(re.ca2) || 0,
          ca3: Number(le.ca3) || Number(re.ca3) || 0,
          exam: Number(le.exam) || Number(re.exam) || 0,
        };
      }
    } else {
      merged[studentId] = lEntry ?? rEntry;
    }
  }
  return merged;
}

function mergeScoreSheetsServer(
  localSheets: unknown,
  remoteSheets: unknown
): Record<string, Record<string, unknown>> {
  const lMap =
    localSheets && typeof localSheets === 'object'
      ? (localSheets as Record<string, Record<string, unknown>>)
      : {};
  const rMap =
    remoteSheets && typeof remoteSheets === 'object'
      ? (remoteSheets as Record<string, Record<string, unknown>>)
      : {};
  const keys = new Set([...Object.keys(rMap), ...Object.keys(lMap)]);
  const out: Record<string, Record<string, unknown>> = {};
  for (const k of keys) {
    const r = rMap[k];
    const l = lMap[k];
    if (l && r) {
      const rScores =
        r.scores && typeof r.scores === 'object' ? (r.scores as Record<string, unknown>) : {};
      const lScores =
        l.scores && typeof l.scores === 'object' ? (l.scores as Record<string, unknown>) : {};
      out[k] = {
        ...r,
        ...l,
        status:
          l.status === 'Submitted' || r.status === 'Submitted'
            ? 'Submitted'
            : l.status === 'Draft' || r.status === 'Draft'
              ? 'Draft'
              : l.status || r.status,
        scores: mergeScoresMapServer(rScores, lScores),
      };
    } else if (l || r) {
      out[k] = (l || r)!;
    }
  }
  return out;
}

function mergeRecordMapServer(localRec: unknown, remoteRec: unknown): Record<string, unknown> {
  const l =
    localRec && typeof localRec === 'object' ? (localRec as Record<string, unknown>) : {};
  const r =
    remoteRec && typeof remoteRec === 'object' ? (remoteRec as Record<string, unknown>) : {};
  return { ...r, ...l };
}

function mergeGeneratedResultsServer(
  localRec: unknown,
  remoteRec: unknown
): Record<string, unknown> {
  const l =
    localRec && typeof localRec === 'object'
      ? (localRec as Record<string, Record<string, unknown>>)
      : {};
  const r =
    remoteRec && typeof remoteRec === 'object'
      ? (remoteRec as Record<string, Record<string, unknown>>)
      : {};
  const keys = new Set([...Object.keys(r), ...Object.keys(l)]);
  const out: Record<string, unknown> = {};
  const parseTs = (val: unknown) => {
    const t = typeof val === 'string' ? Date.parse(val) : NaN;
    return Number.isFinite(t) ? t : 0;
  };
  for (const k of keys) {
    const lv = l[k];
    const rv = r[k];
    if (lv && rv) {
      const lRev = typeof lv.rev === 'number' && Number.isFinite(lv.rev) ? lv.rev : 0;
      const rRev = typeof rv.rev === 'number' && Number.isFinite(rv.rev) ? rv.rev : 0;
      if (lRev !== rRev) {
        out[k] = lRev > rRev ? lv : rv;
        continue;
      }
      const lt = parseTs(lv.generatedAt);
      const rt = parseTs(rv.generatedAt);
      if (lt !== rt) {
        out[k] = lt > rt ? lv : rv;
      } else {
        out[k] = lv;
      }
    } else if (lv || rv) {
      out[k] = lv || rv;
    }
  }
  return out;
}

function mergeBeaconDb(
  localDb: Record<string, unknown>,
  remoteDb: Record<string, unknown>
): Record<string, unknown> {
  const entityKeys = [
    'classes',
    'subjects',
    'students',
    'parents',
    'staff',
    'subjectAllocations',
    'classTeacherAllocations',
    'posts',
    'smsLogs',
    'admissionInquiries',
    'cbtAssessments',
    'notifications',
    'inventory',
    'inventoryTransactions',
    'feeStructures',
    'feePayments',
    'expenses',
  ];
  const merged: Record<string, unknown> = {
    ...remoteDb,
    ...localDb,
    metaUpdatedAt: Date.now(),
  };
  for (const key of entityKeys) {
    merged[key] = mergeEntityListsServer(localDb[key], remoteDb[key]);
  }
  merged.scoreSheets = mergeScoreSheetsServer(localDb.scoreSheets, remoteDb.scoreSheets);
  merged.extraSheets = mergeScoreSheetsServer(localDb.extraSheets, remoteDb.extraSheets);
  merged.behaviours = mergeRecordMapServer(localDb.behaviours, remoteDb.behaviours);
  merged.remarks = mergeRecordMapServer(localDb.remarks, remoteDb.remarks);
  merged.generatedResults = mergeGeneratedResultsServer(
    localDb.generatedResults,
    remoteDb.generatedResults
  );
  return merged;
}

interface CachedPortalSnapshot {
  updatedAtNum: number;
  json: string;
  gzip: Buffer | null;
}

let cachedPortalSnapshot: CachedPortalSnapshot | null = null;

async function updatePortalSnapshotCache(payload: StoredPayload): Promise<CachedPortalSnapshot> {
  const updatedAtNum = payload.updatedAtNum || 0;
  if (cachedPortalSnapshot && cachedPortalSnapshot.updatedAtNum === updatedAtNum && updatedAtNum > 0) {
    return cachedPortalSnapshot;
  }
  const responseBody = {
    exists: true,
    db: payload.db,
    updatedAt: payload.updatedAt,
    updatedAtNum,
  };
  const json = JSON.stringify(responseBody);
  const gzip = json.length > 1024 ? await gzipAsync(Buffer.from(json, 'utf8')) : null;
  cachedPortalSnapshot = { updatedAtNum, json, gzip };
  return cachedPortalSnapshot;
}

function sendPrebuiltJson(
  req: express.Request,
  res: express.Response,
  snapshot: CachedPortalSnapshot
): void {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (acceptEncoding.includes('gzip') && snapshot.gzip) {
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Vary', 'Accept-Encoding');
    res.send(snapshot.gzip);
    return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.send(snapshot.json);
}

async function sendCompressedJson(
  req: express.Request,
  res: express.Response,
  payload: unknown
): Promise<void> {
  const json = JSON.stringify(payload);
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (acceptEncoding.includes('gzip') && json.length > 1024) {
    const gz = await gzipAsync(Buffer.from(json, 'utf8'));
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Vary', 'Accept-Encoding');
    res.send(gz);
    return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.send(json);
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '25mb' }));
  app.use(express.text({ limit: '25mb', type: 'text/plain' }));

  app.get('/api/health', async (_req, res) => {
    if (!supabaseServer) {
      res.json({ ok: true, storage: 'local-file' });
      return;
    }
    const keyMode = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? 'service-role'
      : process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
        ? 'anon'
        : 'none';
    try {
      const { data, error } = await withSupaTimeout(
        supabaseServer
          .from(PORTAL_TABLE)
          .select('id, updated_at, updated_at_iso')
          .eq('id', PORTAL_ROW_ID)
          .maybeSingle(),
        SUPA_VERSION_TIMEOUT_MS,
        'Health check'
      );
      if (error) {
        res.json({
          ok: true,
          storage: 'supabase',
          keyMode,
          tableReady: false,
          errorCode: error.code || null,
          errorMessage: error.message,
        });
        return;
      }
      res.json({
        ok: true,
        storage: 'supabase',
        keyMode,
        tableReady: true,
        hasRow: Boolean(data),
        updatedAt: (data?.updated_at_iso as string) || null,
      });
    } catch (err) {
      res.json({
        ok: true,
        storage: 'supabase',
        keyMode,
        tableReady: false,
        errorMessage: err instanceof Error ? err.message : 'Supabase check failed',
      });
    }
  });

  const PORTAL_SQL_SCHEMA = `CREATE TABLE IF NOT EXISTS public.portal_state (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at BIGINT NOT NULL DEFAULT 0,
  updated_at_iso TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.portal_state TO anon, authenticated, service_role;

ALTER TABLE public.portal_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow portal read" ON public.portal_state;
DROP POLICY IF EXISTS "Allow portal insert" ON public.portal_state;
DROP POLICY IF EXISTS "Allow portal update" ON public.portal_state;
DROP POLICY IF EXISTS "Allow all portal access" ON public.portal_state;
CREATE POLICY "Allow all portal access" ON public.portal_state FOR ALL TO anon, authenticated, service_role USING (true) WITH CHECK (true);

NOTIFY pgrst, 'reload schema';`;

  app.get('/api/database-status', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const configured = Boolean(SUPABASE_URL && SUPABASE_KEY);
    let connected = false;
    let tableExists = false;
    let hasRow = false;
    let rowUpdatedAt: string | null = null;
    let errorMsg: string | null = null;

    if (supabaseServer) {
      try {
        const { data, error } = await withSupaTimeout(
          supabaseServer
            .from(PORTAL_TABLE)
            .select('id, updated_at_iso')
            .eq('id', PORTAL_ROW_ID)
            .maybeSingle(),
          SUPA_VERSION_TIMEOUT_MS,
          'Database status check'
        );

        if (error) {
          errorMsg = error.message;
        } else {
          clearSupabaseFallback();
          connected = true;
          tableExists = true;
          if (data) {
            hasRow = true;
            rowUpdatedAt = (data.updated_at_iso as string) || null;
          }
        }
      } catch (err) {
        errorMsg = err instanceof Error ? err.message : String(err);
      }
    }

    res.json({
      supabase: {
        configured,
        connected,
        tableExists,
        hasRow,
        rowUpdatedAt,
        url: SUPABASE_URL || null,
        error: errorMsg,
        sqlSchema: PORTAL_SQL_SCHEMA,
      },
      local: {
        active: true,
        exists: fs.existsSync(DB_FILE),
      },
    });
  });

  app.post('/api/portal-db/sync', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const body = req.body as {
      db?: Record<string, unknown>;
      skipSupabasePush?: boolean;
      supabaseSavedVer?: number;
    } | null;
    const skipSupabasePush = Boolean(body?.skipSupabasePush);
    const supabaseSavedVer =
      typeof body?.supabaseSavedVer === 'number' && Number.isFinite(body.supabaseSavedVer)
        ? body.supabaseSavedVer
        : 0;
    const clientDb =
      body?.db && typeof body.db === 'object' && body.db.schoolInfo && Array.isArray(body.db.classes)
        ? body.db
        : null;
    const clientVer =
      clientDb && typeof clientDb.metaUpdatedAt === 'number' && Number.isFinite(clientDb.metaUpdatedAt)
        ? clientDb.metaUpdatedAt
        : clientDb
          ? 1
          : 0;

    const result = await enqueueServerWrite(async () => {
      const stored = readStoredDb();
      const localVer = stored ? stored.updatedAtNum || 0 : 0;

      if (skipSupabasePush && clientDb && supabaseSavedVer > 0 && supabaseSavedVer >= localVer) {
        const stamped = {
          ...clientDb,
          metaUpdatedAt: supabaseSavedVer,
        };
        let savedLocal: StoredPayload | null = null;
        try {
          savedLocal = writeStoredDb(stamped);
          void updatePortalSnapshotCache(savedLocal).catch(() => {});
        } catch {
          // Ignore local write errors
        }
        return {
          ok: true,
          exists: true,
          db: stamped,
          source: 'supabase',
          updatedAt: savedLocal?.updatedAt || new Date().toISOString(),
          updatedAtNum: supabaseSavedVer,
          supabase: {
            configured: Boolean(supabaseServer),
            saved: true,
            error: null,
          },
        };
      }

      let supaDb: Record<string, unknown> | null = null;
      let supaVer = 0;
      let supabaseError: string | null = null;

      if (supabaseServer) {
        clearSupabaseFallback();
        try {
          const { data: verRow, error: verErr } = await withSupaTimeout(
            supabaseServer
              .from(PORTAL_TABLE)
              .select('updated_at')
              .eq('id', PORTAL_ROW_ID)
              .maybeSingle(),
            SUPA_VERSION_TIMEOUT_MS,
            'Supabase version check'
          );

          if (verErr) {
            supabaseError = verErr.message;
            recordSupabaseFallback(verErr.message, verErr.code);
          } else {
            clearSupabaseFallback();
            const remoteNum = verRow
              ? typeof verRow.updated_at === 'number'
                ? verRow.updated_at
                : typeof verRow.updated_at === 'string'
                  ? Number(verRow.updated_at) || 0
                  : 0
              : 0;

            if (remoteNum > 0 && stored && localVer >= remoteNum) {
              supaDb = stored.db;
              supaVer = localVer;
            } else if (remoteNum > 0) {
              const { data, error } = await withSupaTimeout(
                supabaseServer
                  .from(PORTAL_TABLE)
                  .select('data, updated_at, updated_at_iso')
                  .eq('id', PORTAL_ROW_ID)
                  .maybeSingle(),
                SUPA_READ_TIMEOUT_MS,
                'Supabase read'
              );
              if (error) {
                supabaseError = error.message;
                recordSupabaseFallback(error.message, error.code);
              } else if (data && data.data && typeof data.data === 'object') {
                supaDb = data.data as Record<string, unknown>;
                supaVer =
                  typeof data.updated_at === 'number'
                    ? data.updated_at
                    : typeof data.updated_at === 'string'
                      ? Number(data.updated_at) || 0
                      : typeof supaDb.metaUpdatedAt === 'number'
                        ? supaDb.metaUpdatedAt
                        : 0;
              }
            }
          }
        } catch (err) {
          supabaseError = err instanceof Error ? err.message : String(err);
          recordSupabaseFallback(supabaseError);
        }
      }

      let remoteDb: Record<string, unknown> | null = null;
      let remoteVer = 0;
      let remoteSource: 'local' | 'supabase' | null = null;

      if (stored) {
        remoteDb = stored.db;
        remoteVer = localVer;
        remoteSource = 'local';
      }
      if (supaDb && (!remoteDb || supaVer >= remoteVer)) {
        remoteDb = supaDb;
        remoteVer = supaVer;
        remoteSource = 'supabase';
      }

      let winnerDb: Record<string, unknown> | null = clientDb;
      let winnerVer = clientVer;
      let winnerSource: 'client' | 'local' | 'supabase' = 'client';

      if (clientDb && remoteDb) {
        winnerDb = clientVer >= remoteVer
          ? mergeBeaconDb(clientDb, remoteDb)
          : mergeBeaconDb(remoteDb, clientDb);
        winnerVer = Math.max(clientVer, remoteVer);
        winnerSource = clientVer >= remoteVer ? 'client' : remoteSource || 'local';
      } else if (!clientDb && remoteDb) {
        winnerDb = remoteDb;
        winnerVer = remoteVer;
        winnerSource = remoteSource || 'local';
      }

      if (!winnerDb) {
        return {
          ok: true,
          exists: false,
          db: null,
          source: 'none',
          updatedAtNum: 0,
          supabase: {
            configured: Boolean(supabaseServer),
            saved: false,
            error: supabaseError,
          },
        };
      }

      const finalVer = Math.max(winnerVer || 0, localVer + 1, supaVer + 1, Date.now());
      const stampedWinner: Record<string, unknown> = {
        ...winnerDb,
        metaUpdatedAt: finalVer,
      };

      let savedLocal: StoredPayload | null = null;
      try {
        savedLocal = writeStoredDb(stampedWinner);
        void updatePortalSnapshotCache(savedLocal).catch(() => {});
      } catch {
        // Ignore local file write errors
      }

      let supabaseSaved = false;
      if (supabaseServer && !supabaseError) {
        try {
          const { error } = await withSupaTimeout(
            supabaseServer.from(PORTAL_TABLE).upsert(
              {
                id: PORTAL_ROW_ID,
                data: stampedWinner,
                updated_at: finalVer,
                updated_at_iso: savedLocal?.updatedAt || new Date().toISOString(),
              },
              { onConflict: 'id' }
            ),
            SUPA_WRITE_TIMEOUT_MS,
            'Supabase sync write'
          );
          if (error) {
            supabaseError = error.message;
            recordSupabaseFallback(error.message, error.code);
          } else {
            clearSupabaseFallback();
            supabaseSaved = true;
          }
        } catch (err) {
          supabaseError = err instanceof Error ? err.message : String(err);
          recordSupabaseFallback(supabaseError);
        }
      }

      return {
        ok: true,
        exists: true,
        db: stampedWinner,
        source: winnerSource,
        updatedAt: savedLocal?.updatedAt || new Date().toISOString(),
        updatedAtNum: finalVer,
        supabase: {
          configured: Boolean(supabaseServer),
          saved: supabaseSaved,
          error: supabaseError,
        },
      };
    });

    res.json(result);
  });

  app.get('/api/portal-db/version', async (_req, res) => {
    try {
      if (supabaseServer) {
        const ver = await readSupabaseVersion();
        res.json(ver || { exists: false, updatedAtNum: 0 });
        return;
      }
      const stored = readStoredDb();
      res.json(
        stored
          ? { exists: true, updatedAtNum: stored.updatedAtNum || 0 }
          : { exists: false, updatedAtNum: 0 }
      );
    } catch {
      const fallback = readStoredDb();
      res.json(
        fallback
          ? { exists: true, updatedAtNum: fallback.updatedAtNum || 0 }
          : { exists: false, updatedAtNum: 0 }
      );
    }
  });

  app.get('/api/portal-db', async (req, res) => {
    try {
      if (supabaseServer) {
        const ver = await readSupabaseVersion();
        if (ver && !ver.exists) {
          cachedPortalSnapshot = null;
          await sendCompressedJson(req, res, {
            exists: false,
            db: null,
            updatedAt: null,
            updatedAtNum: 0,
          });
          return;
        }
        if (
          ver?.exists &&
          ver.updatedAtNum > 0 &&
          cachedPortalSnapshot &&
          cachedPortalSnapshot.updatedAtNum === ver.updatedAtNum
        ) {
          sendPrebuiltJson(req, res, cachedPortalSnapshot);
          return;
        }
        if (ver?.exists && ver.updatedAtNum > 0) {
          const localDisk = readStoredDb();
          if (localDisk && (localDisk.updatedAtNum || 0) >= ver.updatedAtNum) {
            const snapshot = await updatePortalSnapshotCache(localDisk);
            sendPrebuiltJson(req, res, snapshot);
            return;
          }
        }
      }

      const stored = supabaseServer ? await readSupabaseDb() : readStoredDb();
      if (!stored) {
        await sendCompressedJson(req, res, {
          exists: false,
          db: null,
          updatedAt: null,
          updatedAtNum: 0,
        });
        return;
      }
      const snapshot = await updatePortalSnapshotCache(stored);
      sendPrebuiltJson(req, res, snapshot);
    } catch {
      const fallback = readStoredDb();
      if (!fallback) {
        await sendCompressedJson(req, res, {
          exists: false,
          db: null,
          updatedAt: null,
          updatedAtNum: 0,
        });
        return;
      }
      const snapshot = await updatePortalSnapshotCache(fallback);
      sendPrebuiltJson(req, res, snapshot);
    }
  });

  app.put('/api/portal-db', async (req, res) => {
    const body = req.body as {
      db?: Record<string, unknown>;
      expectedUpdatedAt?: number;
      force?: boolean;
    } | null;
    const db = body?.db;
    const expectedUpdatedAt =
      typeof body?.expectedUpdatedAt === 'number' && Number.isFinite(body.expectedUpdatedAt)
        ? body.expectedUpdatedAt
        : undefined;
    const force = Boolean(body?.force);
    if (!db || typeof db !== 'object' || !db.schoolInfo || !Array.isArray(db.classes)) {
      res.status(400).json({ ok: false, error: 'Invalid portal database payload.' });
      return;
    }
    try {
      const writeResult = await writeSupabaseDb(db, expectedUpdatedAt, force);
      if (!writeResult.ok) {
        res.status(409).json({
          ok: false,
          conflict: true,
          remoteDb: writeResult.remoteDb,
          remoteUpdatedAtNum: writeResult.remoteUpdatedAtNum,
        });
        return;
      }

      const saved = writeResult.payload;
      void updatePortalSnapshotCache(saved).catch(() => {});
      res.json({
        ok: true,
        updatedAt: saved.updatedAt,
        updatedAtNum: saved.updatedAtNum || 0,
      });
    } catch (err) {
      console.warn('[server] Error during portal-db PUT, persisting locally:', err);
      const fallback = writeStoredDb(db);
      void updatePortalSnapshotCache(fallback).catch(() => {});
      res.json({
        ok: true,
        updatedAt: fallback.updatedAt,
        updatedAtNum: fallback.updatedAtNum || 0,
      });
    }
  });

  app.post('/api/portal-db/beacon', async (req, res) => {
    let parsedBody = req.body as
      | { db?: Record<string, unknown>; expectedUpdatedAt?: number }
      | string
      | null;
    if (typeof parsedBody === 'string') {
      try {
        parsedBody = JSON.parse(parsedBody) as {
          db?: Record<string, unknown>;
          expectedUpdatedAt?: number;
        };
      } catch {
        parsedBody = null;
      }
    }
    const db = parsedBody && typeof parsedBody === 'object' ? parsedBody.db : undefined;
    const expectedUpdatedAt =
      parsedBody &&
      typeof parsedBody === 'object' &&
      typeof parsedBody.expectedUpdatedAt === 'number' &&
      Number.isFinite(parsedBody.expectedUpdatedAt)
        ? parsedBody.expectedUpdatedAt
        : undefined;

    if (!db || typeof db !== 'object' || !db.schoolInfo || !Array.isArray(db.classes)) {
      res.status(400).json({ ok: false, error: 'Invalid beacon payload.' });
      return;
    }

    try {
      let writeResult = await writeSupabaseDb(db, expectedUpdatedAt, false);

      if (!writeResult.ok) {
        const merged = mergeBeaconDb(db, writeResult.remoteDb);
        writeResult = await writeSupabaseDb(merged, writeResult.remoteUpdatedAtNum, false);
        if (!writeResult.ok) {
          const reMerged = mergeBeaconDb(db, writeResult.remoteDb);
          writeResult = await writeSupabaseDb(reMerged, writeResult.remoteUpdatedAtNum, true);
        }
      }

      if (writeResult.ok) {
        void updatePortalSnapshotCache(writeResult.payload).catch(() => {});
      }

      res.status(204).end();
    } catch {
      try {
        writeStoredDb(db);
      } catch {
        // Ignore fallback failure
      }
      res.status(204).end();
    }
  });

  app.post('/api/scores/extract-from-image', async (req, res) => {
    const apiKey = (
      process.env.GEMINI_API_KEY ||
      process.env.PORTAL_GEMINI_KEY ||
      process.env.GOOGLE_AI_KEY ||
      process.env.API_KEY ||
      process.env.GOOGLE_API_KEY ||
      ''
    ).trim();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        error:
          'Photo score reading requires a Gemini API key. Add a secret named PORTAL_GEMINI_KEY in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      images?: { mimeType?: string; data?: string }[];
      context?: {
        className?: string;
        subjectName?: string;
        studentName?: string;
        regNo?: string;
        components?: { key: string; label: string; max: number; enabled: boolean }[];
        knownStudents?: { serialNumber: string; fullName: string }[];
        knownSubjects?: { name: string; shortForm: string }[];
      };
    } | null;

    const images = Array.isArray(body?.images)
      ? body!.images.filter(
          (img) =>
            img &&
            typeof img.data === 'string' &&
            img.data.trim().length > 0 &&
            typeof img.mimeType === 'string'
        )
      : [];

    if (images.length === 0) {
      res.status(400).json({ ok: false, error: 'Please attach at least one score photo.' });
      return;
    }

    const ctx = body?.context || {};
    const enabledComps = (ctx.components || []).filter((c) => c.enabled);
    const compDesc =
      enabledComps.length > 0
        ? enabledComps.map((c) => `${c.key} = "${c.label}" (max ${c.max})`).join(', ')
        : 'ca1 (max 20), ca2 (max 20), exam (max 60)';

    const studentRosterHint =
      Array.isArray(ctx.knownStudents) && ctx.knownStudents.length > 0
        ? `Known students in this class:\n${ctx.knownStudents
            .slice(0, 120)
            .map((s) => `- ${s.serialNumber}: ${s.fullName}`)
            .join('\n')}`
        : '';

    const subjectRosterHint =
      Array.isArray(ctx.knownSubjects) && ctx.knownSubjects.length > 0
        ? `Known subjects: ${ctx.knownSubjects.map((s) => `${s.name} (${s.shortForm})`).join(', ')}`
        : '';

    const scopeHints = [
      ctx.className ? `Expected Class: ${ctx.className}` : '',
      ctx.subjectName ? `Expected Subject: ${ctx.subjectName}` : '',
      ctx.studentName
        ? `Expected Student: ${ctx.studentName}${ctx.regNo ? ` (${ctx.regNo})` : ''}`
        : '',
    ]
      .filter(Boolean)
      .join(' | ');

    const promptText = [
      'You are an academic score-sheet OCR assistant for a school exam portal.',
      'Carefully inspect the attached photo(s) of a student report card, full score sheet, exam record, or handwritten/printed mark sheet.',
      'Extract every visible subject score entry for this student accurately. Do NOT invent or guess scores that are not visibly written in the image.',
      `Score component mapping for this school: ${compDesc}.`,
      scopeHints ? `Context: ${scopeHints}.` : '',
      subjectRosterHint,
      studentRosterHint,
      'Rules:',
      '1. Output ONE entry per subject row visible in the image, setting `subjectName` to the closest match from Known subjects above.',
      '2. Set `studentName` and `regNo` to the Expected Student if shown or implied by the sheet.',
      '3. Map each score column carefully (e.g., 1st CA / Test 1 -> ca1, 2nd CA / Test 2 -> ca2, 3rd CA -> ca3, Exam -> exam). If only one unsplit score is written without CA breakdown, put it in `exam` unless clearly labeled as CA/Test.',
      '4. If a score shows a fraction like "18/20", extract only the numerator 18.',
      '5. Leave unshown score components as null.',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const imageParts = images.slice(0, 6).map((img) => ({
        inlineData: {
          mimeType: img.mimeType || 'image/jpeg',
          data: img.data!,
        },
      }));

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [...imageParts, { text: promptText }],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedClass: { type: Type.STRING, nullable: true },
              detectedSubject: { type: Type.STRING, nullable: true },
              entries: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    regNo: { type: Type.STRING, nullable: true },
                    studentName: { type: Type.STRING, nullable: true },
                    className: { type: Type.STRING, nullable: true },
                    subjectName: { type: Type.STRING, nullable: true },
                    ca1: { type: Type.NUMBER, nullable: true },
                    ca2: { type: Type.NUMBER, nullable: true },
                    ca3: { type: Type.NUMBER, nullable: true },
                    exam: { type: Type.NUMBER, nullable: true },
                    note: { type: Type.STRING, nullable: true },
                  },
                },
              },
            },
          },
        },
      });

      const rawJson = (response.text || '{}').trim();
      const parsed = JSON.parse(rawJson) as {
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
      };

      res.json({
        ok: true,
        detectedClass: parsed.detectedClass || null,
        detectedSubject: parsed.detectedSubject || null,
        entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to extract scores from photo.';
      const statusCode =
        msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')
          ? 403
          : msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 500;
      const friendlyError =
        statusCode === 403
          ? 'Gemini API key permission error. Please check your API key in Settings > Secrets.'
          : statusCode === 429
            ? 'Rate limit reached while reading photo scores. Please wait a moment and try again.'
            : msg;
      res.status(statusCode).json({ ok: false, error: friendlyError });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Keep .data/portal-db.json and Supabase portal_state synchronized even when browsers are closed
  const backgroundReconcileServerAndSupabase = async () => {
    if (!supabaseServer || Date.now() < supabaseBackoffUntil) return;
    await enqueueServerWrite(async () => {
      try {
        const stored = readStoredDb();
        const localVer = stored ? stored.updatedAtNum || 0 : 0;
        const { data: verRow, error: verErr } = await withSupaTimeout(
          supabaseServer
            .from(PORTAL_TABLE)
            .select('updated_at')
            .eq('id', PORTAL_ROW_ID)
            .maybeSingle(),
          SUPA_VERSION_TIMEOUT_MS,
          'Reconcile version check'
        );

        if (verErr) {
          recordSupabaseFallback(verErr.message, verErr.code);
          return;
        }
        clearSupabaseFallback();

        if (!verRow) {
          if (stored) {
            const ver = localVer || Date.now();
            await withSupaTimeout(
              supabaseServer.from(PORTAL_TABLE).upsert(
                {
                  id: PORTAL_ROW_ID,
                  data: stored.db,
                  updated_at: ver,
                  updated_at_iso: new Date().toISOString(),
                },
                { onConflict: 'id' }
              ),
              SUPA_WRITE_TIMEOUT_MS,
              'Reconcile seed upsert'
            );
          }
          return;
        }

        const supaVer =
          typeof verRow.updated_at === 'number'
            ? verRow.updated_at
            : typeof verRow.updated_at === 'string'
              ? Number(verRow.updated_at) || 0
              : 0;

        if (stored && localVer === supaVer) {
          return;
        }

        if (stored && localVer > supaVer) {
          const { error: upErr } = await withSupaTimeout(
            supabaseServer.from(PORTAL_TABLE).upsert(
              {
                id: PORTAL_ROW_ID,
                data: stored.db,
                updated_at: localVer,
                updated_at_iso: new Date().toISOString(),
              },
              { onConflict: 'id' }
            ),
            SUPA_WRITE_TIMEOUT_MS,
            'Reconcile push upsert'
          );
          if (upErr) {
            recordSupabaseFallback(upErr.message, upErr.code);
          }
          return;
        }

        if (!stored || supaVer > localVer) {
          const { data, error } = await withSupaTimeout(
            supabaseServer
              .from(PORTAL_TABLE)
              .select('data, updated_at')
              .eq('id', PORTAL_ROW_ID)
              .maybeSingle(),
            SUPA_READ_TIMEOUT_MS,
            'Reconcile full read'
          );
          if (error) {
            recordSupabaseFallback(error.message, error.code);
            return;
          }
          if (data && data.data && typeof data.data === 'object') {
            const supaDb = data.data as Record<string, unknown>;
            const fetchedVer =
              typeof data.updated_at === 'number'
                ? data.updated_at
                : typeof data.updated_at === 'string'
                  ? Number(data.updated_at) || 0
                  : typeof supaDb.metaUpdatedAt === 'number'
                    ? supaDb.metaUpdatedAt
                    : 0;
            const saved = writeStoredDb({ ...supaDb, metaUpdatedAt: fetchedVer || Date.now() });
            void updatePortalSnapshotCache(saved).catch(() => {});
          }
        }
      } catch (err) {
        recordSupabaseFallback(err instanceof Error ? err.message : String(err));
      }
    });
  };

  if (supabaseServer) {
    void backgroundReconcileServerAndSupabase();
    setInterval(() => {
      void backgroundReconcileServerAndSupabase();
    }, 60_000);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Glolight by Leo server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
