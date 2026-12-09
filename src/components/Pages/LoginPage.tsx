import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';

export const LoginPage: React.FC = () => {
  const {
    db,
    publicStatus,
    setupAdminAccount,
    loginAsAdmin,
    loginAsStaff,
    refreshFromServer,
  } = usePortal();

  const [mode, setMode] = useState<'admin' | 'staff'>('admin');
  const [adminUser, setAdminUser] = useState('admin');
  const [adminPwd, setAdminPwd] = useState('');
  const [adminConfirmPwd, setAdminConfirmPwd] = useState('');
  const [staffUser, setStaffUser] = useState('');
  const [staffPwd, setStaffPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const needsAdminSetup = publicStatus.loaded && !publicStatus.adminInitialized;

  const handleAdminSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (adminPwd.trim().length < 4) {
      setError('Administrator password must be at least 4 characters.');
      return;
    }
    if (adminPwd !== adminConfirmPwd) {
      setError('Administrator passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await setupAdminAccount(adminUser, adminPwd);
      if (!res.ok) {
        setError(res.error || 'Could not create Administrator account.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await loginAsAdmin(adminUser, adminPwd);
      if (!res.ok) {
        setError(res.error || 'Unable to sign in as Administrator.');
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
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 flex items-center justify-between gap-2">
              <span>{error}</span>
            </div>
          )}

          {mode === 'admin' ? (
            needsAdminSetup ? (
              <form onSubmit={handleAdminSetupSubmit} className="mt-5 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Administrator Setup
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Set your Administrator username and password to secure the portal.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Administrator Username
                  </label>
                  <input
                    type="text"
                    value={adminUser}
                    onChange={(e) => setAdminUser(e.target.value)}
                    placeholder="e.g. admin"
                    required
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Create Administrator Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type={showPwd ? 'text' : 'password'}
                      value={adminPwd}
                      onChange={(e) => setAdminPwd(e.target.value)}
                      placeholder="Minimum 4 characters"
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

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Confirm Administrator Password
                  </label>
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={adminConfirmPwd}
                    onChange={(e) => setAdminConfirmPwd(e.target.value)}
                    placeholder="Re-enter password"
                    required
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-[#20C997] py-2.5 text-sm font-semibold text-white hover:bg-[#17b083] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {submitting ? 'Setting Up Portal...' : 'Create Administrator Account & Sign In'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleAdminSubmit} className="mt-5 space-y-4">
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
                    Administrator Username or Email
                  </label>
                  <input
                    type="text"
                    value={adminUser}
                    onChange={(e) => setAdminUser(e.target.value)}
                    placeholder="Enter username or email"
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
                  Authorized school administrative access. For staff grade entry and results compilation, please use the Staff Login tab.
                </p>
              </form>
            )
          ) : (
            <form onSubmit={handleStaffSubmit} className="mt-5 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Staff Exam Computing Login
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Enter your Staff Username or Staff Code along with your password from Admin Panel → Staff to sign in from any device.
                </p>
              </div>

              {publicStatus.loaded && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
                  {publicStatus.staffCount > 0 ? (
                    <span>
                      <strong className="text-slate-900">{publicStatus.staffCount}</strong> active staff account(s) ready for sign-in.
                    </span>
                  ) : (
                    <span>
                      Staff accounts are created by your Administrator under Admin Panel → Staff.
                    </span>
                  )}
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
