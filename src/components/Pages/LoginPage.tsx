import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, GraduationCap, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { usePortal } from '../../context/PortalContext';

export const LoginPage: React.FC = () => {
  const {
    db,
    loginAsAdmin,
    loginAsStaff,
    refreshFromServer,
    pendingInviteStaff,
  } = usePortal();

  const [mode, setMode] = useState<'admin' | 'staff'>(pendingInviteStaff ? 'staff' : 'admin');
  const [adminUser, setAdminUser] = useState('');
  const [adminPwd, setAdminPwd] = useState('');
  const [staffUser, setStaffUser] = useState(pendingInviteStaff?.username || '');
  const [staffPwd, setStaffPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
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

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/80 shadow-xl overflow-hidden p-6 sm:p-8 space-y-6">
        {/* School Header */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 shadow-xs">
            {db.schoolInfo.logoUrl ? (
              <img
                src={db.schoolInfo.logoUrl}
                alt={db.schoolInfo.name}
                className="h-12 w-12 rounded-xl object-contain"
              />
            ) : (
              <GraduationCap className="h-7 w-7" />
            )}
          </div>
          <div>
            <h1 className="font-display text-lg font-bold text-slate-900">
              {db.schoolInfo.name}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Exam &amp; Result Portal ({db.schoolInfo.activeSession} · {db.schoolInfo.activeTerm})
            </p>
          </div>
        </div>

        {/* Role Switcher Tabs */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('admin');
              setError('');
            }}
            className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-semibold transition-all cursor-pointer ${
              mode === 'admin'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="h-4 w-4 text-teal-600" />
            Administrator
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('staff');
              setError('');
              void refreshFromServer();
            }}
            className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-semibold transition-all cursor-pointer ${
              mode === 'staff'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="h-4 w-4 text-teal-600" />
            Staff Portal
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 animate-fadeIn">
            {error}
          </div>
        )}

        {mode === 'admin' ? (
          <form onSubmit={handleAdminSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                Administrator Username
              </label>
              <input
                type="text"
                value={adminUser}
                onChange={(e) => setAdminUser(e.target.value)}
                placeholder="Enter admin username"
                required
                className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                Administrator Password
              </label>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={adminPwd}
                  onChange={(e) => setAdminPwd(e.target.value)}
                  placeholder="Enter admin password"
                  required
                  className="w-full rounded-xl border border-slate-200 pl-3.5 pr-10 py-3 text-sm font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((s) => !s)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#20C997] py-3 text-sm font-bold text-white hover:bg-[#17b083] disabled:opacity-60 transition-colors shadow-sm cursor-pointer"
            >
              {submitting ? 'Signing In...' : 'Sign In as Administrator'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleStaffSubmit} className="space-y-4">
            {pendingInviteStaff && (
              <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs text-teal-800">
                Signing in as <strong>{pendingInviteStaff.fullName}</strong>. Enter your staff password below.
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                Staff Username / Name / Code
              </label>
              <input
                type="text"
                value={staffUser}
                onChange={(e) => setStaffUser(e.target.value)}
                placeholder="e.g. alex or STF/001"
                required
                className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                Staff Password
              </label>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={staffPwd}
                  onChange={(e) => setStaffPwd(e.target.value)}
                  placeholder="Enter staff password"
                  required
                  className="w-full rounded-xl border border-slate-200 pl-3.5 pr-10 py-3 text-sm font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((s) => !s)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#20C997] py-3 text-sm font-bold text-white hover:bg-[#17b083] disabled:opacity-60 transition-colors shadow-sm cursor-pointer"
            >
              {submitting ? 'Signing In...' : 'Sign In to Staff Portal'}
            </button>
          </form>
        )}

        <div className="text-center pt-2">
          <p className="text-[11px] text-slate-400">
            Glolight by Leo · Secure Exam Computation &amp; Result Portal
          </p>
        </div>
      </div>
    </div>
  );
};
