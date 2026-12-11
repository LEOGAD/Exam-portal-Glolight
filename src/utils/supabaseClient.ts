import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { PortalDatabase } from '../types/portal';

const PORTAL_TABLE = 'portal_state';
const PORTAL_ROW_ID = 'main';
const VERSION_TIMEOUT_MS = 5_000;
const READ_TIMEOUT_MS = 12_000;
const WRITE_TIMEOUT_MS = 12_000;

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
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_2o4EVJU4tY1SQL-i6atAiw_YxvY3jVv';

const supabaseUrl = normalizeSupabaseUrl(
  import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL
);
const supabaseAnonKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY
).trim();

let client: SupabaseClient | null = null;

export function isSupabaseClientConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseClientConfigured()) return null;
  if (!client) {
    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return client;
}

async function withTimeout<T>(promise: PromiseLike<T>, ms: number, label: string): Promise<T> {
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

function parseNumericVersion(row: {
  updated_at?: number | string | null;
  data?: Partial<PortalDatabase> | null;
}): number {
  const rawNum =
    typeof row.updated_at === 'number'
      ? row.updated_at
      : typeof row.updated_at === 'string'
        ? Number(row.updated_at)
        : 0;
  if (Number.isFinite(rawNum) && rawNum > 0) return rawNum;
  const meta = row.data?.metaUpdatedAt;
  return typeof meta === 'number' && Number.isFinite(meta) && meta > 0 ? meta : 0;
}

export interface SupabasePortalRecord {
  exists: boolean;
  db: Partial<PortalDatabase> | null;
  updatedAt: string | null;
  updatedAtNum: number;
  error?: string;
}

let clientBackoffUntil = 0;
let clientBackoffMsg = '';

function recordClientBackoff(message: string, code?: string) {
  const isPermOrSchema =
    code === '42501' ||
    code === '42P01' ||
    code === 'PGRST205' ||
    /permission denied|does not exist|schema cache/i.test(message);
  const isTimeout = /timed out|timeout|upstream|fetch failed/i.test(message);
  clientBackoffUntil = Date.now() + (isPermOrSchema ? 25_000 : isTimeout ? 6_000 : 5_000);
  clientBackoffMsg = message;
}

function clearClientBackoff() {
  clientBackoffUntil = 0;
  clientBackoffMsg = '';
}

export async function fetchPortalVersionFromSupabase(ignoreBackoff = false): Promise<{
  ok: boolean;
  exists: boolean;
  updatedAtNum: number;
  error?: string;
} | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  if (!ignoreBackoff && Date.now() < clientBackoffUntil) {
    return { ok: false, exists: false, updatedAtNum: 0, error: clientBackoffMsg };
  }

  try {
    const { data, error } = await withTimeout(
      sb
        .from(PORTAL_TABLE)
        .select('updated_at')
        .eq('id', PORTAL_ROW_ID)
        .maybeSingle(),
      VERSION_TIMEOUT_MS,
      'Checking database version'
    );

    if (error) {
      recordClientBackoff(error.message, error.code);
      return { ok: false, exists: false, updatedAtNum: 0, error: error.message };
    }
    clearClientBackoff();
    if (!data) {
      return { ok: true, exists: false, updatedAtNum: 0 };
    }
    const num =
      typeof data.updated_at === 'number'
        ? data.updated_at
        : typeof data.updated_at === 'string'
          ? Number(data.updated_at) || 0
          : 0;
    return { ok: true, exists: true, updatedAtNum: num };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Database version check failed.';
    recordClientBackoff(msg);
    return {
      ok: false,
      exists: false,
      updatedAtNum: 0,
      error: msg,
    };
  }
}

export async function fetchPortalDbFromSupabase(
  ignoreBackoff = false
): Promise<SupabasePortalRecord | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  if (!ignoreBackoff && Date.now() < clientBackoffUntil) {
    return { exists: false, db: null, updatedAt: null, updatedAtNum: 0, error: clientBackoffMsg };
  }

  try {
    const { data, error } = await withTimeout(
      sb
        .from(PORTAL_TABLE)
        .select('data, updated_at, updated_at_iso')
        .eq('id', PORTAL_ROW_ID)
        .maybeSingle(),
      READ_TIMEOUT_MS,
      'Loading portal database'
    );

    if (error) {
      recordClientBackoff(error.message, error.code);
      return {
        exists: false,
        db: null,
        updatedAt: null,
        updatedAtNum: 0,
        error: error.message,
      };
    }

    clearClientBackoff();
    if (!data || !data.data || typeof data.data !== 'object') {
      return { exists: false, db: null, updatedAt: null, updatedAtNum: 0 };
    }

    const dbPayload = data.data as Partial<PortalDatabase>;
    const updatedAtNum = parseNumericVersion({
      updated_at: data.updated_at as number | string | null,
      data: dbPayload,
    });

    return {
      exists: true,
      db: dbPayload,
      updatedAt: (data.updated_at_iso as string) || null,
      updatedAtNum,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load database.';
    recordClientBackoff(msg);
    return {
      exists: false,
      db: null,
      updatedAt: null,
      updatedAtNum: 0,
      error: msg,
    };
  }
}

export interface SupabaseWriteResult {
  ok: boolean;
  updatedAtNum?: number;
  conflict?: boolean;
  remoteDb?: Partial<PortalDatabase> | null;
  remoteUpdatedAtNum?: number;
  error?: string;
}

