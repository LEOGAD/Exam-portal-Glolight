import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, '.data');
const DB_FILE = path.join(DATA_DIR, 'portal-db.json');

interface StoredPayload {
  updatedAt: string;
  db: Record<string, unknown>;
}

function readStoredDb(): StoredPayload | null {
  try {
    if (!fs.existsSync(DB_FILE)) return null;
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    if (!raw.trim()) return null;
    const parsed = JSON.parse(raw) as StoredPayload;
    if (parsed && parsed.db && typeof parsed.db === 'object') {
      return parsed;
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
  const payload: StoredPayload = {
    updatedAt: new Date().toISOString(),
    db,
  };
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
  return payload;
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/portal-db', (_req, res) => {
    const stored = readStoredDb();
    if (!stored) {
      res.json({ exists: false, db: null, updatedAt: null });
      return;
    }
    res.json({
      exists: true,
      db: stored.db,
      updatedAt: stored.updatedAt,
    });
  });

  app.put('/api/portal-db', (req, res) => {
    const body = req.body as { db?: Record<string, unknown> } | null;
    const db = body?.db;
    if (!db || typeof db !== 'object' || !db.schoolInfo || !Array.isArray(db.classes)) {
      res.status(400).json({ ok: false, error: 'Invalid portal database payload.' });
      return;
    }
    try {
      const saved = writeStoredDb(db);
      res.json({ ok: true, updatedAt: saved.updatedAt });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to persist portal database.',
      });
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
