import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download, Lock, Printer } from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { TermName } from '../../../types/portal';
import { computeClassResults, exportRowsToCsv, formatOrdinal } from '../../../utils/examEngine';

export const BroadsheetPage: React.FC = () => {
  const { db, session: authSession, currentStaff, setActivePage } = usePortal();
  const isAdmin = authSession?.role === 'admin';

  const availableClasses = useMemo(() => {
    if (isAdmin) return db.classes;
    if (!currentStaff) return [];
    return db.classes.filter(
      (c) =>
        db.classTeacherAllocations.some((ct) => ct.classId === c.id && ct.staffId === currentStaff.id) ||
        db.subjectAllocations.some((sa) => sa.classId === c.id && sa.staffId === currentStaff.id)
    );
  }, [db.classes, db.classTeacherAllocations, db.subjectAllocations, isAdmin, currentStaff]);

  const [session, setSession] = useState(db.schoolInfo.activeSession);
  const [term, setTerm] = useState<TermName>(db.schoolInfo.activeTerm);
  const initialGeneratedClassId = useMemo(() => {
    const firstGen = availableClasses.find(
      (c) =>
        computeClassResults(db, db.schoolInfo.activeSession, db.schoolInfo.activeTerm, c.id)
          ?.isGenerated
    );
    return firstGen?.id || availableClasses[0]?.id || '';
  }, [db, availableClasses]);
  const [classId, setClassId] = useState(initialGeneratedClassId);
  const [subclass, setSubclass] = useState('ALL');
  const [showMatrix, setShowMatrix] = useState(false);

  useEffect(() => {
    if (availableClasses.length > 0 && !availableClasses.some((c) => c.id === classId)) {
      setClassId(availableClasses[0].id);
    }
  }, [availableClasses, classId]);

  const selectedClass = db.classes.find((c) => c.id === classId);

  const classStatusById = useMemo(() => {
    const map: Record<string, { isComplete: boolean; isGenerated: boolean }> = {};
    for (const c of availableClasses) {
      const s = computeClassResults(db, session, term, c.id);
      map[c.id] = {
        isComplete: Boolean(s?.isComplete),
        isGenerated: Boolean(s?.isGenerated),
      };
    }
    return map;
  }, [db, session, term, availableClasses]);

  const selectedClassSummary = useMemo(() => {
    if (!classId) return null;
    return computeClassResults(db, session, term, classId, subclass);
  }, [db, session, term, classId, subclass]);

  const summary = showMatrix && selectedClassSummary?.isGenerated ? selectedClassSummary : null;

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
    const toRow = (res: (typeof summary.studentResults)[number], isSpec: boolean): (string | number)[] => [
      isSpec || res.student.resultSetting.exemptFromPosition || res.position <= 0
        ? '-'
        : formatOrdinal(res.position),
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
    ];
    const rows: (string | number)[][] = summary.regularStudentResults.map((res) =>
      toRow(res, false)
    );
    if (summary.specialStudentResults.length > 0) {
      rows.push([]);
      rows.push(['SPECIAL STUDENTS (GRADED SEPARATELY — NO CLASS POSITION)']);
      summary.specialStudentResults.forEach((res) => rows.push(toRow(res, true)));
    }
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
                {availableClasses.length === 0 ? (
                  <option value="">No classes available</option>
                ) : (
                  availableClasses.map((c) => {
                    const st = classStatusById[c.id];
                    return (
                      <option key={c.id} value={c.id}>
                        {c.name} ({st?.isGenerated ? 'Generated' : 'Not Generated'})
                      </option>
                    );
                  })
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

            {db.classes.length === 0 ? (
              <p className="text-center text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                No classes created yet. Add a class under Admin Panel → Class first.
              </p>
            ) : selectedClassSummary && !selectedClassSummary.isGenerated ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 space-y-1.5">
                <p className="font-bold flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-amber-700" />
                  Broadsheet Locked — {selectedClassSummary.schoolClass.name} Not Generated Yet
                </p>
                <p className="text-[11px] text-amber-800">
                  {selectedClassSummary.isComplete
                    ? 'All subject scores are complete. Generate this class result on Generate Result before opening its Broadsheet.'
                    : `Complete & submit all subject scores (${selectedClassSummary.completedSubjects}/${selectedClassSummary.totalSubjects} submitted) and generate the result first.`}
                </p>
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
            {selectedClassSummary && !selectedClassSummary.isGenerated ? (
              <button
                type="button"
                onClick={() =>
                  setActivePage(selectedClassSummary.isComplete ? 'generate-result' : 'subject-assess')
                }
                className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
              >
                {selectedClassSummary.isComplete ? 'Go to Generate Result →' : 'Go to Score Entry →'}
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              disabled={!classId || !selectedClassSummary?.isGenerated}
              onClick={() => setShowMatrix(true)}
              className="rounded bg-[#8BC34A] px-5 py-2 text-xs font-bold tracking-wide text-white shadow-xs hover:bg-[#7cb342] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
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
            {summary && (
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
            )}
          </div>

          {!summary ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-8 text-center text-xs text-amber-900">
              This class result is no longer generated. Complete all scores and generate it again on Generate Result.
            </div>
          ) : (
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
                  {summary.specialStudentsCount > 0 && (
                    <span className="ml-1.5 text-indigo-700 font-semibold">
                      · {summary.specialStudentsCount} Special Student(s) graded separately below
                    </span>
                  )}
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
                    {summary.regularStudentResults.length === 0 ? (
                      <tr>
                        <td
                          colSpan={classSubjects.length + 7}
                          className="py-10 text-center text-slate-400"
                        >
                          No regular class students found for this class selection.
                        </td>
                      </tr>
                    ) : (
                      summary.regularStudentResults.map((res) => (
                        <tr key={res.student.id} className="hover:bg-slate-50">
                          <td className="sticky left-0 bg-white border border-slate-200 px-2.5 py-2 font-bold text-teal-700">
                            {res.student.resultSetting.exemptFromPosition || res.position <= 0
                              ? '—'
                              : formatOrdinal(res.position)}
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
                            const isFailScore = hasScore && line.total < 40;
                            return (
                              <td
                                key={sub.id}
                                className={`border border-slate-200 px-2 py-2 text-center ${
                                  isFailScore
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

              {summary.specialStudentResults.length > 0 && (
                <div className="mt-6 pt-5 border-t border-slate-200 space-y-3">
                  <div>
                    <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-indigo-800">
                      Special Students — {summary.schoolClass.name} (Graded Separately · No Class Position)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Excluded from regular class rankings and class averages; evaluated individually on the Special Grading scale.
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-[11px] tabular-nums">
                      <thead>
                        <tr className="bg-indigo-950 text-white">
                          <th className="sticky left-0 z-10 bg-indigo-950 border border-indigo-800 px-2.5 py-2 text-left min-w-[160px]">
                            Student Name
                          </th>
                          <th className="border border-indigo-800 px-2 py-2 text-left">Reg No</th>
                          {classSubjects.map((sub) => (
                            <th
                              key={sub.id}
                              title={sub.name}
                              className="border border-indigo-800 px-2 py-2 text-center whitespace-nowrap"
                            >
                              {sub.shortForm}
                            </th>
                          ))}
                          <th className="border border-indigo-800 px-2.5 py-2 text-right bg-indigo-900">
                            Total
                          </th>
                          <th className="border border-indigo-800 px-2.5 py-2 text-right bg-indigo-900">
                            Avg %
                          </th>
                          <th className="border border-indigo-800 px-2 py-2 text-center bg-indigo-900">
                            Special Grade
                          </th>
                          <th className="border border-indigo-800 px-2 py-2 text-center bg-indigo-900">
                            Verdict
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {summary.specialStudentResults.map((res) => (
                          <tr key={res.student.id} className="hover:bg-indigo-50/40">
                            <td className="sticky left-0 bg-white border border-slate-200 px-2.5 py-2 font-semibold text-slate-800 whitespace-nowrap">
                              {res.fullName}
                              <span className="ml-1.5 rounded border border-indigo-200 bg-indigo-50 px-1 py-0.5 text-[9px] font-bold text-indigo-700">
                                SPECIAL
                              </span>
                            </td>
                            <td className="border border-slate-200 px-2 py-2 font-mono text-slate-500 whitespace-nowrap">
                              {res.student.serialNumber}
                            </td>
                            {classSubjects.map((sub) => {
                              const line = res.subjectLines.find(
                                (l) => l.subjectId === sub.id
                              );
                              const hasScore = line && line.grade !== '-';
                              const isFailScore = hasScore && line.grade === 'S6';
                              return (
                                <td
                                  key={sub.id}
                                  className={`border border-slate-200 px-2 py-2 text-center ${
                                    isFailScore
                                      ? 'bg-rose-50 font-semibold text-rose-700'
                                      : ''
                                  }`}
                                >
                                  {hasScore ? (
                                    <div>
                                      <span className="font-semibold">{line.total}</span>
                                      <span className="ml-1 text-[9px] text-indigo-500">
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
                            <td className="border border-slate-200 bg-slate-50 px-2 py-2 text-center font-bold text-indigo-700">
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
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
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
