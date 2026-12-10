/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React from 'react';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { PortalProvider, usePortal } from './context/PortalContext';
import { TopBar } from './components/Layout/TopBar';
import { Sidebar } from './components/Layout/Sidebar';
import { CommandPalette } from './components/Modals/CommandPalette';
import { SupabaseSetupModal } from './components/Modals/SupabaseSetupModal';
import { LoginPage } from './components/Pages/LoginPage';
import { DashboardPage } from './components/Pages/DashboardPage';
import { StudentsPage } from './components/Pages/Admin/StudentsPage';
import { ParentsPage } from './components/Pages/Admin/ParentsPage';
import { StaffPage } from './components/Pages/Admin/StaffPage';
import { ClassesPage } from './components/Pages/Admin/ClassesPage';
import { SubjectsPage } from './components/Pages/Admin/SubjectsPage';
import { InventoryPage } from './components/Pages/Admin/InventoryPage';
import { FinancePage } from './components/Pages/Admin/FinancePage';
import {
  AdmissionPage,
  CbtPage,
  CustomPrintPage,
  NextTermPage,
  PostsPage,
  SettingsPage,
  SmsPage,
} from './components/Pages/Admin/AdminExtrasPages';
import { GenerateResultPage } from './components/Pages/Result/GenerateResultPage';
import { BroadsheetPage } from './components/Pages/Result/BroadsheetPage';
import { SubjectAssessPage } from './components/Pages/Result/SubjectAssessPage';
import { CheckResultPage, TranscriptPage } from './components/Pages/Result/CheckResultPage';
import { AnnualResultPage } from './components/Pages/Result/AnnualResultPage';
import { ResultSummaryPage } from './components/Pages/Result/ResultSummaryPage';
import {
  BehaviourPage,
  ClassAssessPage,
  ExtraResultPage,
  GradeSettingPage,
  RemarkResultPage,
  SchoolHeadSettingPage,
  ScoreSettingPage,
  StaffSettingPage,
} from './components/Pages/Result/ResultSettingsPages';

const PortalShell: React.FC = () => {
  const { session, activePage, toasts } = usePortal();

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage />;
      case 'students':
        return <StudentsPage />;
      case 'parents':
        return <ParentsPage />;
      case 'staff':
        return <StaffPage />;
      case 'classes':
        return <ClassesPage />;
      case 'subjects':
        return <SubjectsPage />;
      case 'next-term':
        return <NextTermPage />;
      case 'admission':
        return <AdmissionPage />;
      case 'custom-print':
        return <CustomPrintPage />;
      case 'settings':
        return <SettingsPage />;
      case 'generate-result':
        return <GenerateResultPage />;
      case 'broadsheet':
        return <BroadsheetPage />;
      case 'check-result':
        return <CheckResultPage />;
      case 'annual-result':
        return <AnnualResultPage />;
      case 'transcript':
        return <TranscriptPage />;
      case 'grade-setting':
        return <GradeSettingPage />;
      case 'result-summary':
        return <ResultSummaryPage />;
      case 'staff-setting':
        return <StaffSettingPage />;
      case 'school-head-setting':
        return <SchoolHeadSettingPage />;
      case 'behaviour':
        return <BehaviourPage />;
      case 'score-setting':
        return <ScoreSettingPage />;
      case 'extra-result':
        return <ExtraResultPage />;
      case 'remark-result':
        return <RemarkResultPage />;
      case 'class-assess':
        return <ClassAssessPage />;
      case 'subject-assess':
        return <SubjectAssessPage />;
      case 'posts':
        return <PostsPage />;
      case 'sms':
        return <SmsPage />;
      case 'cbt':
        return <CbtPage />;
      case 'inventory':
        return <InventoryPage />;
      case 'finance':
        return <FinancePage />;
      default:
        return <DashboardPage />;
    }
  };

  if (!session) {
    return (
      <>
        <LoginPage />
        <ToastOverlay toasts={toasts} />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FA] print:bg-white">
      <TopBar />
      <div className="flex flex-1 min-w-0">
        <Sidebar />
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-7 overflow-x-hidden flex flex-col print:p-0 print:overflow-visible">
          <div className="mx-auto w-full max-w-[1400px] flex-1">{renderPage()}</div>
          <footer className="no-print mx-auto mt-8 w-full max-w-[1400px] border-t border-slate-200/80 pt-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              <strong className="font-semibold text-slate-600">Glolight by Leo</strong> · School Exam &amp; Result Portal
            </span>
            <span>All computations &amp; broadsheets managed locally</span>
          </footer>
        </main>
      </div>
      <CommandPalette />
      <SupabaseSetupModal />
      <ToastOverlay toasts={toasts} />
    </div>
  );
};

const ToastOverlay: React.FC<{
  toasts: { id: string; message: string; type: 'success' | 'error' | 'info' }[];
}> = ({ toasts }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="no-print fixed bottom-5 right-5 z-[60] flex flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-center gap-2.5 rounded-lg border px-4 py-2.5 text-xs font-semibold shadow-lg ${
            t.type === 'error'
              ? 'border-rose-200 bg-rose-600 text-white'
              : t.type === 'info'
                ? 'border-slate-700 bg-slate-900 text-white'
                : 'border-emerald-500 bg-emerald-600 text-white'
          }`}
        >
          {t.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : t.type === 'info' ? (
            <Info className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
};

export default function App() {
  return (
    <PortalProvider>
      <PortalShell />
    </PortalProvider>
  );
}
