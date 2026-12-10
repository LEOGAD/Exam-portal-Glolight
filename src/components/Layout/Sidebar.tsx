import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  Building2,
  CalendarClock,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  Gauge,
  GraduationCap,
  Landmark,
  Layers,
  ListChecks,
  LogOut,
  MessageSquareText,
  Package,
  Printer,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  UserCheck,
  Users,
  UsersRound,
  Wallet,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { PortalPageId } from '../../types/portal';

export const Sidebar: React.FC = () => {
  const {
    db,
    session,
    currentStaff,
    activePage,
    setActivePage,
    sidebarOpen,
    setSidebarOpen,
    logout,
  } = usePortal();

  const [adminPanelOpen, setAdminPanelOpen] = useState(true);
  const [schoolResultOpen, setSchoolResultOpen] = useState(true);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const isAdmin = session?.role === 'admin';

  const navigate = (page: PortalPageId) => {
    setActivePage(page);
    if (window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  };

  const navItemCls = (page: PortalPageId) =>
    `flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
      activePage === page
        ? 'bg-[#EBF9F5] text-[#0D9488] font-semibold'
        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
    }`;

  const subItemCls = (page: PortalPageId) =>
    `flex w-full items-center gap-2.5 rounded-lg py-1.5 pl-8 pr-3 text-[12px] transition-colors whitespace-nowrap cursor-pointer ${
      activePage === page
        ? 'bg-[#EBF9F5] text-[#0D9488] font-semibold'
        : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
    }`;

  if (!sidebarOpen) return null;

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className="no-print fixed inset-0 z-20 bg-slate-900/30 lg:hidden"
        onClick={() => setSidebarOpen(false)}
      />
      <aside className="no-print fixed inset-y-0 left-0 lg:sticky lg:top-14 z-30 flex h-full lg:h-[calc(100vh-3.5rem)] w-[260px] shrink-0 flex-col border-r border-slate-200 bg-white overflow-y-auto shadow-xl lg:shadow-none">
        {/* Profile Block */}
        <div className="relative border-b border-slate-100 p-4">
          <button
            type="button"
            onClick={() => setProfileMenuOpen((p) => !p)}
            className="flex w-full items-center gap-3 text-left cursor-pointer group"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <p className="truncate font-display text-xs font-bold uppercase tracking-wide text-slate-900">
                  {session?.displayName || 'ADMINISTRATOR'}
                </p>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {isAdmin ? 'Administrator' : `${currentStaff?.staffCode || 'Staff'} · Academic Staff`}
              </p>
            </div>
          </button>

          {profileMenuOpen && (
            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-xs">
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    navigate('settings');
                  }}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-slate-700 hover:bg-white cursor-pointer"
                >
                  <Settings className="h-3.5 w-3.5" />
                  Portal Settings
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    navigate('dashboard');
                  }}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-slate-700 hover:bg-white cursor-pointer"
                >
                  <Gauge className="h-3.5 w-3.5" />
                  Timeline & Password
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  logout();
                }}
                className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-rose-600 hover:bg-white cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Switch Account / Logout
              </button>
            </div>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="mt-4 flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-[11.5px] font-semibold tracking-wide text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <Building2 className="h-4 w-4 text-slate-400 shrink-0" />
              <span className="truncate">SCHOOL BRANCH</span>
            </button>
          )}
        </div>

        {/* Navigation Links */}
        {isAdmin ? (
          <nav className="flex-1 space-y-5 p-3">
            {/* Admin Control */}
            <div>
              <p className="px-3 pb-2 text-[11px] font-semibold tracking-wide text-slate-400">
                Admin Control
              </p>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => navigate('dashboard')}
                  className={navItemCls('dashboard')}
                >
                  <Gauge className="h-4 w-4 shrink-0" />
                  <span>DASHBOARD</span>
                </button>

                <div>
                  <button
                    type="button"
                    onClick={() => setAdminPanelOpen((o) => !o)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors cursor-pointer ${
                      ['students', 'parents', 'staff', 'classes', 'subjects'].includes(activePage)
                        ? 'bg-[#EBF9F5]/70 text-[#0D9488] font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Layers className="h-4 w-4 shrink-0" />
                      <span>ADMIN PANEL</span>
                    </span>
                    {adminPanelOpen ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>

                  {adminPanelOpen && (
                    <div className="mt-0.5 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => navigate('students')}
                        className={subItemCls('students')}
                      >
                        <UsersRound className="h-3.5 w-3.5 shrink-0" />
                        <span>Student</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('parents')}
                        className={subItemCls('parents')}
                      >
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>Parent</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('staff')}
                        className={subItemCls('staff')}
                      >
                        <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                        <span>Staff</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('classes')}
                        className={subItemCls('classes')}
                      >
                        <BookOpen className="h-3.5 w-3.5 shrink-0" />
                        <span>Class</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('subjects')}
                        className={subItemCls('subjects')}
                      >
                        <ListChecks className="h-3.5 w-3.5 shrink-0" />
                        <span>Subject</span>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => navigate('next-term')}
                  className={navItemCls('next-term')}
                >
                  <CalendarClock className="h-4 w-4 shrink-0" />
                  <span>NEXT TERM</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('admission')}
                  className={navItemCls('admission')}
                >
                  <Landmark className="h-4 w-4 shrink-0" />
                  <span>ADMISSION</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('custom-print')}
                  className={navItemCls('custom-print')}
                >
                  <Printer className="h-4 w-4 shrink-0" />
                  <span>CUSTOM PRINT</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('settings')}
                  className={navItemCls('settings')}
                >
                  <Settings className="h-4 w-4 shrink-0" />
                  <span>SETTINGS</span>
                </button>
              </div>
            </div>

            {/* Result Control */}
            <div>
              <p className="px-3 pb-2 text-[11px] font-semibold tracking-wide text-slate-400">
                Result Control
              </p>
              <div className="space-y-0.5">
                <div>
                  <button
                    type="button"
                    onClick={() => setSchoolResultOpen((o) => !o)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors cursor-pointer ${
                      [
                        'generate-result',
                        'broadsheet',
                        'check-result',
                        'annual-result',
                        'transcript',
                        'grade-setting',
                        'result-summary',
                        'staff-setting',
                        'school-head-setting',
                        'behaviour',
                        'score-setting',
                      ].includes(activePage)
                        ? 'bg-[#EBF9F5]/70 text-[#0D9488] font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <FileText className="h-4 w-4 shrink-0" />
                      <span>A-SCHOOL RESULT</span>
                    </span>
                    {schoolResultOpen ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>

                  {schoolResultOpen && (
                    <div className="mt-0.5 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => navigate('generate-result')}
                        className={subItemCls('generate-result')}
                      >
                        <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>Generate Result</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('broadsheet')}
                        className={subItemCls('broadsheet')}
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                        <span>Broadsheet</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('check-result')}
                        className={subItemCls('check-result')}
                      >
                        <Award className="h-3.5 w-3.5 shrink-0" />
                        <span>Check Result</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('annual-result')}
                        className={subItemCls('annual-result')}
                      >
                        <CalendarRange className="h-3.5 w-3.5 shrink-0" />
                        <span>Annual Result</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('transcript')}
                        className={subItemCls('transcript')}
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span>Transcript</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('grade-setting')}
                        className={subItemCls('grade-setting')}
                      >
                        <Sliders className="h-3.5 w-3.5 shrink-0" />
                        <span>Grade Setting</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('result-summary')}
                        className={subItemCls('result-summary')}
                      >
                        <ClipboardList className="h-3.5 w-3.5 shrink-0" />
                        <span>Result Summary</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('staff-setting')}
                        className={subItemCls('staff-setting')}
                      >
                        <Shield className="h-3.5 w-3.5 shrink-0" />
                        <span>Staff Setting</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('school-head-setting')}
                        className={subItemCls('school-head-setting')}
                      >
                        <Users className="h-3.5 w-3.5 shrink-0" />
                        <span>School Head Setting</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('behaviour')}
                        className={subItemCls('behaviour')}
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0" />
                        <span>Behaviour</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('score-setting')}
                        className={subItemCls('score-setting')}
                      >
                        <Sliders className="h-3.5 w-3.5 shrink-0" />
                        <span>Score Setting</span>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => navigate('extra-result')}
                  className={navItemCls('extra-result')}
                >
                  <FileText className="h-4 w-4 shrink-0" />
                  <span>A-EXTRA RESULT</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('remark-result')}
                  className={navItemCls('remark-result')}
                >
                  <MessageSquareText className="h-4 w-4 shrink-0" />
                  <span>A-REMARK RESULT</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('class-assess')}
                  className={navItemCls('class-assess')}
                >
                  <BookOpen className="h-4 w-4 shrink-0" />
                  <span>A-CLASS ASSESS</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('subject-assess')}
                  className={navItemCls('subject-assess')}
                >
                  <ClipboardCheck className="h-4 w-4 shrink-0" />
                  <span>A-SUBJECT ASSESS</span>
                </button>
              </div>
            </div>

            {/* Store & Finance */}
            <div>
              <p className="px-3 pb-2 text-[11px] font-semibold tracking-wide text-slate-400">
                Store &amp; Finance
              </p>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => navigate('inventory')}
                  className={navItemCls('inventory')}
                >
                  <Package className="h-4 w-4 shrink-0" />
                  <span>INVENTORY &amp; STORE</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('finance')}
                  className={navItemCls('finance')}
                >
                  <Wallet className="h-4 w-4 shrink-0" />
                  <span>FINANCE &amp; FEES</span>
                </button>
              </div>
            </div>

            {/* End of Term Result */}
            <div>
              <p className="px-3 pb-2 text-[11px] font-semibold tracking-wide text-slate-400">
                End of Term Result
              </p>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => navigate('subject-assess')}
                  className={navItemCls('subject-assess')}
                >
                  <ClipboardCheck className="h-4 w-4 shrink-0" />
                  <span>CLASS RESULT</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('remark-result')}
                  className={navItemCls('remark-result')}
                >
                  <MessageSquareText className="h-4 w-4 shrink-0" />
                  <span>REMARK RESULT</span>
                </button>
              </div>
            </div>
          </nav>
        ) : (
          /* Staff Portal Sidebar matching Staff Screenshots */
          <nav className="flex-1 space-y-5 p-3">
            {/* My Account */}
            <div>
              <p className="px-3 pb-2 text-[11px] font-semibold tracking-wide text-slate-400">
                My Account
              </p>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => navigate('dashboard')}
                  className={navItemCls('dashboard')}
                >
                  <Gauge className="h-4 w-4 shrink-0" />
                  <span>TIMELINE</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('posts')}
                  className={navItemCls('posts')}
                >
                  <MessageSquareText className="h-4 w-4 shrink-0" />
                  <span>ANNOUNCEMENT</span>
                </button>
              </div>
            </div>

            {/* End of Term Result */}
            <div>
              <p className="px-3 pb-2 text-[11px] font-semibold tracking-wide text-slate-400">
                End of Term Result
              </p>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => navigate('subject-assess')}
                  className={navItemCls('subject-assess')}
                >
                  <ClipboardCheck className="h-4 w-4 shrink-0" />
                  <span>CLASS RESULT</span>
                </button>

                {(db.staffSettings.allowStaffInputRemarks ?? true) && (
                  <button
                    type="button"
                    onClick={() => navigate('remark-result')}
                    className={navItemCls('remark-result')}
                  >
                    <MessageSquareText className="h-4 w-4 shrink-0" />
                    <span>REMARK RESULT</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => navigate('result-summary')}
                  className={navItemCls('result-summary')}
                >
                  <ClipboardList className="h-4 w-4 shrink-0" />
                  <span>RESULT SUMMARY</span>
                </button>

                {db.staffSettings.allowStaffGenerateClassPreview && (
                  <button
                    type="button"
                    onClick={() => navigate('generate-result')}
                    className={navItemCls('generate-result')}
                  >
                    <FileSpreadsheet className="h-4 w-4 shrink-0" />
                    <span>GENERATE RESULT</span>
                  </button>
                )}

                {db.staffSettings.allowStaffViewBroadsheet && (
                  <button
                    type="button"
                    onClick={() => navigate('broadsheet')}
                    className={navItemCls('broadsheet')}
                  >
                    <FileSpreadsheet className="h-4 w-4 shrink-0" />
                    <span>BROADSHEET</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => navigate('check-result')}
                  className={navItemCls('check-result')}
                >
                  <Award className="h-4 w-4 shrink-0" />
                  <span>CHECK RESULT</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('annual-result')}
                  className={navItemCls('annual-result')}
                >
                  <CalendarRange className="h-4 w-4 shrink-0" />
                  <span>ANNUAL RESULT</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('transcript')}
                  className={navItemCls('transcript')}
                >
                  <FileText className="h-4 w-4 shrink-0" />
                  <span>TRANSCRIPT</span>
                </button>

                {db.staffSettings.allowStaffInputBehaviour && (
                  <button
                    type="button"
                    onClick={() => navigate('behaviour')}
                    className={navItemCls('behaviour')}
                  >
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span>BEHAVIOUR</span>
                  </button>
                )}
              </div>
            </div>

            {/* Other Result Input */}
            <div>
              <p className="px-3 pb-2 text-[11px] font-semibold tracking-wide text-slate-400">
                Other Result Input
              </p>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => navigate('extra-result')}
                  className={navItemCls('extra-result')}
                >
                  <FileText className="h-4 w-4 shrink-0" />
                  <span>EXTRA RESULT (ER)</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('class-assess')}
                  className={navItemCls('class-assess')}
                >
                  <BookOpen className="h-4 w-4 shrink-0" />
                  <span>CLASS ASSESS</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('subject-assess')}
                  className={navItemCls('subject-assess')}
                >
                  <ClipboardCheck className="h-4 w-4 shrink-0" />
                  <span>SUBJECT ASSESS</span>
                </button>
              </div>
            </div>

            {/* E-Learning & Store */}
            <div>
              <p className="px-3 pb-2 text-[11px] font-semibold tracking-wide text-slate-400">
                E-Learning &amp; Store
              </p>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => navigate('cbt')}
                  className={navItemCls('cbt')}
                >
                  <ListChecks className="h-4 w-4 shrink-0" />
                  <span>TOPICS / CBT</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('inventory')}
                  className={navItemCls('inventory')}
                >
                  <Package className="h-4 w-4 shrink-0" />
                  <span>INVENTORY &amp; STORE</span>
                </button>
              </div>
            </div>
          </nav>
        )}

        {/* Bottom Term Indicator */}
        <div className="border-t border-slate-100 p-3 text-[11px] text-slate-500">
          <div className="font-semibold text-slate-700 truncate">
            {db.schoolInfo.name}
          </div>
          <div className="mt-0.5 tabular-nums">
            {db.schoolInfo.activeSession} · {db.schoolInfo.activeTerm}
          </div>
          <div className="mt-1 text-[10px] font-semibold tracking-wide text-teal-600 uppercase">
            Glolight by Leo
          </div>
        </div>
      </aside>
    </>
  );
};
