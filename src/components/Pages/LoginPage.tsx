import React, { useEffect, useState } from 'react';
import {
  Cloud,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { PortalDatabase } from '../../types/portal';

export const LoginPage: React.FC = () => {
  const {
    db,
    firebaseUser,
    cloudAuthorized,
    cloudSyncing,
    cloudError,
    connectCloudDatabase,
    disconnectCloudDatabase,
    loginAsAdmin,
    loginAsStaff,
    refreshFromServer,
    pendingInviteStaff,
    importDatabase,
    showToast,
  } = usePortal();
  const [mode, setMode] = useState<'admin' | 'staff'>(pendingInviteStaff ? 'staff' : 'admin');
  const [adminUser, setAdminUser] = useState('');
  const [adminPwd, setAdminPwd] = useState('');
  const [staffUser, setStaffUser] = useState(pendingInviteStaff?.username || '');
  const [staffPwd, setStaffPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [connectingCloud, setConnectingCloud] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (pendingInviteStaff) {
      setMode('staff');
      setStaffUser(pendingInviteStaff.username);
      setError('');
    }
  }, [pendingInviteStaff]);

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await loginAsAdmin(adminUser, adminPwd);
      if (!res.ok) {
        setError(res.error || 'Invalid Administrator credentials.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await loginAsStaff(staffUser, staffPwd);
      if (!res.ok) {
        setError(res.error || 'Unable to sign in.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const activeStaffCount = db.staff.filter(
    (s) => (s.mode || 'Active').toLowerCase() === 'active'
  ).length;

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex flex-col justify-center items-center p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Left Brand Panel */}
        <div className="md:col-span-5 bg-[#0B0F17] p-8 text-white flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              {db.schoolInfo.logoUrl ? (
                <img
                  src={db.schoolInfo.logoUrl}
                  alt={db.schoolInfo.name}
                  className="h-10 w-10 rounded-lg bg-white object-contain p-0.5"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#2DD4BF]/15 text-[#2DD4BF]">
                  <GraduationCap className="h-6 w-6" />
                </div>
              )}
              <div className="flex items-baseline gap-1.5">
                <span className="font-display text-xl font-extrabold tracking-[0.14em] text-[#2DD4BF]">
                  GLOLIGHT
                </span>
                <span className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
                  by Leo
                </span>
              </div>
            </div>

            <h1 className="mt-8 font-display text-2xl font-bold leading-snug text-white">
              {db.schoolInfo.name}
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              {db.schoolInfo.address}
            </p>
          </div>

          <div className="mt-10 space-y-3 border-t border-slate-800 pt-6 text-xs text-slate-300">
            <p className="font-semibold text-white">Active Academic Cycle</p>
            <p className="font-mono text-[#2DD4BF] tabular-nums">
              {db.schoolInfo.activeSession} · {db.schoolInfo.activeTerm}
            </p>
            <p className="text-slate-400">
              Glolight by Leo — Exam Computation, Broadsheet Assembly &amp; Staff Result Entry Portal.
            </p>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="md:col-span-7 p-8">
          <div className="flex items-center gap-2 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('admin');
                setError('');
              }}
              className={`flex-1 flex items-center justify-center gap-2 rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'admin'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="h-4 w-4 text-teal-600" />
              Administrator Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('staff');
                setError('');
                void refreshFromServer();
              }}
              className={`flex-1 flex items-center justify-center gap-2 rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'staff'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="h-4 w-4 text-teal-600" />
              Staff Login
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {mode === 'admin' ? (
            <form onSubmit={handleAdminSubmit} className="mt-5 space-y-4">
              {/* Admin Cloud Database Sync Bar */}
              <div
                className={`rounded-xl border p-3.5 text-xs ${
                  cloudAuthorized
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                    : cloudError
                      ? 'border-rose-200 bg-rose-50 text-rose-900'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Cloud
                      className={`h-4 w-4 shrink-0 ${
                        cloudAuthorized
                          ? 'text-emerald-600'
                          : cloudError
                            ? 'text-rose-600'
                            : 'text-teal-600'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="font-semibold truncate">
                        {cloudAuthorized
                          ? `Cloud Database Connected (${firebaseUser?.email})`
                          : 'Admin Cloud Database Sync'}
                      </p>
                      <p className="text-[11px] opacity-80 truncate">
                        {cloudAuthorized
                          ? cloudSyncing
                            ? 'Syncing records with Cloud Firestore...'
                            : 'Live school data is saved automatically to Cloud Firestore.'
                          : 'Sign in with your Admin Google account to sync across devices.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {cloudAuthorized ? (
                      <>
                        <button
                          type="button"
                          disabled={syncing || cloudSyncing}
                          onClick={async () => {
                            setSyncing(true);
                            await refreshFromServer();
                            setSyncing(false);
                            showToast('Synced latest records from Cloud Database', 'info');
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                        >
                          <RefreshCw className={`h-3 w-3 ${syncing || cloudSyncing ? 'animate-spin' : ''}`} />
                          Sync
                        </button>
                        <button
                          type="button"
                          onClick={() => void disconnectCloudDatabase()}
                          title="Disconnect Google account"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <LogOut className="h-3 w-3" />
                          Switch
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={connectingCloud}
                        onClick={async () => {
                          setConnectingCloud(true);
                          await connectCloudDatabase();
                          setConnectingCloud(false);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                      >
                        <Cloud className="h-3.5 w-3.5 text-[#2DD4BF]" />
                        {connectingCloud ? 'Connecting...' : 'Sign in with Google'}
                      </button>
                    )}
                  </div>
                </div>

                {cloudError && (
                  <div className="mt-2 rounded-md border border-rose-200 bg-white/80 px-2.5 py-1.5 text-[11px] text-rose-700 space-y-1">
                    <p>{cloudError}</p>
                    {firebaseUser && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <span className="font-mono text-[10px] text-slate-600">
                          UID: {firebaseUser.uid}
                        </span>
                        <button
                          type="button"
                          onClick={() => void disconnectCloudDatabase()}
                          className="text-[11px] font-semibold text-rose-700 underline cursor-pointer"
                        >
                          Try Another Google Account
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Administrator Access
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Sign in to manage students, parents, staff credentials, classes, subjects, and result generation.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Administrator Username / Email
                </label>
                <input
                  type="text"
                  value={adminUser}
                  onChange={(e) => setAdminUser(e.target.value)}
                  placeholder="Enter administrator username"
                  required
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Administrator Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={adminPwd}
                    onChange={(e) => setAdminPwd(e.target.value)}
                    placeholder="Enter administrator password"
                    required
                    className="w-full rounded-lg border border-slate-200 pl-9 pr-10 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#20C997] py-2.5 text-sm font-semibold text-white hover:bg-[#17b083] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Signing In...' : 'Sign In as Administrator'}
              </button>

              <p className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                Use your Administrator username and password. You can update the password anytime from the Dashboard via Change Password.
              </p>
            </form>
          ) : (
            <form onSubmit={handleStaffSubmit} className="mt-5 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Staff Exam Computing Login
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Enter your Staff Username or Staff Code along with the password issued in Admin Panel → Staff to input or edit scores.
                </p>
              </div>

              {pendingInviteStaff && (
                <div className="rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs text-teal-800">
                  Staff account loaded for <strong>{pendingInviteStaff.fullName}</strong>. Enter your Staff Password below to sign in.
                </div>
              )}

              {db.staff.length === 0 ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 space-y-2.5 text-xs text-amber-900">
                  <p>
                    No staff accounts are synced to this browser yet. Ask the Administrator to log in on this portal link once, open your <strong>Staff Portal Link</strong> from Admin Panel → Staff, or click Sync from Server below:
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={async () => {
                        setSyncing(true);
                        await refreshFromServer();
                        setSyncing(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                    >
                      <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
                      {syncing ? 'Checking Server...' : 'Sync from Server'}
                    </button>

                    <label className="inline-flex items-center gap-1.5 rounded-md border border-teal-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer">
                      <Upload className="h-3 w-3" />
                      Load Portal Backup (.json)
                      <input
                        type="file"
                        accept=".json,application/json"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            try {
                              const parsed = JSON.parse(String(reader.result)) as PortalDatabase;
                              if (parsed && parsed.schoolInfo && Array.isArray(parsed.classes)) {
                                importDatabase(parsed);
                                setError('');
                              } else {
                                setError('Invalid portal backup file.');
                              }
                            } catch {
                              setError('Could not read backup JSON file.');
                            }
                          };
                          reader.readAsText(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-800">
                  <span>
                    <strong>{activeStaffCount}</strong> active staff account(s) ready for login.
                  </span>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={async () => {
                      setSyncing(true);
                      await refreshFromServer();
                      setSyncing(false);
                      showToast('Checked server for latest staff accounts', 'info');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                  >
                    <RefreshCw className={`h-3 w-3 ${syncing ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Staff Username or Staff Code
                </label>
                <input
                  type="text"
                  value={staffUser}
                  onChange={(e) => setStaffUser(e.target.value)}
                  placeholder="e.g. alex or STF/001"
                  required
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Staff Password
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={staffPwd}
                    onChange={(e) => setStaffPwd(e.target.value)}
                    placeholder="Enter your staff password"
                    required
                    className="w-full rounded-lg border border-slate-200 pl-9 pr-10 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#20C997] py-2.5 text-sm font-semibold text-white hover:bg-[#17b083] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Signing In...' : 'Sign In to Staff Workspace'}
              </button>

              <p className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                Staff usernames, staff codes, and passwords are managed by the School Administrator under Admin Panel → Staff.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
