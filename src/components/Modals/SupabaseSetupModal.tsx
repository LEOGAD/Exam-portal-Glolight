import React, { useState } from 'react';
import { Check, Copy, Database, RefreshCw, X } from 'lucide-react';
import { usePortal } from '../../context/PortalContext';

export const SupabaseSetupModal: React.FC = () => {
  const {
    session,
    supabaseSetupGuide,
    dismissSupabaseSetupGuide,
    syncWithServer,
    showToast,
  } = usePortal();

  const [copied, setCopied] = useState(false);
  const [retrying, setRetrying] = useState(false);

  if (!supabaseSetupGuide || session?.role !== 'admin') return null;

  const handleCopy = () => {
    if (!supabaseSetupGuide.sqlSchema) return;
    navigator.clipboard?.writeText(supabaseSetupGuide.sqlSchema);
    setCopied(true);
    showToast('SQL script copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRetrySync = async () => {
    setRetrying(true);
    const res = await syncWithServer();
    if (res.ok && res.supabaseSaved) {
      showToast('All portal data synced to Supabase!');
    } else if (res.error) {
      showToast(`Still blocked: ${res.error}`, 'error');
    }
    setRetrying(false);
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Grant Supabase Table Permission
              </h3>
              <p className="text-xs text-slate-500">
                One quick SQL step unlocks online cloud syncing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissSupabaseSetupGuide}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 space-y-1">
          <p className="font-semibold">Error reported by Supabase:</p>
          <p className="font-mono text-[11px]">{supabaseSetupGuide.error}</p>
        </div>

        <ol className="list-decimal pl-5 text-xs text-slate-600 space-y-1">
          <li>Copy the SQL script below.</li>
          <li>
            Open your <strong>Supabase Dashboard → SQL Editor → New query</strong>, paste it, and click <strong>Run</strong>.
          </li>
          <li>
            Click <strong>Test &amp; Sync Everything Now</strong> below.
          </li>
        </ol>

        {supabaseSetupGuide.sqlSchema && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Supabase SQL Fix (`public.portal_state`)
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy SQL'}
              </button>
            </div>
            <pre className="max-h-56 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
              {supabaseSetupGuide.sqlSchema}
            </pre>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={dismissSupabaseSetupGuide}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={retrying}
            onClick={handleRetrySync}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
            {retrying ? 'Testing & Syncing...' : 'Test & Sync Everything Now'}
          </button>
        </div>
      </div>
    </div>
  );
};
