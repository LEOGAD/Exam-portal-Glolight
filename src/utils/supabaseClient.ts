import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { PortalDatabase } from '../types/portal';

const PORTAL_TABLE = 'portal_state';
const PORTAL_ROW_ID = 'main';
const VERSION_TIMEOUT_MS = 15_000;
const READ_TIMEOUT_MS = 30_000;
const WRITE_TIMEOUT_MS = 45_000;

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

const supabaseUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL || '');
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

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

export async function fetchPortalVersionFromSupabase(): Promise<{
  ok: boolean;
  exists: boolean;
  updatedAtNum: number;
  error?: string;
} | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;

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
      return { ok: false, exists: false, updatedAtNum: 0, error: error.message };
    }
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
    return {
      ok: false,
      exists: false,
      updatedAtNum: 0,
      error: err instanceof Error ? err.message : 'Database version check failed.',
    };
  }
}

export async function fetchPortalDbFromSupabase(): Promise<SupabasePortalRecord | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;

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
      return {
        exists: false,
        db: null,
        updatedAt: null,
        updatedAtNum: 0,
        error: error.message,
      };
    }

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
    return {
      exists: false,
      db: null,
      updatedAt: null,
      updatedAtNum: 0,
      error: err instanceof Error ? err.message : 'Failed to load database.',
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
  forcedNextVersion?: number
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

  try {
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
        'Saving portal database'
      );

      if (updateErr) {
        return { ok: false, error: updateErr.message };
      }

      if (Array.isArray(updatedRows) && updatedRows.length > 0) {
        return { ok: true, updatedAtNum: nextUpdatedAt };
      }

      // 0 rows matched: either another teacher/tab updated the row concurrently, or row doesn't exist yet
      const latest = await fetchPortalDbFromSupabase();
      if (latest?.error) {
        return { ok: false, error: latest.error };
      }
      if (latest?.exists && latest.db) {
        return {
          ok: false,
          conflict: true,
          remoteDb: latest.db,
          remoteUpdatedAtNum: latest.updatedAtNum,
        };
      }
    } else {
      // Fresh client without a known server version: check before inserting so we never blindly overwrite existing school data
      const verCheck = await fetchPortalVersionFromSupabase();
      if (verCheck && !verCheck.ok && verCheck.error) {
        return { ok: false, error: verCheck.error };
      }
      if (verCheck?.ok && verCheck.exists && verCheck.updatedAtNum > 0) {
        const latest = await fetchPortalDbFromSupabase();
        if (latest?.error) {
          return { ok: false, error: latest.error };
        }
        if (latest?.exists && latest.db) {
          return {
            ok: false,
            conflict: true,
            remoteDb: latest.db,
            remoteUpdatedAtNum: latest.updatedAtNum,
          };
        }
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
      return { ok: false, error: upsertErr.message };
    }
    return { ok: true, updatedAtNum: nextUpdatedAt };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save to Supabase.',
    };
  }
}

export async function upsertPortalDbToSupabase(
  portalDb: PortalDatabase
): Promise<SupabaseWriteResult> {
  return savePortalDbToSupabase(portalDb, 0);
}

let syncChannel: RealtimeChannel | null = null;
let syncChannelSubscribed = false;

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
    const tempChannel = sb.channel('portal_state_global_sync');
    tempChannel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        void tempChannel
          .send({
            type: 'broadcast',
            event: 'db_sync',
            payload: { ver: updatedAtNum },
          })
          .finally(() => {
            setTimeout(() => {
              void sb.removeChannel(tempChannel);
            }, 300);
          });
      }
    });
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