export async function savePortalDbToSupabase(
  portalDb: PortalDatabase,
  expectedUpdatedAt: number,
  forcedNextVersion?: number,
  forceOverwrite = false,
  ignoreBackoff = false
): Promise<SupabaseWriteResult> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase client is not configured.' };

  const nextUpdatedAt = forcedNextVersion
    ? Math.max(forcedNextVersion, (expectedUpdatedAt || 0) + 1)
    : Math.max(Date.now(), (expectedUpdatedAt || 0) + 1);
  const payloadDb: PortalDatabase = {
    ...portalDb,
    metaUpdatedAt: nextUpdatedAt,
  };
  const updatedAtIso = new Date().toISOString();

  if (!ignoreBackoff && Date.now() < clientBackoffUntil) {
    return { ok: false, error: clientBackoffMsg || 'Database backoff active.' };
  }

  try {
    if (!forceOverwrite) {
      if (expectedUpdatedAt > 0) {
        const { data: updatedRows, error: updateErr } = await withTimeout(
          sb
            .from(PORTAL_TABLE)
            .update({
              data: payloadDb,
              updated_at: nextUpdatedAt,
              updated_at_iso: updatedAtIso,
            })
            .eq('id', PORTAL_ROW_ID)
            .eq('updated_at', expectedUpdatedAt)
            .select('updated_at'),
          WRITE_TIMEOUT_MS,
          'Updating portal database'
        );

        if (updateErr) {
          recordClientBackoff(updateErr.message, updateErr.code);
          return { ok: false, error: updateErr.message };
        }

        if (Array.isArray(updatedRows) && updatedRows.length > 0) {
          clearClientBackoff();
          return { ok: true, updatedAtNum: nextUpdatedAt };
        }
      }

      const existing = await fetchPortalDbFromSupabase();
      if (existing?.error) {
        return { ok: false, error: existing.error };
      }
      if (existing?.exists && existing.db && existing.updatedAtNum > 0) {
        return {
          ok: false,
          conflict: true,
          remoteDb: existing.db,
          remoteUpdatedAtNum: existing.updatedAtNum,
        };
      }
    }

    const { error: upsertErr } = await withTimeout(
      sb.from(PORTAL_TABLE).upsert(
        {
          id: PORTAL_ROW_ID,
          data: payloadDb,
          updated_at: nextUpdatedAt,
          updated_at_iso: updatedAtIso,
        },
        { onConflict: 'id' }
      ),
      WRITE_TIMEOUT_MS,
      'Writing portal database'
    );

    if (upsertErr) {
      recordClientBackoff(upsertErr.message, upsertErr.code);
      return { ok: false, error: upsertErr.message };
    }
    clearClientBackoff();
    return { ok: true, updatedAtNum: nextUpdatedAt };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to save to Supabase.';
    recordClientBackoff(msg);
    return {
      ok: false,
      error: msg,
    };
  }
}

export async function upsertPortalDbToSupabase(
  portalDb: PortalDatabase
): Promise<SupabaseWriteResult> {
  return savePortalDbToSupabase(portalDb, 0, undefined, true);
}

let syncChannel: RealtimeChannel | null = null;
let syncChannelSubscribed = false;
let pendingBroadcastVer = 0;

export async function broadcastPortalSync(updatedAtNum: number): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb || !updatedAtNum) return;
  try {
    if (syncChannel && syncChannelSubscribed) {
      await syncChannel.send({
        type: 'broadcast',
        event: 'db_sync',
        payload: { ver: updatedAtNum },
      });
      return;
    }
    pendingBroadcastVer = Math.max(pendingBroadcastVer, updatedAtNum);
  } catch {
    // Broadcast is best-effort; version polling remains active as guarantee
  }
}

export function subscribePortalDbChanges(
  onRemoteUpdate: (remoteDb: Partial<PortalDatabase>, remoteUpdatedAtNum: number) => void,
  onRemoteSignal?: (remoteUpdatedAtNum: number) => void
): () => void {
  const sb = getSupabaseClient();
  if (!sb) return () => {};

  const channel: RealtimeChannel = sb
    .channel('portal_state_global_sync', {
      config: { broadcast: { self: false } },
    })
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: PORTAL_TABLE,
        filter: `id=eq.${PORTAL_ROW_ID}`,
      },
      (payload) => {
        const nextRow = payload.new as {
          data?: Partial<PortalDatabase>;
          updated_at?: number | string | null;
        } | null;
        if (nextRow?.data && typeof nextRow.data === 'object') {
          const ver = parseNumericVersion(nextRow);
          onRemoteUpdate(nextRow.data, ver);
        } else if (nextRow) {
          const ver = parseNumericVersion(nextRow);
          if (ver > 0) onRemoteSignal?.(ver);
        }
      }
    )
    .on('broadcast', { event: 'db_sync' }, (msg) => {
      const ver = Number((msg.payload as { ver?: number } | undefined)?.ver || 0);
      if (ver > 0) {
        onRemoteSignal?.(ver);
      }
    })
    .subscribe((status) => {
      syncChannelSubscribed = status === 'SUBSCRIBED';
      if (syncChannelSubscribed && pendingBroadcastVer > 0) {
        const verToSend = pendingBroadcastVer;
        pendingBroadcastVer = 0;
        void channel.send({
          type: 'broadcast',
          event: 'db_sync',
          payload: { ver: verToSend },
        });
      }
    });

  syncChannel = channel;

  return () => {
    if (syncChannel === channel) {
      syncChannel = null;
      syncChannelSubscribed = false;
    }
    void sb.removeChannel(channel);
  };
}
