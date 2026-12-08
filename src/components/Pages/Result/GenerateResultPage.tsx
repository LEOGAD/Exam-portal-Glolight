import React, { useMemo, useState } from 'react';
import { Eye, Search, X } from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { ComputedClassSummary, computeClassResults, formatOrdinal } from '../../../utils/examEngine';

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

  const [viewSummary, setViewSummary] = useState<ComputedClassSummary | null>(null);

  const activeSession = db.schoolInfo.activeSession;
  const activeTerm = db.schoolInfo.activeTerm;

  const classSummaries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.classes
      .map((c) => computeClassResults(db, activeSession, activeTerm, c.id))
      .filter((item): item is ComputedClassSummary => Boolean(item))
      .filter((item) =>
        !q ? true : item.schoolClass.name.toLowerCase().includes(q)
      );
  }, [db, activeSession, activeTerm, search]);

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

      {/* Top Mint Banner matching Screenshot 8 */}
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
      </div>

      {/* Table Card matching Screenshot 8 */}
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

        <div className="overflow-x-auto">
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
                <th className="py-3 px-2">View</th>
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
                classSummaries.slice(0, pageSize).map((item) => (
                  <tr key={item.schoolClass.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-2 text-left font-medium text-slate-700">
                      {item.schoolClass.name}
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
                        className={`inline-block rounded px-2.5 py-0.5 text-[11px] font-bold text-white ${
                          item.isGenerated ? 'bg-emerald-600' : 'bg-[#EF4444]'
                        }`}
                      >
                        {item.isGenerated ? 'Ready' : 'Not Ready'}
                      </span>
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewSummary(item)}
                          className="rounded bg-[#52C4A9] px-3 py-1.5 text-[10.5px] font-bold text-white hover:bg-[#40b398] cursor-pointer"
                        >
                          VIEW
                        </button>
                        {!canPublish ? (
                          <span className="rounded bg-slate-100 px-2.5 py-1.5 text-[10.5px] font-semibold text-slate-500">
                            Admin Approval
                          </span>
                        ) : item.isGenerated ? (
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
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              generateClassResult(
                                activeSession,
                                activeTerm,
                                item.schoolClass.id
                              )
                            }
                            className="rounded bg-[#F08080] px-3 py-1.5 text-[10.5px] font-bold text-white hover:bg-rose-500 cursor-pointer"
                          >
                            GENERATE
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="text-xs text-slate-500 tabular-nums">
          Showing {classSummaries.length === 0 ? 0 : 1} to{' '}
          {Math.min(pageSize, classSummaries.length)} of {classSummaries.length} entries
        </div>
      </div>

      {/* View Class Result Assembly Modal */}
      {viewSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-800">
                  {viewSummary.schoolClass.name} — Assembled Results ({activeSession} {activeTerm})
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  Students: {viewSummary.totalStudents} · Class Avg: {viewSummary.classAverage}% · Pass Rate: {viewSummary.percentPass}%
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewSummary(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {viewSummary.studentResults.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  No active students enrolled in this class yet.
                </p>
              ) : (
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
                    {viewSummary.studentResults.map((res) => (
                      <tr key={res.student.id}>
                        <td className="py-2.5 px-3 font-bold text-teal-700">
                          {formatOrdinal(res.position)}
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
              )}
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3">
              <button
                type="button"
                onClick={() => {
                  setViewSummary(null);
                  setActivePage('broadsheet');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                Open Full Master Broadsheet
              </button>
              <button
                type="button"
                onClick={() => setViewSummary(null)}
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
