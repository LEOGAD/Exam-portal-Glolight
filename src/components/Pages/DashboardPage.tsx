import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  GraduationCap,
  KeyRound,
  MailCheck,
  MessageSquare,
  MonitorCheck,
  RefreshCw,
  Smartphone,
  UsersRound,
  X,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { TermName } from '../../types/portal';
import { computeClassResults } from '../../utils/examEngine';

export const DashboardPage: React.FC = () => {
  const {
    db,
    session,
    currentStaff,
    setActivePage,
    changeAdminPassword,
    switchSessionTerm,
    updateStaffPassword,
    syncWithServer,
    showToast,
  } = usePortal();

  const isAdmin = session?.role === 'admin';
  const [syncingAll, setSyncingAll] = useState(false);

  const handleSyncEverything = async () => {
    if (syncingAll) return;
    setSyncingAll(true);
    const res = await syncWithServer();
    if (res.ok && res.supabaseSaved) {
      showToast('All portal data synced to online database');
    } else if (res.ok && res.error) {
      showToast(`Saved locally; online sync error: ${res.error}`, 'error');
    } else if (res.ok && !res.supabaseConfigured) {
      showToast('Synced to server storage; add Supabase secrets in Settings for cloud sync', 'info');
    } else {
      showToast(res.error || 'Could not reach online database', 'error');
    }
    setSyncingAll(false);
  };

  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdError, setPwdError] = useState('');

  const [termModalOpen, setTermModalOpen] = useState(false);
  const [selSession, setSelSession] = useState(db.schoolInfo.activeSession);
  const [selTerm, setSelTerm] = useState<TermName>(db.schoolInfo.activeTerm);

  const staffClasses = useMemo(() => {
    if (isAdmin) return db.classes;
    if (!currentStaff) return [];
    return db.classes.filter(
      (c) =>
        db.classTeacherAllocations.some((ct) => ct.classId === c.id && ct.staffId === currentStaff.id) ||
        db.subjectAllocations.some((sa) => sa.classId === c.id && sa.staffId === currentStaff.id)
    );
  }, [db.classes, db.classTeacherAllocations, db.subjectAllocations, isAdmin, currentStaff]);

  const activeStudentsCount = useMemo(() => {
    if (isAdmin) return db.students.filter((s) => s.mode === 'Active').length;
    const staffClassIds = staffClasses.map((c) => c.id);
    return db.students.filter(
      (s) => s.mode === 'Active' && staffClassIds.includes(s.classId)
    ).length;
  }, [db.students, staffClasses, isAdmin]);

  const generatedCount = staffClasses.filter(
    (c) =>
      computeClassResults(db, db.schoolInfo.activeSession, db.schoolInfo.activeTerm, c.id)
        ?.isGenerated
  ).length;

  const resultStatusText =
    staffClasses.length === 0
      ? 'NO ASSIGNMENTS'
      : generatedCount === 0
        ? 'NOT READY'
        : generatedCount === staffClasses.length
          ? 'READY'
          : `${generatedCount}/${staffClasses.length} READY`;

  const staffAllocations = currentStaff
    ? db.subjectAllocations.filter((a) => a.staffId === currentStaff.id)
    : [];

  const handlePasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError('');
    if (newPwd !== confirmPwd) {
      setPwdError('New passwords do not match.');
      return;
    }
    if (isAdmin) {
      const res = changeAdminPassword(curPwd, newPwd);
      if (!res.ok) {
        setPwdError(res.error || 'Could not update password');
        return;
      }
      setPwdModalOpen(false);
      setCurPwd('');
      setNewPwd('');
      setConfirmPwd('');
    } else if (currentStaff) {
      if (curPwd !== currentStaff.password) {
        setPwdError('Current password is incorrect.');
        return;
      }
      if (newPwd.trim().length < 4) {
        setPwdError('Password must be at least 4 characters.');
        return;
      }
      updateStaffPassword(currentStaff.id, newPwd.trim());
      setPwdModalOpen(false);
      setCurPwd('');
      setNewPwd('');
      setConfirmPwd('');
    }
  };

  const exportStaffBackupJson = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `staff-portal-backup-${currentStaff?.staffCode || 'user'}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-3.5">
          {db.schoolInfo.logoUrl && (
            <img
              src={db.schoolInfo.logoUrl}
              alt={db.schoolInfo.name}
              className="h-12 w-12 rounded-lg border border-slate-200 bg-white object-contain p-1 shrink-0"
            />
          )}
          <div>
            {!isAdmin && currentStaff ? (
              <div className="space-y-0.5">
                <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-800">
                  You are welcome, <span className="text-teal-700">{currentStaff.fullName}</span>, good to see you again!
                </h1>
                <p className="text-xs font-medium text-slate-500">
                  {db.schoolInfo.name} · Staff Portal
                </p>
              </div>
            ) : (
              <>
                <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-800">
                  {db.schoolInfo.name}
                </h1>
                <p className="mt-1 text-xs font-medium tracking-wide text-slate-500">
                  {db.schoolInfo.address}
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={syncingAll}
            onClick={handleSyncEverything}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
            {syncingAll ? 'Syncing...' : 'Sync Everything Online'}
          </button>

          <button
            type="button"
            onClick={() => {
              setPwdError('');
              setPwdModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-blue-500 bg-white px-4 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Change Password
          </button>

          <button
            type="button"
            onClick={() => isAdmin && setTermModalOpen(true)}
            title={isAdmin ? 'Click to switch active session or term' : 'Active academic term'}
            className={`inline-flex items-center rounded-md bg-[#48C9B0] px-4 py-2 text-xs font-semibold text-white shadow-sm whitespace-nowrap shrink-0 tabular-nums ${
              isAdmin ? 'hover:bg-[#38b89f] cursor-pointer' : 'cursor-default'
            }`}
          >
            {db.schoolInfo.activeSession} {db.schoolInfo.activeTerm}
          </button>
        </div>
      </div>

      {/* 4 Active KPI Status Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => setActivePage(isAdmin ? 'generate-result' : 'subject-assess')}
          className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-5 text-left shadow-xs hover:border-teal-300 transition-colors cursor-pointer"
        >
          <div>
            <p
              className={`font-display text-lg font-bold tracking-tight tabular-nums ${
                generatedCount > 0 ? 'text-teal-600' : 'text-[#E14D43]'
              }`}
            >
              {resultStatusText}
            </p>
            <p className="mt-1 text-xs font-medium tracking-wider text-slate-500">
              RESULT
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-50 text-amber-500">
            <BarChart3 className="h-7 w-7 stroke-[1.75]" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActivePage('sms')}
          className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-5 text-left shadow-xs hover:border-teal-300 transition-colors cursor-pointer"
        >
          <div>
            <p className="font-display text-lg font-bold tracking-tight text-slate-700 tabular-nums">
              {db.smsUnits}
            </p>
            <p className="mt-1 text-xs font-medium tracking-wider text-slate-500">
              SMS UNIT
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-50 text-sky-600">
            <Smartphone className="h-7 w-7 stroke-[1.75]" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActivePage(isAdmin ? 'students' : 'class-assess')}
          className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-5 text-left shadow-xs hover:border-teal-300 transition-colors cursor-pointer"
        >
          <div>
            <p className="font-display text-lg font-bold tracking-tight text-teal-600 tabular-nums">
              {activeStudentsCount}
            </p>
            <p className="mt-1 text-xs font-medium tracking-wider text-slate-500">
              ACTIVE STUDENTS
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-50 text-teal-600">
            <UsersRound className="h-7 w-7 stroke-[1.75]" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActivePage(isAdmin ? 'staff' : 'subject-assess')}
          className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-5 text-left shadow-xs hover:border-teal-300 transition-colors cursor-pointer"
        >
          <div>
            <p className="font-display text-lg font-bold tracking-tight text-emerald-600 tabular-nums">
              {db.staff.filter((s) => s.mode === 'Active').length}
            </p>
            <p className="mt-1 text-xs font-medium tracking-wider text-slate-500">
              ACTIVE STAFF
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-50 text-emerald-600">
            <GraduationCap className="h-7 w-7 stroke-[1.75]" />
          </div>
        </button>
      </div>

      {/* Staff Workspace Banner when signed in as Staff */}
      {!isAdmin && currentStaff && (
        <div className="rounded-xl border border-teal-200 bg-white p-5 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-800">
                Staff Teaching Assignments — {currentStaff.fullName}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                You have {staffAllocations.length} allocated subject(s). Click Input Scores to enter or edit results.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={exportStaffBackupJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-white px-4 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50 transition-colors cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Export My JSON Backup
              </button>
              <button
                type="button"
                onClick={() => setActivePage('subject-assess')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] transition-colors cursor-pointer shrink-0"
              >
                <ClipboardCheck className="h-4 w-4" />
                Go to Input / Edit Scores
              </button>
            </div>
          </div>
          {staffAllocations.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {staffAllocations.map((alloc) => {
                const cls = db.classes.find((c) => c.id === alloc.classId);
                const sub = db.subjects.find((s) => s.id === alloc.subjectId);
                return (
                  <button
                    key={alloc.id}
                    type="button"
                    onClick={() => setActivePage('subject-assess')}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left hover:border-teal-400 hover:bg-teal-50/40 transition-colors cursor-pointer"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-800">{sub?.name}</p>
                      <p className="text-[11px] text-slate-500">{cls?.name}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-teal-600" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Quick Portal Counts Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => isAdmin && setActivePage('students')}
          className="rounded-xl border border-slate-200/80 bg-white px-4 py-3.5 text-left hover:border-teal-300 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500">Enrolled Students</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-800 tabular-nums">
            {db.students.length}
          </p>
        </button>
        <button
          type="button"
          onClick={() => isAdmin && setActivePage('staff')}
          className="rounded-xl border border-slate-200/80 bg-white px-4 py-3.5 text-left hover:border-teal-300 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500">Academic & Non-Academic Staff</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-800 tabular-nums">
            {db.staff.length}
          </p>
        </button>
        <button
          type="button"
          onClick={() => isAdmin && setActivePage('classes')}
          className="rounded-xl border border-slate-200/80 bg-white px-4 py-3.5 text-left hover:border-teal-300 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500">Active Classes</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-800 tabular-nums">
            {db.classes.length}
          </p>
        </button>
        <button
          type="button"
          onClick={() => isAdmin && setActivePage('subjects')}
          className="rounded-xl border border-slate-200/80 bg-white px-4 py-3.5 text-left hover:border-teal-300 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500">Registered Subjects</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-800 tabular-nums">
            {db.subjects.length}
          </p>
        </button>
      </div>

      {/* FEATURES Section (matching Screenshot 1) */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <h2 className="font-display text-sm font-bold tracking-wide text-slate-800">
          FEATURES
        </h2>
        <p className="mt-1.5 text-xs text-slate-500">
          Optimize and Streamline School Management through Our System
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* Post Card */}
          <button
            type="button"
            onClick={() => setActivePage('posts')}
            className="group relative overflow-hidden rounded-xl bg-gradient-to-br from-[#1DD1A1] to-[#10AC84] p-5 text-left text-white shadow-xs hover:shadow-md transition-all cursor-pointer min-h-[172px] flex flex-col justify-between"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="rounded-lg bg-white/95 p-3.5 text-slate-800 shadow-sm w-[78%]">
                <p className="font-display text-base font-extrabold text-slate-900">
                  Post
                </p>
                <p className="mt-1 text-[11px] leading-snug text-slate-600">
                  Connect, engage, and inform parents and the public with our post
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500 text-white shadow-md">
                <MessageSquare className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-white/85">
              <span>{db.posts.length} Active Posts</span>
              <span className="group-hover:translate-x-0.5 transition-transform">Open →</span>
            </div>
          </button>

          {/* SMS Card */}
          <button
            type="button"
            onClick={() => setActivePage('sms')}
            className="group relative overflow-hidden rounded-xl bg-gradient-to-br from-[#20C997] to-[#0CA678] p-5 text-left text-white shadow-xs hover:shadow-md transition-all cursor-pointer min-h-[172px] flex flex-col justify-between"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-500 text-white shadow-md">
                <MailCheck className="h-6 w-6" />
              </div>
              <span className="rounded-md bg-white/20 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums">
                {db.smsUnits} Units
              </span>
            </div>
            <div className="mt-3">
              <p className="font-display text-lg font-extrabold">SMS</p>
              <p className="mt-0.5 text-[11px] leading-snug text-white/90">
                Seamlessly connect to your parents through SMS
              </p>
            </div>
          </button>

          {/* CBT Card */}
          <button
            type="button"
            onClick={() => setActivePage('cbt')}
            className="group relative overflow-hidden rounded-xl bg-gradient-to-br from-[#25C799] to-[#129973] p-5 text-left text-white shadow-xs hover:shadow-md transition-all cursor-pointer min-h-[172px] flex flex-col justify-between"
          >
            <div className="rounded-lg bg-[#1E293B] p-4 text-white shadow-md">
              <div className="flex items-center justify-between">
                <span className="font-display text-lg font-extrabold">CBT</span>
                <MonitorCheck className="h-5 w-5 text-amber-400" />
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-slate-300">
                Revolutionize assessments with our Online CBT
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-white/85">
              <span>{db.cbtAssessments.length} Assessments</span>
              <span className="group-hover:translate-x-0.5 transition-transform">Open →</span>
            </div>
          </button>

          {/* Result Card */}
          <button
            type="button"
            onClick={() => setActivePage(isAdmin ? 'generate-result' : 'subject-assess')}
            className="group relative overflow-hidden rounded-xl bg-gradient-to-br from-[#20C997] to-[#0B8765] p-5 text-left text-white shadow-xs hover:shadow-md transition-all cursor-pointer min-h-[172px] flex flex-col justify-between"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="rounded-lg bg-white/95 p-3.5 text-slate-800 shadow-sm w-[78%]">
                <p className="font-display text-base font-extrabold text-slate-900">
                  Result
                </p>
                <p className="mt-1 text-[11px] leading-snug text-slate-600">
                  Instantly generate accurate results & broadsheets
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-md">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-white/85">
              <span>{generatedCount} / {db.classes.length} Classes Ready</span>
              <span className="group-hover:translate-x-0.5 transition-transform">Open →</span>
            </div>
          </button>
        </div>
      </div>

      {/* Change Password Modal */}
      {pwdModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                Change {isAdmin ? 'Administrator' : 'Staff'} Password
              </h3>
              <button
                type="button"
                onClick={() => setPwdModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handlePasswordChange} className="mt-4 space-y-4">
              {pwdError && (
                <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {pwdError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={curPwd}
                  onChange={(e) => setCurPwd(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  value={confirmPwd}
                  onChange={(e) => setConfirmPwd(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwdModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Switch Active Session & Term Modal */}
      {termModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                Switch Academic Session & Term
              </h3>
              <button
                type="button"
                onClick={() => setTermModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Academic Session
                </label>
                <select
                  value={selSession}
                  onChange={(e) => setSelSession(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                >
                  {db.schoolInfo.availableSessions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Term
                </label>
                <select
                  value={selTerm}
                  onChange={(e) => setSelTerm(e.target.value as TermName)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                >
                  <option value="1st Term">1st Term</option>
                  <option value="2nd Term">2nd Term</option>
                  <option value="3rd Term">3rd Term</option>
                </select>
              </div>
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setTermModalOpen(false);
                    setActivePage('settings');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:underline cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Manage Sessions
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTermModalOpen(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      switchSessionTerm(selSession, selTerm);
                      setTermModalOpen(false);
                    }}
                    className="rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
                  >
                    Apply Term
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
