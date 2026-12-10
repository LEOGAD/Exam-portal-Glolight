import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { PortalPageId } from '../../types/portal';

interface PageEntry {
  id: PortalPageId;
  label: string;
  section: string;
  keywords: string;
  adminOnly?: boolean;
}

const PAGES: PageEntry[] = [
  { id: 'dashboard', label: 'Dashboard', section: 'Admin Control', keywords: 'home overview stats' },
  { id: 'students', label: 'Manage Students', section: 'Admin Panel', keywords: 'admit student directory serial', adminOnly: true },
  { id: 'parents', label: 'Manage Parents', section: 'Admin Panel', keywords: 'guardian father mother', adminOnly: true },
  { id: 'staff', label: 'Manage Staff & Passwords', section: 'Admin Panel', keywords: 'employ teacher password assign', adminOnly: true },
  { id: 'classes', label: 'Classes & Subclasses', section: 'Admin Panel', keywords: 'basic nursery allocate subjects', adminOnly: true },
  { id: 'subjects', label: 'Subjects Management', section: 'Admin Panel', keywords: 'add subject short form', adminOnly: true },
  { id: 'next-term', label: 'Next Term & Resumption', section: 'Admin Control', keywords: 'date deadline promote', adminOnly: true },
  { id: 'admission', label: 'Admission Applications', section: 'Admin Control', keywords: 'inquiries approve', adminOnly: true },
  { id: 'custom-print', label: 'Custom Print Center', section: 'Admin Control', keywords: 'id card pin slip class list', adminOnly: true },
  { id: 'settings', label: 'School & Portal Settings', section: 'Admin Control', keywords: 'session term password backup', adminOnly: true },
  { id: 'generate-result', label: 'Generate Result', section: 'A-School Result', keywords: 'compute assemble publish class' },
  { id: 'broadsheet', label: 'Broadsheet', section: 'A-School Result', keywords: 'matrix master sheet export' },
  { id: 'check-result', label: 'Check Result (Report Card)', section: 'A-School Result', keywords: 'student report card print' },
  { id: 'annual-result', label: 'Annual Result (1st–3rd Term)', section: 'A-School Result', keywords: 'annual cumulative first second third term promotion' },
  { id: 'transcript', label: 'Academic Transcript', section: 'A-School Result', keywords: 'cumulative multi term career' },
  { id: 'grade-setting', label: 'Grade Setting', section: 'A-School Result', keywords: 'a1 b2 f9 grading scale', adminOnly: true },
  { id: 'result-summary', label: 'Result Summary & Analytics', section: 'A-School Result', keywords: 'honor roll pass fail chart' },
  { id: 'staff-setting', label: 'Staff Setting', section: 'A-School Result', keywords: 'permissions lock edit scores', adminOnly: true },
  { id: 'school-head-setting', label: 'School Head Setting', section: 'A-School Result', keywords: 'principal signature remarks', adminOnly: true },
  { id: 'behaviour', label: 'Behaviour & Attendance', section: 'A-School Result', keywords: 'affective psychomotor days present' },
  { id: 'score-setting', label: 'Score Setting', section: 'A-School Result', keywords: 'ca1 ca2 exam max mark', adminOnly: true },
  { id: 'extra-result', label: 'A-Extra Result (Mid-Term)', section: 'Result Control', keywords: 'midterm extra test' },
  { id: 'remark-result', label: 'A-Remark Result', section: 'Result Control', keywords: 'teacher head remarks' },
  { id: 'class-assess', label: 'A-Class Assess', section: 'Result Control', keywords: 'class overview assessment' },
  { id: 'subject-assess', label: 'Class Result / A-Subject Assess (Input Scores)', section: 'End of Term Result', keywords: 'input scores edit view scores class result per student remove subject' },
  { id: 'posts', label: 'School Posts & Notices', section: 'Features', keywords: 'announcements' },
  { id: 'sms', label: 'SMS Broadcast', section: 'Features', keywords: 'messages parents units' },
  { id: 'cbt', label: 'Online CBT Center', section: 'Features', keywords: 'computer based test quiz' },
  { id: 'inventory', label: 'Inventory & Store', section: 'Store & Finance', keywords: 'stock textbooks uniforms store equipment restock sale' },
  { id: 'finance', label: 'Finance, Fees & Expenses', section: 'Store & Finance', keywords: 'bursary school fees receipt ledger payment expense cashflow', adminOnly: true },
];

export const CommandPalette: React.FC = () => {
  const { session, commandPaletteOpen, setCommandPaletteOpen, setActivePage } = usePortal();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (commandPaletteOpen) setQuery('');
  }, [commandPaletteOpen]);

  const filtered = useMemo(() => {
    const isAdmin = session?.role === 'admin';
    const q = query.trim().toLowerCase();
    return PAGES.filter((p) => {
      if (p.adminOnly && !isAdmin) return false;
      if (!q) return true;
      return (
        p.label.toLowerCase().includes(q) ||
        p.section.toLowerCase().includes(q) ||
        p.keywords.toLowerCase().includes(q)
      );
    });
  }, [query, session?.role]);

  if (!commandPaletteOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 pt-20 px-4">
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
          <Search className="h-4 w-4 text-teal-600 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setCommandPaletteOpen(false);
              if (e.key === 'Enter' && filtered[0]) {
                setActivePage(filtered[0].id);
                setCommandPaletteOpen(false);
              }
            }}
            placeholder="Jump to any page (e.g. Broadsheet, Staff, Input Scores, Grade)..."
            className="flex-1 bg-transparent text-sm text-slate-800 placeholder-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(false)}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-slate-50 p-2">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">
              No matching portal pages found.
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActivePage(item.id);
                  setCommandPaletteOpen(false);
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left hover:bg-teal-50/70 transition-colors cursor-pointer group"
              >
                <div>
                  <p className="text-sm font-medium text-slate-800 group-hover:text-teal-700">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-slate-400">{item.section}</p>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-teal-600" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
