import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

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

const SUPABASE_URL = normalizeSupabaseUrl(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
);
const SUPABASE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  ''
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
    if (!fs.existsSync(DB_FILE)) return null;
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    if (!raw.trim()) return null;
    const parsed = JSON.parse(raw) as StoredPayload;
    if (parsed && parsed.db && typeof parsed.db === 'object') {
      return {
        ...parsed,
        updatedAtNum: getNumericVersion(parsed),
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
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
  return payload;
}

async function readSupabaseDb(): Promise<StoredPayload | null> {
  if (!supabaseServer) return null;
  const { data, error } = await supabaseServer
    .from(PORTAL_TABLE)
    .select('data, updated_at, updated_at_iso')
    .eq('id', PORTAL_ROW_ID)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  if (!data || !data.data || typeof data.data !== 'object') {
    return null;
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
}

async function readSupabaseVersion(): Promise<{ exists: boolean; updatedAtNum: number } | null> {
  if (!supabaseServer) return null;
  const { data, error } = await supabaseServer
    .from(PORTAL_TABLE)
    .select('updated_at')
    .eq('id', PORTAL_ROW_ID)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  if (!data) {
    return { exists: false, updatedAtNum: 0 };
  }
  const updatedAtNum =
    typeof data.updated_at === 'number'
      ? data.updated_at
      : typeof data.updated_at === 'string'
        ? Number(data.updated_at) || 0
        : 0;
  return { exists: true, updatedAtNum };
}

type ServerWriteResult =
  | { ok: true; payload: StoredPayload }
  | { ok: false; conflict: true; remoteDb: Record<string, unknown>; remoteUpdatedAtNum: number };

async function writeSupabaseDb(
  db: Record<string, unknown>,
  expectedUpdatedAt?: number
): Promise<ServerWriteResult> {
  if (!supabaseServer) {
    return { ok: true, payload: writeStoredDb(db) };
  }
  const updatedAtIso = new Date().toISOString();
  const clientMeta =
    typeof db.metaUpdatedAt === 'number' && Number.isFinite(db.metaUpdatedAt)
      ? db.metaUpdatedAt
      : 0;
  const updatedAtNum = Math.max(Date.now(), clientMeta, (expectedUpdatedAt || 0) + 1);
  const stampedDb: Record<string, unknown> = {
    ...db,
    metaUpdatedAt: updatedAtNum,
  };

  if (typeof expectedUpdatedAt === 'number') {
    if (expectedUpdatedAt > 0) {
      const { data: updatedRows, error: updateErr } = await supabaseServer
        .from(PORTAL_TABLE)
        .update({
          data: stampedDb,
          updated_at: updatedAtNum,
          updated_at_iso: updatedAtIso,
        })
        .eq('id', PORTAL_ROW_ID)
        .eq('updated_at', expectedUpdatedAt)
        .select('updated_at');

      if (updateErr) {
        throw new Error(updateErr.message);
      }

      if (Array.isArray(updatedRows) && updatedRows.length > 0) {
        return {
          ok: true,
          payload: { updatedAt: updatedAtIso, updatedAtNum, db: stampedDb },
        };
      }

      const latest = await readSupabaseDb();
      if (latest) {
        return {
          ok: false,
          conflict: true,
          remoteDb: latest.db,
          remoteUpdatedAtNum: latest.updatedAtNum || 0,
        };
      }
    } else {
      const ver = await readSupabaseVersion();
      if (ver?.exists && ver.updatedAtNum > 0) {
        const latest = await readSupabaseDb();
        if (latest) {
          return {
            ok: false,
            conflict: true,
            remoteDb: latest.db,
            remoteUpdatedAtNum: latest.updatedAtNum || 0,
          };
        }
      }
    }
  }

  const { error } = await supabaseServer.from(PORTAL_TABLE).upsert(
    {
      id: PORTAL_ROW_ID,
      data: stampedDb,
      updated_at: updatedAtNum,
      updated_at_iso: updatedAtIso,
    },
    { onConflict: 'id' }
  );
  if (error) {
    throw new Error(error.message);
  }
  return { ok: true, payload: { updatedAt: updatedAtIso, updatedAtNum, db: stampedDb } };
}

function mergeEntityListsServer(
  localArr: unknown,
  remoteArr: unknown
): Record<string, unknown>[] {
  const localList = Array.isArray(localArr) ? (localArr as Record<string, unknown>[]) : [];
  const remoteList = Array.isArray(remoteArr) ? (remoteArr as Record<string, unknown>[]) : [];
  const map = new Map<string, Record<string, unknown>>();
  for (const item of remoteList) {
    if (item && typeof item.id === 'string') {
      map.set(item.id, item);
    }
  }
  for (const item of localList) {
    if (item && typeof item.id === 'string') {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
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
            ? l.status === 'Not Submitted'
              ? 'Submitted'
              : l.status
            : l.status || r.status,
        scores: { ...rScores, ...lScores },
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
  merged.generatedResults = mergeRecordMapServer(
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
      const { data, error } = await supabaseServer
        .from(PORTAL_TABLE)
        .select('id, data, updated_at, updated_at_iso')
        .eq('id', PORTAL_ROW_ID)
        .maybeSingle();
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
    const body = req.body as { db?: Record<string, unknown>; expectedUpdatedAt?: number } | null;
    const db = body?.db;
    const expectedUpdatedAt =
      typeof body?.expectedUpdatedAt === 'number' && Number.isFinite(body.expectedUpdatedAt)
        ? body.expectedUpdatedAt
        : undefined;
    if (!db || typeof db !== 'object' || !db.schoolInfo || !Array.isArray(db.classes)) {
      res.status(400).json({ ok: false, error: 'Invalid portal database payload.' });
      return;
    }
    try {
      const writeResult = supabaseServer
        ? await writeSupabaseDb(db, expectedUpdatedAt)
        : ({ ok: true, payload: writeStoredDb(db) } as const);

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
      if (supabaseServer) {
        try {
          writeStoredDb(saved.db);
        } catch {
          // Local backup mirror is best-effort only
        }
      }
      res.json({
        ok: true,
        updatedAt: saved.updatedAt,
        updatedAtNum: saved.updatedAtNum || 0,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to persist portal database.',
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
      let writeResult = supabaseServer
        ? await writeSupabaseDb(db, expectedUpdatedAt)
        : ({ ok: true, payload: writeStoredDb(db) } as const);

      if (!writeResult.ok && supabaseServer) {
        const merged = mergeBeaconDb(db, writeResult.remoteDb);
        writeResult = await writeSupabaseDb(merged, writeResult.remoteUpdatedAtNum);
        if (!writeResult.ok) {
          const reMerged = mergeBeaconDb(db, writeResult.remoteDb);
          writeResult = await writeSupabaseDb(reMerged);
        }
      }

      if (writeResult.ok) {
        void updatePortalSnapshotCache(writeResult.payload).catch(() => {});
        if (supabaseServer) {
          try {
            writeStoredDb(writeResult.payload.db);
          } catch {
            // Local backup mirror is best-effort only
          }
        }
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Glolight by Leo server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
