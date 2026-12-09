import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { PortalDatabase } from '../types/portal';

const PORTAL_TABLE = 'portal_state';
const PORTAL_ROW_ID = 'main';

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

export interface SupabasePortalRecord {
  exists: boolean;
  db: Partial<PortalDatabase> | null;
  updatedAt: string | null;
}

export async function fetchPortalDbFromSupabase(): Promise<SupabasePortalRecord | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;

  try {
    const { data, error } = await sb
      .from(PORTAL_TABLE)
      .select('data, updated_at_iso')
      .eq('id', PORTAL_ROW_ID)
      .maybeSingle();

    if (error) {
      return null;
    }

    if (!data || !data.data || typeof data.data !== 'object') {
      return { exists: false, db: null, updatedAt: null };
    }

    return {
      exists: true,
      db: data.data as Partial<PortalDatabase>,
      updatedAt: (data.updated_at_iso as string) || null,
    };
  } catch {
    return null;
  }
}

export interface SupabaseWriteResult {
  ok: boolean;
  error?: string;
}

export async function upsertPortalDbToSupabase(
  portalDb: PortalDatabase
): Promise<SupabaseWriteResult> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Supabase client is not configured.' };

  try {
    const { error } = await sb.from(PORTAL_TABLE).upsert(
      {
        id: PORTAL_ROW_ID,
        data: portalDb,
        updated_at: portalDb.metaUpdatedAt || Date.now(),
        updated_at_iso: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save to Supabase.',
    };
  }
}

export function subscribePortalDbChanges(
  onRemoteUpdate: (remoteDb: Partial<PortalDatabase>) => void
): () => void {
  const sb = getSupabaseClient();
  if (!sb) return () => {};

  const channel: RealtimeChannel = sb
    .channel('portal_state_global_sync')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: PORTAL_TABLE,
        filter: `id=eq.${PORTAL_ROW_ID}`,
      },
      (payload) => {
        const nextRow = payload.new as { data?: Partial<PortalDatabase> } | null;
        if (nextRow?.data && typeof nextRow.data === 'object') {
          onRemoteUpdate(nextRow.data);
        }
      }
    )
    .subscribe();

  return () => {
    void sb.removeChannel(channel);
  };
}
