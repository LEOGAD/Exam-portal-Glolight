import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  getPublicPortalStatus,
  hydrateWithDefaults,
  initializeAdminAndDatabase,
  isStaffStillActive,
  loadPortalDatabase,
  resetAdminPasswordInDb,
  saveAdminDatabase,
  saveStaffScopedChanges,
  type StaffSyncPayload,
  updateAdminPasswordInDb,
  updateStaffOwnPasswordInDb,
  verifyAdminLogin,
  verifyStaffLogin,
} from './src/db/portalRepo.ts';
import { getOrCreateUser } from './src/db/users.ts';
import {
  type AuthRequest,
  type PortalAuthRequest,
  requireAuth,
  requirePortalAdmin,
  requirePortalAuth,
  signPortalToken,
} from './src/middleware/auth.ts';
import type { PortalDatabase } from './src/types/portal.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public non-sensitive school status for login screen
  app.get('/api/portal/public-status', async (_req, res) => {
    try {
      const status = await getPublicPortalStatus();
      res.json(status);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load portal status.',
      });
    }
  });

  // Firebase Auth linkage endpoint (Step 4.4 / 4.5)
  app.post('/api/auth/firebase-sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.user?.uid) {
        res.status(401).json({ error: 'Unauthorized: Missing user identity.' });
        return;
      }
      const userRecord = await getOrCreateUser(req.user.uid, req.user.email || '');
      res.json({ ok: true, user: userRecord });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to sync user profile.',
      });
    }
  });

  // First-time Administrator setup (atomic; locked once initialized or ADMIN_PASSWORD is set)
  app.post('/api/auth/admin/setup', async (req, res) => {
    const body = req.body as {
      username?: string;
      password?: string;
      initialDb?: Partial<PortalDatabase> | null;
    } | null;

    const username = typeof body?.username === 'string' ? body.username.trim() : 'admin';
    const password = typeof body?.password === 'string' ? body.password.trim() : '';

    if (process.env.ADMIN_PASSWORD?.trim()) {
      res.status(409).json({
        ok: false,
        error: 'Administrator credentials are already configured. Please sign in normally.',
      });
      return;
    }

    if (!username) {
      res.status(400).json({ ok: false, error: 'Please enter an Administrator username.' });
      return;
    }
    if (password.length < 4) {
      res.status(400).json({
        ok: false,
        error: 'Administrator password must be at least 4 characters.',
      });
      return;
    }

    try {
      const status = await getPublicPortalStatus();
      if (status.adminInitialized) {
        res.status(409).json({
          ok: false,
          error: 'Administrator account is already initialized. Please sign in.',
        });
        return;
      }

      const dbState = await initializeAdminAndDatabase(
        username,
        password,
        body?.initialDb || null
      );
      const token = signPortalToken({ role: 'admin', displayName: 'ADMINISTRATOR' });
      res.json({ ok: true, token, db: dbState });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Failed to initialize portal.',
      });
    }
  });

  // Administrator login
  app.post('/api/auth/admin/login', async (req, res) => {
    const body = req.body as {
      username?: string;
      password?: string;
      localDbSnapshot?: Partial<PortalDatabase> | null;
    } | null;
    const username = typeof body?.username === 'string' ? body.username : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    try {
      const result = await verifyAdminLogin(username, password);
      if (!result.ok) {
        res.status(result.needsSetup ? 409 : 401).json(result);
        return;
      }
      let dbState = await loadPortalDatabase('admin');

      // If database in Cloud SQL is freshly created without classes/students/staff and user sent a local snapshot, migrate it
      if (
        body?.localDbSnapshot &&
        (dbState.classes.length === 0 || dbState.students.length === 0) &&
        (body.localDbSnapshot.classes?.length || body.localDbSnapshot.students?.length)
      ) {
        try {
          await saveAdminDatabase(hydrateWithDefaults(body.localDbSnapshot));
          dbState = await loadPortalDatabase('admin');
        } catch (migrationErr) {
          console.warn('Local snapshot migration warning (ignorable):', migrationErr);
        }
      }

      const token = signPortalToken({ role: 'admin', displayName: 'ADMINISTRATOR' });
      res.json({ ok: true, token, db: dbState });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Administrator login failed.',
      });
    }
  });

  // Reset or Set Administrator credentials
  app.post('/api/auth/admin/reset-password', async (req, res) => {
    const body = req.body as {
      newPassword?: string;
      username?: string;
      localDbSnapshot?: Partial<PortalDatabase> | null;
    } | null;
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword.trim() : '';
    const username = typeof body?.username === 'string' ? body.username.trim() : 'admin';

    if (newPassword.length < 4) {
      res.status(400).json({
        ok: false,
        error: 'Password must be at least 4 characters.',
      });
      return;
    }

    try {
      const result = await resetAdminPasswordInDb(newPassword, username);
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }

      let dbState = await loadPortalDatabase('admin');
      if (
        body?.localDbSnapshot &&
        (dbState.classes.length === 0 || dbState.students.length === 0) &&
        (body.localDbSnapshot.classes?.length || body.localDbSnapshot.students?.length)
      ) {
        try {
          await saveAdminDatabase(hydrateWithDefaults(body.localDbSnapshot));
          dbState = await loadPortalDatabase('admin');
        } catch (migrationErr) {
          console.warn('Local snapshot migration warning on reset:', migrationErr);
        }
      }

      const token = signPortalToken({ role: 'admin', displayName: 'ADMINISTRATOR' });
      res.json({ ok: true, token, db: dbState });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Could not reset password.',
      });
    }
  });

  // Change Administrator password
  app.post('/api/auth/admin/change-password', requirePortalAdmin, async (req, res) => {
    const body = req.body as { currentPassword?: string; newPassword?: string } | null;
    const currentPassword =
      typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (newPassword.trim().length < 4) {
      res.status(400).json({
        ok: false,
        error: 'New password must be at least 4 characters.',
      });
      return;
    }

    try {
      const result = await updateAdminPasswordInDb(currentPassword, newPassword);
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Could not update password.',
      });
    }
  });

  // Staff login via Username or Staff Code + Password (no email or Google Sign-In)
  app.post('/api/auth/staff/login', async (req, res) => {
    const body = req.body as { identifier?: string; password?: string } | null;
    const identifier = typeof body?.identifier === 'string' ? body.identifier : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    try {
      const result = await verifyStaffLogin(identifier, password);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error });
        return;
      }
      const dbState = await loadPortalDatabase('staff');
      const token = signPortalToken({
        role: 'staff',
        staffId: result.staff.id,
        displayName: result.staff.fullName,
      });
      res.json({ ok: true, token, staff: result.staff, db: dbState });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Staff login failed.',
      });
    }
  });

  // Change Staff own password
  app.post('/api/auth/staff/change-password', requirePortalAuth, async (req: PortalAuthRequest, res) => {
    const authInfo = req.portalAuth!;
    if (authInfo.role !== 'staff' || !authInfo.staffId) {
      res.status(403).json({ ok: false, error: 'Staff session required.' });
      return;
    }

    const body = req.body as { currentPassword?: string; newPassword?: string } | null;
    const currentPassword =
      typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (newPassword.trim().length < 4) {
      res.status(400).json({
        ok: false,
        error: 'New password must be at least 4 characters.',
      });
      return;
    }

    try {
      const result = await updateStaffOwnPasswordInDb(
        authInfo.staffId,
        currentPassword,
        newPassword
      );
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Could not update staff password.',
      });
    }
  });

  // Authenticated portal state fetch (global sync for Admin & Staff)
  app.get('/api/portal/state', requirePortalAuth, async (req: PortalAuthRequest, res) => {
    try {
      const authInfo = req.portalAuth!;
      if (authInfo.role === 'staff') {
        if (!authInfo.staffId || !(await isStaffStillActive(authInfo.staffId))) {
          res.status(403).json({
            error: 'Staff account is inactive or no longer exists.',
          });
          return;
        }
      }
      const dbState = await loadPortalDatabase(authInfo.role);
      res.json({ ok: true, db: dbState });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load portal data.',
      });
    }
  });

  // Administrator full portal state save
  app.put('/api/portal/admin/state', requirePortalAdmin, async (req, res) => {
    const body = req.body as { db?: PortalDatabase } | null;
    const data = body?.db;
    if (!data || typeof data !== 'object' || !data.schoolInfo || !Array.isArray(data.classes)) {
      res.status(400).json({ ok: false, error: 'Invalid portal database payload.' });
      return;
    }

    try {
      const metaUpdatedAt = await saveAdminDatabase(data);
      res.json({ ok: true, metaUpdatedAt });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Failed to save portal data.',
      });
    }
  });

  // Staff-scoped score/behaviour/remark/CBT sync
  app.put('/api/portal/staff/state', requirePortalAuth, async (req: PortalAuthRequest, res) => {
    const authInfo = req.portalAuth!;
    try {
      if (authInfo.role === 'staff') {
        if (!authInfo.staffId || !(await isStaffStillActive(authInfo.staffId))) {
          res.status(403).json({
            ok: false,
            error: 'Staff account is inactive or no longer exists.',
          });
          return;
        }
      }
      const body = req.body as Partial<StaffSyncPayload> | null;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ ok: false, error: 'Invalid staff update payload.' });
        return;
      }

      await saveStaffScopedChanges({
        scoreSheets: body.scoreSheets || {},
        extraSheets: body.extraSheets || {},
        behaviours: body.behaviours || {},
        remarks: body.remarks || {},
        studentSubjectUpdates: Array.isArray(body.studentSubjectUpdates)
          ? body.studentSubjectUpdates
          : [],
        postLikes: Array.isArray(body.postLikes) ? body.postLikes : [],
        cbtAssessments: Array.isArray(body.cbtAssessments) ? body.cbtAssessments : [],
      });
      res.json({ ok: true, metaUpdatedAt: Date.now() });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Failed to save staff updates.',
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
