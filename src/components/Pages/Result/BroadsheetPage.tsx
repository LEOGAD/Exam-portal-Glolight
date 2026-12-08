import React, { useMemo, useState } from 'react';
import { ArrowLeft, Download, Printer } from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { TermName } from '../../../types/portal';
import { computeClassResults, exportRowsToCsv, formatOrdinal } from '../../../utils/examEngine';

export const BroadsheetPage: React.FC = () => {
  const { db } = usePortal();

  const [session, setSession] = useState(db.schoolInfo.activeSession);
  const [term, setTerm] = useState<TermName>(db.schoolInfo.activeTerm);
  const [classId, setClassId] = useState(db.classes[8]?.id || db.classes[0]?.id || '');
  const [subclass, setSubclass] = useState('ALL');
  const [showMatrix, setShowMatrix] = useState(false);

  const selectedClass = db.classes.find((c) => c.id === classId);

  const summary = useMemo(() => {
    if (!showMatrix || !classId) return null;
    return computeClassResults(db, session, term, classId, subclass);
  }, [showMatrix, db, session, term, classId, subclass]);

  const classSubjects = useMemo(() => {
    if (!selectedClass) return [];
    return selectedClass.subjectIds
      .map((id) => db.subjects.find((s) => s.id === id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [selectedClass, db.subjects]);

  const handleExportCsv = () => {
    if (!summary) return;
    const headers = [
      'Position',
      'Reg No',
      'Student Name',
      ...classSubjects.map((s) => s.shortForm),
      'Total',
      'Average %',
      'Grade',
      'Status',
    ];
    const rows = summary.studentResults.map((res) => [
      formatOrdinal(res.position),
      res.student.serialNumber,
      res.fullName,
      ...classSubjects.map((sub) => {
        const line = res.subjectLines.find((l) => l.subjectId === sub.id);
        return line && line.grade !== '-' ? line.total : '-';
      }),
      res.totalScore,
      res.average,
      res.subjectsWithScores > 0 ? res.overallGrade.grade : '-',
      res.subjectsWithScores === 0 ? 'NO SCORES' : res.passed ? 'PASS' : 'FAIL',
    ]);
    exportRowsToCsv(
      `broadsheet-${summary.schoolClass.name}-${session}-${term}.csv`,
      headers,
      rows
    );
  };

  return (
    <div className="space-y-5">
      <div className="no-print">
        <h1 className="font-display text-xl font-bold text-slate-800">Broadsheet</h1>
        <p className="mt-0.5 text-xs text-slate-500">Broadsheet</p>
      </div>

      {!showMatrix ? (
        /* Centered Broadsheet Selector Card matching Screenshot 9 */
        <div className="mx-auto mt-6 max-w-xl rounded-xl border border-slate-200/80 bg-white p-8 shadow-md">
          <h2 className="font-display text-base font-bold tracking-wider text-slate-700 border-b border-slate-100 pb-4">
            BROADSHEET
          </h2>

          <div className="mt-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-3">
              <label className="w-28 shrink-0 text-xs font-semibold text-slate-700">
                Session:
              </label>
              <select
                value={session}
                onChange={(e) => setSession(e.target.value)}
                className="flex-1 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 focus:border-teal-500 focus:outline-none"
              >
                {db.schoolInfo.availableSessions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-3">
              <label className="w-28 shrink-0 text-xs font-semibold text-slate-700">
                Term:
              </label>
              <select
                value={term}
                onChange={(e) => setTerm(e.target.value as TermName)}
                className="flex-1 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 focus:border-teal-500 focus:outline-none"
              >
                <option value="1st Term">1st Term</option>
                <option value="2nd Term">2nd Term</option>
                <option value="3rd Term">3rd Term</option>
              </select>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-3">
              <label className="w-28 shrink-0 text-xs font-semibold text-slate-700">
                Class:
              </label>
              <select
                value={classId}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setSubclass('ALL');
                }}
                className="flex-1 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 focus:border-teal-500 focus:outline-none"
              >
                {db.classes.length === 0 ? (
                  <option value="">No classes available</option>
                ) : (
                  db.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-3">
              <label className="w-28 shrink-0 text-xs font-semibold text-slate-700">
                Subclass:
              </label>
              <select
                value={subclass}
                onChange={(e) => setSubclass(e.target.value)}
                className="flex-1 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 focus:border-teal-500 focus:outline-none"
              >
                <option value="ALL">ALL SUBCLASSES</option>
                <option value="NONE">NONE</option>
                {(selectedClass?.subclasses || []).map((sc) => (
                  <option key={sc} value={sc}>
                    {sc}
                  </option>
                ))}
              </select>
            </div>

            {db.classes.length === 0 && (
              <p className="text-center text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                No classes created yet. Add a class under Admin Panel → Class first.
              </p>
            )}
          </div>

          <div className="mt-6 flex justify-end border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={!classId}
              onClick={() => setShowMatrix(true)}
              className="rounded bg-[#8BC34A] px-5 py-2 text-xs font-bold tracking-wide text-white shadow-xs hover:bg-[#7cb342] disabled:opacity-40 transition-colors cursor-pointer"
            >
              GET BROADSHEET
            </button>
          </div>
        </div>
      ) : (
        /* Full Master Broadsheet Matrix */
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs">
            <button
              type="button"
              onClick={() => setShowMatrix(false)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Change Class / Term
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Broadsheet
              </button>
            </div>
          </div>

          {summary && (
            <div className="print-container rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="text-center border-b border-slate-200 pb-4 mb-4">
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  {db.schoolInfo.name}
                </h2>
                <p className="text-xs font-semibold text-teal-700">
                  MASTER ACADEMIC BROADSHEET — {summary.schoolClass.name} ({session} · {term})
                </p>
                <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  Students: {summary.totalStudents} · Class Avg: {summary.classAverage}% · Pass Avg: {summary.passAverage}% · Pass Rate: {summary.percentPass}%
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[11px] tabular-nums">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="sticky left-0 z-10 bg-slate-900 border border-slate-700 px-2.5 py-2 text-left">
                        Pos
                      </th>
                      <th className="sticky left-10 z-10 bg-slate-900 border border-slate-700 px-2.5 py-2 text-left min-w-[160px]">
                        Student Name
                      </th>
                      <th className="border border-slate-700 px-2 py-2 text-left">Reg No</th>
                      {classSubjects.map((sub) => (
                        <th
                          key={sub.id}
                          title={sub.name}
                          className="border border-slate-700 px-2 py-2 text-center whitespace-nowrap"
                        >
                          {sub.shortForm}
                        </th>
                      ))}
                      <th className="border border-slate-700 px-2.5 py-2 text-right bg-slate-800">
                        Total
                      </th>
                      <th className="border border-slate-700 px-2.5 py-2 text-right bg-slate-800">
                        Avg %
                      </th>
                      <th className="border border-slate-700 px-2 py-2 text-center bg-slate-800">
                        Grade
                      </th>
                      <th className="border border-slate-700 px-2 py-2 text-center bg-slate-800">
                        Verdict
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.studentResults.length === 0 ? (
                      <tr>
                        <td
                          colSpan={classSubjects.length + 7}
                          className="py-10 text-center text-slate-400"
                        >
                          No students found for this class selection.
                        </td>
                      </tr>
                    ) : (
                      summary.studentResults.map((res) => (
                        <tr key={res.student.id} className="hover:bg-slate-50">
                          <td className="sticky left-0 bg-white border border-slate-200 px-2.5 py-2 font-bold text-teal-700">
                            {formatOrdinal(res.position)}
                          </td>
                          <td className="sticky left-10 bg-white border border-slate-200 px-2.5 py-2 font-semibold text-slate-800 whitespace-nowrap">
                            {res.fullName}
                          </td>
                          <td className="border border-slate-200 px-2 py-2 font-mono text-slate-500 whitespace-nowrap">
                            {res.student.serialNumber}
                          </td>
                          {classSubjects.map((sub) => {
                            const line = res.subjectLines.find(
                              (l) => l.subjectId === sub.id
                            );
                            const hasScore = line && line.grade !== '-';
                            return (
                              <td
                                key={sub.id}
                                className={`border border-slate-200 px-2 py-2 text-center ${
                                  hasScore && line.total < 40
                                    ? 'bg-rose-50 font-semibold text-rose-700'
                                    : ''
                                }`}
                              >
                                {hasScore ? (
                                  <div>
                                    <span className="font-semibold">{line.total}</span>
                                    <span className="ml-1 text-[9px] text-slate-400">
                                      {line.grade}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>
                            );
                          })}
                          <td className="border border-slate-200 bg-slate-50 px-2.5 py-2 text-right font-bold">
                            {res.totalScore}
                          </td>
                          <td className="border border-slate-200 bg-slate-50 px-2.5 py-2 text-right font-bold text-slate-900">
                            {res.average}%
                          </td>
                          <td className="border border-slate-200 bg-slate-50 px-2 py-2 text-center font-bold">
                            {res.subjectsWithScores > 0 ? res.overallGrade.grade : '-'}
                          </td>
                          <td className="border border-slate-200 bg-slate-50 px-2 py-2 text-center font-bold">
                            <span
                              className={
                                res.subjectsWithScores === 0
                                  ? 'text-slate-400'
                                  : res.passed
                                    ? 'text-emerald-600'
                                    : 'text-rose-600'
                              }
                            >
                              {res.subjectsWithScores === 0
                                ? 'PENDING'
                                : res.passed
                                  ? 'PASS'
                                  : 'FAIL'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      <p className="no-print pt-4 text-center font-display text-xs font-bold tracking-wider text-[#20C997]">
        {db.schoolInfo.name}.
      </p>
    </div>
  );
};
