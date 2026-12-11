import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, Lock, Search, X } from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import {
  ComputedClassSummary,
  computeClassResults,
  formatOrdinal,
  isClassResultGenerated,
} from '../../../utils/examEngine';

export const GenerateResultPage: React.FC = () => {
  const {
    db,
    session,
    updateSchoolInfo,
    generateClassResult,
    unpublishClassResult,
    setActivePage,
  } = usePortal();

  const canPublish =
    session?.role === 'admin' || !db.staffSettings.requireAdminApprovalToPublish;

  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(50);
  const [editingNextTerm, setEditingNextTerm] = useState(false);
  const [editingDeadline, setEditingDeadline] = useState(false);

  const [viewClassId, setViewClassId] = useState<string | null>(null);

  const activeSession = db.schoolInfo.activeSession;
  const activeTerm = db.schoolInfo.activeTerm;

  const currentStaff = usePortal().currentStaff;
  const availableClasses = useMemo(() => {
    if (canPublish) return db.classes;
    if (!currentStaff) return [];
    return db.classes.filter(
      (c) =>
        db.classTeacherAllocations.some((ct) => ct.classId === c.id && ct.staffId === currentStaff.id) ||
        db.subjectAllocations.some((sa) => sa.classId === c.id && sa.staffId === currentStaff.id)
    );
  }, [db.classes, db.classTeacherAllocations, db.subjectAllocations, canPublish, currentStaff]);

  const classSummaries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return availableClasses
      .map((c) => computeClassResults(db, activeSession, activeTerm, c.id))
      .filter((item): item is ComputedClassSummary => Boolean(item))
      .filter((item) =>
        !q ? true : item.schoolClass.name.toLowerCase().includes(q)
      );
  }, [db, activeSession, activeTerm, search, availableClasses]);

  const viewSummary = useMemo(
    () => (viewClassId ? classSummaries.find((item) => item.schoolClass.id === viewClassId) || null : null),
    [viewClassId, classSummaries]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-800">Generate Result</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            A-School Result / Generate Result · {activeSession} {activeTerm}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActivePage('subject-assess')}
          className="rounded-lg border border-teal-500 bg-white px-4 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50 cursor-pointer"
        >
          Go to Score Entry →
        </button>
      </div>

      {/* Procedure Banner */}
      <div className="rounded-xl border border-teal-200/80 bg-[#DFF5EE] px-6 py-5 text-center space-y-4">
        <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-bold tracking-wide text-teal-800">
          <span>CHOOSE WHEN NEXT TERM WILL BEGIN:</span>
          {editingNextTerm ? (
            <div className="inline-flex items-center gap-2">
              <input
                type="date"
                value={db.schoolInfo.nextTermBegins}
                onChange={(e) => {
                  updateSchoolInfo({ nextTermBegins: e.target.value });
                  setEditingNextTerm(false);
                }}
                className="rounded border border-teal-400 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
              />
              <button
                type="button"
                onClick={() => setEditingNextTerm(false)}
                className="text-slate-600 underline cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setEditingNextTerm(true)}
              className="text-sm font-semibold italic text-rose-600 underline decoration-dashed underline-offset-4 cursor-pointer"
            >
              {db.schoolInfo.nextTermBegins || 'Empty'}
            </button>
          )}
        </div>

        <div className="border-t border-teal-300/60 pt-4 flex flex-wrap items-center justify-center gap-3 text-xs font-bold tracking-wide text-teal-800">
          <span>CHOOSE DEADLINE ON WHEN TO PUBLISH RESULT:</span>
          {editingDeadline ? (
            <div className="inline-flex items-center gap-2">
              <input
                type="date"
                value={db.schoolInfo.publishDeadline}
                onChange={(e) => {
                  updateSchoolInfo({ publishDeadline: e.target.value });
                  setEditingDeadline(false);
                }}
                className="rounded border border-teal-400 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
              />
              <button
                type="button"
                onClick={() => setEditingDeadline(false)}
                className="text-slate-600 underline cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setEditingDeadline(true)}
              className="text-sm font-semibold italic text-rose-600 underline decoration-dashed underline-offset-4 cursor-pointer"
            >
              {db.schoolInfo.publishDeadline || 'Empty'}
            </button>
          )}
        </div>

        <p className="border-t border-teal-300/60 pt-3 text-[11px] font-medium text-teal-900">
          Procedure: All subjects &amp; student scores must be <strong>Completed &amp; Submitted</strong> before a class result can be <strong>Generated</strong>. Once generated, scores are <strong>locked</strong> against edits (unless re-opened) and results unlock on Check Result, Broadsheet &amp; Annual Result.
        </p>
      </div>

      {/* Table Card */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span>Show</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="rounded border border-slate-200 px-2 py-1 text-xs"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
            <span>entries</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span>Search:</span>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Class name..."
                className="rounded border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Mobile Card View */}
        <div className="block md:hidden space-y-3">
          {classSummaries.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No classes created yet. Add classes under Admin Panel → Class first.
            </div>
          ) : (
            classSummaries.slice(0, pageSize).map((item) => {
              const hasGeneratedLock = isClassResultGenerated(
                db,
                activeSession,
                activeTerm,
                item.schoolClass.id
              );
              return (
              <div
                key={item.schoolClass.id}
                className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm text-slate-800">{item.schoolClass.name}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Subjects: <strong>{item.completedSubjects}/{item.totalSubjects}</strong> · Class Avg:{' '}
                      <strong>{item.classAverage}%</strong>
                    </p>
                    {item.specialStudentsCount > 0 && (
                      <p className="text-[10.5px] font-semibold text-indigo-700">
                        +{item.specialStudentsCount} Special Student(s) graded separately
                      </p>
                    )}
                  </div>
                  <span
                    className={`inline-block rounded px-2 py-0.5 text-[10.5px] font-bold text-white shrink-0 ${
                      item.isGenerated
                        ? 'bg-emerald-600'
                        : hasGeneratedLock
                          ? 'bg-orange-600'
                          : item.isComplete
                            ? 'bg-amber-500'
                            : 'bg-[#EF4444]'
                    }`}
                  >
                    {item.isGenerated
                      ? 'Generated'
                      : hasGeneratedLock
                        ? 'Locked (Incomplete)'
                        : item.isComplete
                          ? 'Complete'
                          : 'Incomplete'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg bg-white p-2 border border-slate-100 text-center tabular-nums text-[11px]">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Pass / Fail</span>
                    <span className="font-bold text-slate-800">
                      {item.totalPass} / {item.totalFail}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">% Pass</span>
                    <span className="font-bold text-slate-800">{item.percentPass}%</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Attendance</span>
                    <span
                      className={`font-bold ${
                        item.hasAttendance ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {item.hasAttendance ? 'YES' : 'NO'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setViewClassId(item.schoolClass.id)}
                    className="flex-1 rounded-lg bg-[#52C4A9] px-3 py-2 text-[11px] font-bold text-white hover:bg-[#40b398] cursor-pointer"
                  >
                    {item.isGenerated ? 'VIEW RESULTS' : 'VIEW CHECKLIST'}
                  </button>
                  {!canPublish ? (
                    <span className="rounded-lg bg-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-500">
                      {hasGeneratedLock ? 'Locked (Admin)' : 'Admin Approval'}
                    </span>
                  ) : hasGeneratedLock ? (
                    <button
                      type="button"
                      onClick={() =>
                        unpublishClassResult(activeSession, activeTerm, item.schoolClass.id)
                      }
                      className="flex-1 rounded-lg bg-amber-500 px-3 py-2 text-[11px] font-bold text-white hover:bg-amber-600 cursor-pointer"
                    >
                      RE-OPEN
                    </button>
                  ) : item.isComplete ? (
                    <button
                      type="button"
                      onClick={() =>
                        generateClassResult(activeSession, activeTerm, item.schoolClass.id)
                      }
                      className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      GENERATE
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-slate-200 px-3 py-2 text-[11px] font-bold text-slate-500 cursor-not-allowed"
                    >
                      <Lock className="h-3 w-3" />
                      INCOMPLETE
                    </button>
                  )}
                </div>
              </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-center border-collapse">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <th className="py-3 px-2 text-left">Class</th>
                <th className="py-3 px-2">Total Pass</th>
                <th className="py-3 px-2">Total Fail</th>
                <th className="py-3 px-2">% Pass</th>
                <th className="py-3 px-2">Pass Average</th>
                <th className="py-3 px-2">Max Average</th>
                <th className="py-3 px-2">Min Average</th>
                <th className="py-3 px-2">Class Average</th>
                <th className="py-3 px-2">Zero Count</th>
                <th className="py-3 px-2">Completed Subclass</th>
                <th className="py-3 px-2">Completed Subjects</th>
                <th className="py-3 px-2">Attendance</th>
                <th className="py-3 px-2">Status</th>
                <th className="py-3 px-2">Action / View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs tabular-nums">
              {classSummaries.length === 0 ? (
                <tr>
                  <td colSpan={14} className="py-10 text-center text-slate-400">
                    No classes created yet. Add classes under Admin Panel → Class first.
                  </td>
                </tr>
              ) : (
                classSummaries.slice(0, pageSize).map((item) => {
                  const hasGeneratedLock = isClassResultGenerated(
                    db,
                    activeSession,
                    activeTerm,
                    item.schoolClass.id
                  );
                  return (
                  <tr key={item.schoolClass.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-2 text-left font-medium text-slate-700">
                      <div>{item.schoolClass.name}</div>
                      {item.specialStudentsCount > 0 && (
                        <div className="text-[10px] font-semibold text-indigo-700">
                          +{item.specialStudentsCount} Special (separate)
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2 text-slate-700">{item.totalPass}</td>
                    <td className="py-3 px-2 text-slate-700">{item.totalFail}</td>
                    <td className="py-3 px-2 text-slate-700">{item.percentPass}%</td>
                    <td className="py-3 px-2 text-slate-700">{item.passAverage}</td>
                    <td className="py-3 px-2 text-slate-700">{item.maxAverage}</td>
                    <td className="py-3 px-2 text-slate-700">{item.minAverage}</td>
                    <td className="py-3 px-2 font-semibold text-slate-800">
                      {item.classAverage}
                    </td>
                    <td className="py-3 px-2 text-slate-700">{item.zeroCount}</td>
                    <td className="py-3 px-2 text-slate-600">
                      {item.completedSubclasses} / {item.totalSubclasses}
                    </td>
                    <td className="py-3 px-2 font-semibold text-slate-700">
                      {item.completedSubjects} / {item.totalSubjects}
                    </td>
                    <td className="py-3 px-2">
                      <span
                        className={`font-bold ${
                          item.hasAttendance ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {item.hasAttendance ? 'YES' : 'NO'}
                      </span>
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <span
                        title={
                          item.isGenerated
                            ? 'Result is complete and generated'
                            : hasGeneratedLock
                              ? 'Class has a generated lock while scores are incomplete — click RE-OPEN to unlock editing'
                              : item.isComplete
                                ? 'All subjects submitted — ready to generate'
                                : item.incompleteReasons[0] || 'Scores incomplete'
                        }
                        className={`inline-block rounded px-2.5 py-0.5 text-[11px] font-bold text-white ${
                          item.isGenerated
                            ? 'bg-emerald-600'
                            : hasGeneratedLock
                              ? 'bg-orange-600'
                              : item.isComplete
                                ? 'bg-amber-500'
                                : 'bg-[#EF4444]'
                        }`}
                      >
                        {item.isGenerated
                          ? 'Generated'
                          : hasGeneratedLock
                            ? 'Locked (Incomplete)'
                            : item.isComplete
                              ? 'Complete'
                              : 'Incomplete'}
                      </span>
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewClassId(item.schoolClass.id)}
                          className="rounded bg-[#52C4A9] px-3 py-1.5 text-[10.5px] font-bold text-white hover:bg-[#40b398] cursor-pointer"
                        >
                          {item.isGenerated ? 'VIEW' : 'CHECKLIST'}
                        </button>
                        {!canPublish ? (
                          <span className="rounded bg-slate-100 px-2.5 py-1.5 text-[10.5px] font-semibold text-slate-500">
                            {hasGeneratedLock ? 'Locked (Admin)' : 'Admin Approval'}
                          </span>
                        ) : hasGeneratedLock ? (
                          <button
                            type="button"
                            onClick={() =>
                              unpublishClassResult(
                                activeSession,
                                activeTerm,
                                item.schoolClass.id
                              )
                            }
                            className="rounded bg-amber-500 px-3 py-1.5 text-[10.5px] font-bold text-white hover:bg-amber-600 cursor-pointer"
                          >
                            RE-OPEN
                          </button>
                        ) : item.isComplete ? (
                          <button
                            type="button"
                            onClick={() =>
                              generateClassResult(
                                activeSession,
                                activeTerm,
                                item.schoolClass.id
                              )
                            }
                            className="rounded bg-emerald-600 px-3 py-1.5 text-[10.5px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            GENERATE
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled
                            title={item.incompleteReasons[0] || 'Complete all subject scores first'}
                            className="inline-flex items-center gap-1 rounded bg-slate-200 px-2.5 py-1.5 text-[10.5px] font-bold text-slate-500 cursor-not-allowed"
                          >
                            <Lock className="h-3 w-3" />
                            INCOMPLETE
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="text-xs text-slate-500 tabular-nums">
          Showing {classSummaries.length === 0 ? 0 : 1} to{' '}
          {Math.min(pageSize, classSummaries.length)} of {classSummaries.length} entries
        </div>
      </div>

      {/* View Modal: Assembled Results (if Generated) OR Completion Checklist (if Not Yet Generated) */}
      {viewSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 sm:px-6 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-800">
                  {viewSummary.schoolClass.name} —{' '}
                  {viewSummary.isGenerated
                    ? `Generated Results (${activeSession} ${activeTerm})`
                    : `Result Completion Checklist (${activeSession} ${activeTerm})`}
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  {viewSummary.isGenerated
                    ? `Class Students: ${viewSummary.totalStudents} · Class Avg: ${viewSummary.classAverage}% · Pass Rate: ${viewSummary.percentPass}%${viewSummary.specialStudentsCount > 0 ? ` · +${viewSummary.specialStudentsCount} Special (Graded Separately)` : ''}`
                    : `Class Students: ${viewSummary.totalStudents}${viewSummary.specialStudentsCount > 0 ? ` (+${viewSummary.specialStudentsCount} Special)` : ''} · Submitted Subjects: ${viewSummary.completedSubjects} / ${viewSummary.totalSubjects}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewClassId(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {!viewSummary.isGenerated ? (
                <>
                  {isClassResultGenerated(
                    db,
                    activeSession,
                    activeTerm,
                    viewSummary.schoolClass.id
                  ) && (
                    <div className="rounded-lg border border-orange-300 bg-orange-50 p-4 text-xs flex flex-wrap items-center justify-between gap-3 text-orange-950">
                      <div className="flex items-start gap-2.5">
                        <Lock className="h-4 w-4 shrink-0 text-orange-600 mt-0.5" />
                        <div>
                          <p className="font-bold">Class is currently locked as Generated</p>
                          <p className="text-[11px] text-orange-800">
                            Score editing is locked because a generated status was saved for this class while scores are incomplete. Re-open the class to unlock editing.
                          </p>
                        </div>
                      </div>
                      {canPublish && (
                        <button
                          type="button"
                          onClick={() => {
                            unpublishClassResult(
                              activeSession,
                              activeTerm,
                              viewSummary.schoolClass.id
                            );
                          }}
                          className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-600 cursor-pointer shrink-0"
                        >
                          RE-OPEN CLASS
                        </button>
                      )}
                    </div>
                  )}
                  <div
                    className={`rounded-lg border p-4 text-xs flex items-start gap-3 ${
                      viewSummary.isComplete
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-amber-200 bg-amber-50 text-amber-900'
                    }`}
                  >
                    {viewSummary.isComplete ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
                    ) : (
                      <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
                    )}
                    <div className="space-y-1">
                      <p className="font-bold">
                        {viewSummary.isComplete
                          ? 'All subject scores are complete and ready to generate.'
                          : 'Result is incomplete and cannot be generated or checked yet.'}
                      </p>
                      {!viewSummary.isComplete && viewSummary.incompleteReasons.length > 0 && (
                        <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                          {viewSummary.incompleteReasons.slice(0, 6).map((reason) => (
                            <li key={reason}>{reason}</li>
                          ))}
                          {viewSummary.incompleteReasons.length > 6 && (
                            <li>
                              ...and {viewSummary.incompleteReasons.length - 6} more item(s)
                            </li>
                          )}
                        </ul>
                      )}
                    </div>
                  </div>

                  {viewSummary.subjectCompletion.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-400">
                      No subjects are assigned to {viewSummary.schoolClass.name} yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-y border-slate-200 bg-slate-50 text-slate-600">
                          <th className="py-2.5 px-3">Subject</th>
                          <th className="py-2.5 px-3 text-center">Offering Students</th>
                          <th className="py-2.5 px-3 text-center">Scores Entered</th>
                          <th className="py-2.5 px-3 text-center">Sheet Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {viewSummary.subjectCompletion.map((sub) => (
                          <tr key={sub.subjectId}>
                            <td className="py-2.5 px-3 font-semibold text-slate-800">
                              {sub.subjectName}
                            </td>
                            <td className="py-2.5 px-3 text-center">{sub.offeringCount}</td>
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={
                                  sub.missingStudents > 0
                                    ? 'font-bold text-rose-600'
                                    : 'font-semibold text-emerald-700'
                                }
                              >
                                {sub.scoredCount} / {sub.offeringCount}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={`inline-block rounded px-2 py-0.5 text-[10.5px] font-bold text-white ${
                                  sub.status === 'Submitted' && sub.missingStudents === 0
                                    ? 'bg-emerald-600'
                                    : sub.status === 'Draft'
                                      ? 'bg-amber-500'
                                      : 'bg-rose-500'
                                }`}
                              >
                                {sub.status === 'Submitted' && sub.missingStudents > 0
                                  ? `Submitted (${sub.missingStudents} missing)`
                                  : sub.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    </div>
                  )}
                </>
              ) : viewSummary.studentResults.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  No active students enrolled in this class yet.
                </p>
              ) : (
                <div className="space-y-6">
                  {viewSummary.regularStudentResults.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-y border-slate-200 bg-slate-50 text-slate-600">
                            <th className="py-2.5 px-3">Pos</th>
                            <th className="py-2.5 px-3">Reg No</th>
                            <th className="py-2.5 px-3">Student Name</th>
                            <th className="py-2.5 px-3 text-right">Subjects Scored</th>
                            <th className="py-2.5 px-3 text-right">Total Score</th>
                            <th className="py-2.5 px-3 text-right">Average %</th>
                            <th className="py-2.5 px-3 text-center">Grade</th>
                            <th className="py-2.5 px-3 text-center">Verdict</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 tabular-nums">
                          {viewSummary.regularStudentResults.map((res) => (
                            <tr key={res.student.id}>
                              <td className="py-2.5 px-3 font-bold text-teal-700">
                                {res.student.resultSetting.exemptFromPosition || res.position <= 0
                                  ? '—'
                                  : formatOrdinal(res.position)}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-500">
                                {res.student.serialNumber}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-800">
                                {res.fullName}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                {res.subjectsWithScores} / {res.subjectsOffered}
                              </td>
                              <td className="py-2.5 px-3 text-right font-semibold">
                                {res.totalScore}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold">
                                {res.average}%
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold">
                                {res.subjectsWithScores > 0 ? res.overallGrade.grade : '-'}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span
                                  className={`font-semibold ${
                                    res.subjectsWithScores === 0
                                      ? 'text-slate-400'
                                      : res.passed
                                        ? 'text-emerald-600'
                                        : 'text-rose-600'
                                  }`}
                                >
                                  {res.subjectsWithScores === 0
                                    ? 'NO SCORES'
                                    : res.passed
                                      ? 'PASS'
                                      : 'FAIL'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {viewSummary.specialStudentResults.length > 0 && (
                    <div className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/40 p-3.5">
                      <div>
                        <h4 className="font-display text-xs font-bold uppercase tracking-wide text-indigo-900">
                          Special Students — Graded Separately ({viewSummary.specialStudentResults.length})
                        </h4>
                        <p className="text-[11px] text-indigo-700">
                          Included in {viewSummary.schoolClass.name}, excluded from class result rankings and averages, with no position.
                        </p>
                      </div>
                      <div className="overflow-x-auto bg-white rounded border border-indigo-100">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                              <th className="py-2 px-3">Reg No</th>
                              <th className="py-2 px-3">Student Name</th>
                              <th className="py-2 px-3 text-right">Subjects Scored</th>
                              <th className="py-2 px-3 text-right">Total Score</th>
                              <th className="py-2 px-3 text-right">Average %</th>
                              <th className="py-2 px-3 text-center">Special Grade</th>
                              <th className="py-2 px-3 text-center">Verdict</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 tabular-nums">
                            {viewSummary.specialStudentResults.map((res) => (
                              <tr key={res.student.id}>
                                <td className="py-2 px-3 font-mono text-slate-500">
                                  {res.student.serialNumber}
                                </td>
                                <td className="py-2 px-3 font-semibold text-slate-800">
                                  {res.fullName}
                                  <span className="ml-1.5 rounded border border-indigo-200 bg-indigo-50 px-1 py-0.5 text-[9px] font-bold text-indigo-700">
                                    SPECIAL
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-right">
                                  {res.subjectsWithScores} / {res.subjectsOffered}
                                </td>
                                <td className="py-2 px-3 text-right font-semibold">
                                  {res.totalScore}
                                </td>
                                <td className="py-2 px-3 text-right font-bold">
                                  {res.average}%
                                </td>
                                <td className="py-2 px-3 text-center font-bold text-indigo-700">
                                  {res.subjectsWithScores > 0 ? res.overallGrade.grade : '-'}
                                </td>
                                <td className="py-2 px-3 text-center">
                                  <span
                                    className={`font-semibold ${
                                      res.subjectsWithScores === 0
                                        ? 'text-slate-400'
                                        : res.passed
                                          ? 'text-emerald-600'
                                          : 'text-rose-600'
                                    }`}
                                  >
                                    {res.subjectsWithScores === 0
                                      ? 'NO SCORES'
                                      : res.passed
                                        ? 'PASS'
                                        : 'FAIL'}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 sm:px-6 py-3">
              {viewSummary.isGenerated ? (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setViewClassId(null);
                      setActivePage('check-result');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Check Report Cards
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewClassId(null);
                      setActivePage('broadsheet');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:underline cursor-pointer"
                  >
                    Open Broadsheet
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setViewClassId(null);
                      setActivePage('subject-assess');
                    }}
                    className="rounded-lg border border-teal-500 bg-white px-3.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 cursor-pointer"
                  >
                    Go to Score Entry
                  </button>
                  {isClassResultGenerated(
                    db,
                    activeSession,
                    activeTerm,
                    viewSummary.schoolClass.id
                  ) && canPublish ? (
                    <button
                      type="button"
                      onClick={() => {
                        unpublishClassResult(
                          activeSession,
                          activeTerm,
                          viewSummary.schoolClass.id
                        );
                        setViewClassId(null);
                      }}
                      className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-600 cursor-pointer"
                    >
                      Re-Open Class Now
                    </button>
                  ) : (
                    viewSummary.isComplete &&
                    canPublish && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = generateClassResult(
                            activeSession,
                            activeTerm,
                            viewSummary.schoolClass.id
                          );
                          if (res.ok) {
                            setViewClassId(null);
                          }
                        }}
                        className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        Generate Result Now
                      </button>
                    )
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => setViewClassId(null)}
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
