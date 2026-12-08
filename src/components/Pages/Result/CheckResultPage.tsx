import React, { useMemo, useState } from 'react';
import { Award, Printer, Search } from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { TermName } from '../../../types/portal';
import {
  computeClassResults,
  formatOrdinal,
  getStudentFullName,
  makeStudentTermKey,
} from '../../../utils/examEngine';

export const CheckResultPage: React.FC = () => {
  const { db } = usePortal();

  const [session, setSession] = useState(db.schoolInfo.activeSession);
  const [term, setTerm] = useState<TermName>(db.schoolInfo.activeTerm);
  const [classId, setClassId] = useState(db.classes[8]?.id || db.classes[0]?.id || '');
  const [studentId, setStudentId] = useState(db.students[0]?.id || '');
  const [serialSearch, setSerialSearch] = useState('');

  const classStudents = useMemo(
    () => db.students.filter((s) => s.classId === classId && s.mode === 'Active'),
    [db.students, classId]
  );

  const handleSerialLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const q = serialSearch.trim().toLowerCase();
    if (!q) return;
    const found = db.students.find(
      (s) =>
        s.serialNumber.toLowerCase() === q ||
        getStudentFullName(s).toLowerCase().includes(q)
    );
    if (found) {
      setClassId(found.classId);
      setStudentId(found.id);
    }
  };

  const activeStudentId =
    classStudents.some((s) => s.id === studentId)
      ? studentId
      : classStudents[0]?.id || '';

  const classSummary = useMemo(
    () => computeClassResults(db, session, term, classId),
    [db, session, term, classId]
  );

  const studentResult = useMemo(
    () => classSummary?.studentResults.find((r) => r.student.id === activeStudentId) || null,
    [classSummary, activeStudentId]
  );

  const behaviour = activeStudentId
    ? db.behaviours[makeStudentTermKey(session, term, activeStudentId)]
    : undefined;

  const remark = activeStudentId
    ? db.remarks[makeStudentTermKey(session, term, activeStudentId)]
    : undefined;

  const autoHeadRemark = useMemo(() => {
    if (!studentResult) return '';
    if (remark?.headTeacherRemark) return remark.headTeacherRemark;
    if (!db.headSettings.autoGenerateHeadRemark) return '';
    const bracket = db.headSettings.remarkBrackets.find(
      (b) => studentResult.average >= b.minAvg && studentResult.average <= b.maxAvg
    );
    return bracket?.remark || '';
  }, [studentResult, remark, db.headSettings]);

  const classTeacher = db.classTeacherAllocations.find(
    (ct) => ct.classId === classId
  );
  const classTeacherObj = classTeacher
    ? db.staff.find((s) => s.id === classTeacher.staffId)
    : null;

  const gradeRules = classSummary
    ? db.gradeSettings[classSummary.schoolClass.group] || db.gradeSettings.PRIMARY
    : db.gradeSettings.PRIMARY;

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-800">
            Check Result (Termly Report Card)
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            A-School Result / Check Result
          </p>
        </div>
        {studentResult && (
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print Report Card
          </button>
        )}
      </div>

      {/* Lookup Controls */}
      <div className="no-print grid grid-cols-1 gap-3 lg:grid-cols-12 rounded-xl border border-slate-200 bg-white p-4 shadow-xs text-xs">
        <div className="lg:col-span-2">
          <label className="block font-semibold text-slate-600 mb-1">Session</label>
          <select
            value={session}
            onChange={(e) => setSession(e.target.value)}
            className="w-full rounded border border-slate-200 px-2.5 py-2"
          >
            {db.schoolInfo.availableSessions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="lg:col-span-2">
          <label className="block font-semibold text-slate-600 mb-1">Term</label>
          <select
            value={term}
            onChange={(e) => setTerm(e.target.value as TermName)}
            className="w-full rounded border border-slate-200 px-2.5 py-2"
          >
            <option value="1st Term">1st Term</option>
            <option value="2nd Term">2nd Term</option>
            <option value="3rd Term">3rd Term</option>
          </select>
        </div>
        <div className="lg:col-span-2">
          <label className="block font-semibold text-slate-600 mb-1">Class</label>
          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="w-full rounded border border-slate-200 px-2.5 py-2"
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
        <div className="lg:col-span-3">
          <label className="block font-semibold text-slate-600 mb-1">Select Student</label>
          <select
            value={activeStudentId}
            onChange={(e) => setStudentId(e.target.value)}
            className="w-full rounded border border-slate-200 px-2.5 py-2"
          >
            {classStudents.length === 0 ? (
              <option value="">No students in class</option>
            ) : (
              classStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {getStudentFullName(s)} ({s.serialNumber})
                </option>
              ))
            )}
          </select>
        </div>
        <form onSubmit={handleSerialLookup} className="lg:col-span-3">
          <label className="block font-semibold text-slate-600 mb-1">
            Quick Lookup by Serial No / Name
          </label>
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={serialSearch}
                onChange={(e) => setSerialSearch(e.target.value)}
                placeholder="e.g. S/25/0054"
                className="w-full rounded border border-slate-200 pl-8 pr-2 py-2 font-mono"
              />
            </div>
            <button
              type="submit"
              className="rounded bg-slate-900 px-3 py-2 font-semibold text-white cursor-pointer"
            >
              Find
            </button>
          </div>
        </form>
      </div>

      {/* Report Card Sheet */}
      {!studentResult ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
          Select a class and student with enrolled subjects to view their official Termly Report Card.
        </div>
      ) : studentResult.student.resultSetting.holdResult ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-10 text-center">
          <p className="font-display text-base font-bold text-amber-900">
            Result Withheld by Administration
          </p>
          <p className="mt-1 text-xs text-amber-800">
            {studentResult.student.resultSetting.specialNote ||
              'Please contact the school bursar or administrator for clearance.'}
          </p>
        </div>
      ) : (
        <div className="print-container mx-auto max-w-5xl rounded-xl border-2 border-slate-300 bg-white p-6 sm:p-8 shadow-sm text-xs">
          {/* School Header */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b-2 border-slate-800 pb-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-[#2DD4BF]">
                <Award className="h-9 w-9" />
              </div>
              <div>
                <h2 className="font-display text-xl font-extrabold tracking-tight text-slate-900">
                  {db.schoolInfo.name}
                </h2>
                <p className="text-[11px] font-medium text-slate-600">
                  {db.schoolInfo.address}
                </p>
                <p className="mt-0.5 text-[11px] italic text-teal-700 font-semibold">
                  Motto: {db.schoolInfo.motto} · Tel: {db.schoolInfo.phone}
                </p>
              </div>
            </div>
            <div className="text-center sm:text-right">
              <span className="inline-block rounded bg-slate-900 px-3 py-1 font-display text-xs font-bold tracking-wider text-white">
                TERMLY REPORT SHEET
              </span>
              <p className="mt-1.5 font-mono text-xs font-bold text-slate-700 tabular-nums">
                {session} · {term.toUpperCase()}
              </p>
            </div>
          </div>

          {/* Student Biodata Grid */}
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-slate-300 bg-slate-50/70 p-3.5 text-[11.5px]">
            <div>
              <span className="text-slate-500">STUDENT NAME:</span>
              <p className="font-bold text-slate-900">{studentResult.fullName}</p>
            </div>
            <div>
              <span className="text-slate-500">ADMISSION / REG NO:</span>
              <p className="font-mono font-bold text-slate-900">
                {studentResult.student.serialNumber}
              </p>
            </div>
            <div>
              <span className="text-slate-500">CLASS:</span>
              <p className="font-bold text-slate-900">
                {classSummary?.schoolClass.name}{' '}
                {studentResult.student.subclass !== 'NONE'
                  ? `(${studentResult.student.subclass})`
                  : ''}
              </p>
            </div>
            <div>
              <span className="text-slate-500">GENDER / AGE:</span>
              <p className="font-bold text-slate-900">{studentResult.student.gender}</p>
            </div>
            <div>
              <span className="text-slate-500">TOTAL SCORE OBTAINED:</span>
              <p className="font-bold text-slate-900 tabular-nums">
                {studentResult.totalScore} / {studentResult.subjectsOffered * 100}
              </p>
            </div>
            <div>
              <span className="text-slate-500">OVERALL AVERAGE:</span>
              <p className="font-bold text-teal-700 tabular-nums">
                {studentResult.average}%
              </p>
            </div>
            <div>
              <span className="text-slate-500">CLASS POSITION:</span>
              <p className="font-bold text-slate-900 tabular-nums">
                {studentResult.student.resultSetting.exemptFromPosition
                  ? 'Exempt'
                  : `${formatOrdinal(studentResult.position)} out of ${
                      classSummary?.totalStudents || 0
                    }`}
              </p>
            </div>
            <div>
              <span className="text-slate-500">RESULT VERDICT:</span>
              <p
                className={`font-bold ${
                  studentResult.passed ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {studentResult.subjectsWithScores === 0
                  ? 'PENDING'
                  : studentResult.passed
                    ? 'PASSED / PROMOTED'
                    : 'NEEDS IMPROVEMENT'}
              </p>
            </div>
          </div>

          {/* Academic Scores Table */}
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse border border-slate-300 text-[11px] tabular-nums">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="border border-slate-700 p-2 text-left">SUBJECT</th>
                  <th className="border border-slate-700 p-2 text-center">CA Total</th>
                  <th className="border border-slate-700 p-2 text-center">Exam</th>
                  <th className="border border-slate-700 p-2 text-center">Total (100)</th>
                  <th className="border border-slate-700 p-2 text-center">Class Avg</th>
                  <th className="border border-slate-700 p-2 text-center">Highest</th>
                  <th className="border border-slate-700 p-2 text-center">Lowest</th>
                  <th className="border border-slate-700 p-2 text-center">Pos</th>
                  <th className="border border-slate-700 p-2 text-center">Grade</th>
                  <th className="border border-slate-700 p-2 text-left">Remark</th>
                </tr>
              </thead>
              <tbody>
                {studentResult.subjectLines.map((line) => (
                  <tr key={line.subjectId} className="hover:bg-slate-50">
                    <td className="border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-800">
                      {line.subjectName}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {line.grade !== '-' ? line.caTotal : '-'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {line.grade !== '-' ? line.exam : '-'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-bold text-slate-900">
                      {line.grade !== '-' ? line.total : '-'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center text-slate-600">
                      {line.classAverage || '-'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center text-slate-600">
                      {line.highestScore || '-'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center text-slate-600">
                      {line.lowestScore || '-'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-semibold">
                      {line.position ? formatOrdinal(line.position) : '-'}
                    </td>
                    <td
                      className={`border border-slate-300 px-2 py-1.5 text-center font-bold ${
                        line.grade === 'F9' ? 'text-rose-600' : 'text-teal-700'
                      }`}
                    >
                      {line.grade}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-slate-600">
                      {line.remark}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Affective, Psychomotor & Attendance */}
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-[11px]">
            <div className="rounded border border-slate-300 p-3">
              <p className="font-bold text-slate-800 border-b border-slate-200 pb-1 mb-2">
                AFFECTIVE DOMAIN (1–5)
              </p>
              <div className="space-y-1 tabular-nums">
                {(
                  [
                    ['punctuality', behaviour?.affective.punctuality],
                    ['neatness', behaviour?.affective.neatness],
                    ['politeness', behaviour?.affective.politeness],
                    ['honesty', behaviour?.affective.honesty],
                    ['cooperation', behaviour?.affective.cooperation],
                    ['attentiveness', behaviour?.affective.attentiveness],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="flex justify-between capitalize">
                    <span className="text-slate-600">{k}:</span>
                    <strong>{v !== undefined ? `${v} / 5` : '—'}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded border border-slate-300 p-3">
              <p className="font-bold text-slate-800 border-b border-slate-200 pb-1 mb-2">
                PSYCHOMOTOR SKILLS (1–5)
              </p>
              <div className="space-y-1 tabular-nums">
                {(
                  [
                    ['handwriting', behaviour?.psychomotor.handwriting],
                    ['verbalFluency', behaviour?.psychomotor.verbalFluency],
                    ['sports', behaviour?.psychomotor.sports],
                    ['crafts', behaviour?.psychomotor.crafts],
                    ['musicalSkills', behaviour?.psychomotor.musicalSkills],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="flex justify-between capitalize">
                    <span className="text-slate-600">{k.replace(/([A-Z])/g, ' $1')}:</span>
                    <strong>{v !== undefined ? `${v} / 5` : '—'}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded border border-slate-300 p-3 flex flex-col justify-between">
              <div>
                <p className="font-bold text-slate-800 border-b border-slate-200 pb-1 mb-2">
                  ATTENDANCE & GRADING KEY
                </p>
                <div className="space-y-1 tabular-nums mb-3">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Days School Opened:</span>
                    <strong>{behaviour ? behaviour.daysOpened : '—'}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Days Present:</span>
                    <strong>{behaviour ? behaviour.daysPresent : '—'}</strong>
                  </div>
                </div>
              </div>
              <div className="border-t border-slate-200 pt-2 text-[10px] text-slate-600">
                {gradeRules.map((g) => (
                  <span key={g.id} className="inline-block mr-2">
                    <strong>{g.grade}</strong>({g.min}-{g.max})
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Remarks & Signatures */}
          <div className="mt-4 rounded border border-slate-300 p-4 space-y-3 text-[11.5px]">
            <div className="flex flex-col sm:flex-row sm:justify-between gap-2 border-b border-slate-200 pb-2">
              <div>
                <span className="font-bold text-slate-700">Class Teacher&apos;s Remark: </span>
                <span className="text-slate-800">
                  {remark?.classTeacherRemark || 'Not yet entered'}
                </span>
              </div>
              <span className="text-slate-500 shrink-0">
                ({classTeacherObj?.fullName || 'Class Teacher'})
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:justify-between gap-2 border-b border-slate-200 pb-2">
              <div>
                <span className="font-bold text-slate-700">
                  {db.headSettings.headTitle}&apos;s Remark:{' '}
                </span>
                <span className="text-slate-800">{autoHeadRemark || 'Not yet entered'}</span>
              </div>
              <span className="font-display font-bold italic text-teal-800 shrink-0">
                Signed: {db.headSettings.signatureText || db.headSettings.headName || '________________'}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-600 pt-1">
              <span>
                Next Term Begins:{' '}
                <strong className="text-slate-900">
                  {db.schoolInfo.nextTermBegins || 'To be announced'}
                </strong>
              </span>
              <span>{db.schoolInfo.resumptionNote}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const TranscriptPage: React.FC = () => {
  const { db } = usePortal();
  const [studentId, setStudentId] = useState(db.students[0]?.id || '');

  const student = db.students.find((s) => s.id === studentId);
  const cls = student ? db.classes.find((c) => c.id === student.classId) : null;

  const terms: TermName[] = ['1st Term', '2nd Term', '3rd Term'];

  const termSummaries = useMemo(() => {
    if (!student) return [];
    const results: {
      session: string;
      term: TermName;
      average: number;
      totalScore: number;
      grade: string;
      lines: { name: string; total: number; grade: string; remark: string }[];
    }[] = [];

    for (const sess of db.schoolInfo.availableSessions) {
      for (const t of terms) {
        const summary = computeClassResults(db, sess, t, student.classId);
        const stuRes = summary?.studentResults.find((r) => r.student.id === student.id);
        if (stuRes && stuRes.subjectsWithScores > 0) {
          results.push({
            session: sess,
            term: t,
            average: stuRes.average,
            totalScore: stuRes.totalScore,
            grade: stuRes.overallGrade.grade,
            lines: stuRes.subjectLines
              .filter((l) => l.grade !== '-')
              .map((l) => ({
                name: l.subjectName,
                total: l.total,
                grade: l.grade,
                remark: l.remark,
              })),
          });
        }
      }
    }
    return results;
  }, [db, student]);

  const cumulativeAvg =
    termSummaries.length > 0
      ? Math.round(
          (termSummaries.reduce((a, b) => a + b.average, 0) / termSummaries.length) * 10
        ) / 10
      : 0;

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-800">
            Academic Transcript
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Cumulative multi-term academic transcript per student.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          <Printer className="h-4 w-4" />
          Print Transcript
        </button>
      </div>

      <div className="no-print rounded-xl border border-slate-200 bg-white p-4 shadow-xs text-xs">
        <label className="block font-semibold text-slate-700 mb-1">Select Student</label>
        <select
          value={studentId}
          onChange={(e) => setStudentId(e.target.value)}
          className="w-full max-w-md rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          {db.students.length === 0 ? (
            <option value="">No students admitted yet</option>
          ) : (
            db.students.map((s) => (
              <option key={s.id} value={s.id}>
                {getStudentFullName(s)} ({s.serialNumber})
              </option>
            ))
          )}
        </select>
      </div>

      {!student ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
          No students admitted yet. Admit students to generate and print cumulative academic transcripts.
        </div>
      ) : (
        <div className="print-container rounded-xl border-2 border-slate-300 bg-white p-6 sm:p-8 space-y-6 text-xs">
          <div className="border-b-2 border-slate-800 pb-4 text-center">
            <h2 className="font-display text-xl font-extrabold text-slate-900">
              {db.schoolInfo.name}
            </h2>
            <p className="text-[11px] text-slate-600">{db.schoolInfo.address}</p>
            <p className="mt-2 font-display text-sm font-bold tracking-widest text-teal-800">
              OFFICIAL CUMULATIVE ACADEMIC TRANSCRIPT
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg bg-slate-50 p-4 border border-slate-200">
            <div>
              <span className="text-slate-500">Student Name:</span>
              <p className="font-bold text-slate-900">{getStudentFullName(student)}</p>
            </div>
            <div>
              <span className="text-slate-500">Serial Number:</span>
              <p className="font-mono font-bold text-slate-900">{student.serialNumber}</p>
            </div>
            <div>
              <span className="text-slate-500">Current Class:</span>
              <p className="font-bold text-slate-900">{cls?.name}</p>
            </div>
            <div>
              <span className="text-slate-500">Cumulative Average:</span>
              <p className="font-bold text-teal-700 tabular-nums">{cumulativeAvg}%</p>
            </div>
          </div>

          {termSummaries.length === 0 ? (
            <p className="py-10 text-center text-slate-400">
              No scored terms recorded yet for this student.
            </p>
          ) : (
            <div className="space-y-5">
              {termSummaries.map((item) => (
                <div key={`${item.session}-${item.term}`} className="space-y-2">
                  <div className="flex items-center justify-between bg-slate-900 px-4 py-2 text-white rounded-t">
                    <span className="font-bold">
                      {item.session} — {item.term}
                    </span>
                    <span className="font-mono tabular-nums">
                      Total: {item.totalScore} · Avg: {item.average}% ({item.grade})
                    </span>
                  </div>
                  <table className="w-full border-collapse border border-slate-300 tabular-nums">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700">
                        <th className="border border-slate-300 p-2 text-left">Subject</th>
                        <th className="border border-slate-300 p-2 text-center">Score</th>
                        <th className="border border-slate-300 p-2 text-center">Grade</th>
                        <th className="border border-slate-300 p-2 text-left">Remark</th>
                      </tr>
                    </thead>
                    <tbody>
                      {item.lines.map((l) => (
                        <tr key={l.name}>
                          <td className="border border-slate-300 px-3 py-1.5 font-medium">
                            {l.name}
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5 text-center font-bold">
                            {l.total}
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5 text-center font-bold text-teal-700">
                            {l.grade}
                          </td>
                          <td className="border border-slate-300 px-3 py-1.5 text-slate-600">
                            {l.remark}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
