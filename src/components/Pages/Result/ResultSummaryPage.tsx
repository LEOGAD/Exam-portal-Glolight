import React, { useEffect, useMemo, useState } from 'react';
import { Award, BarChart3, Download, Lock, TrendingUp } from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import {
  computeClassResults,
  exportRowsToCsv,
  formatOrdinal,
  isStudentPositionExempt,
} from '../../../utils/examEngine';

export const ResultSummaryPage: React.FC = () => {
  const { db, session: authSession, currentStaff } = usePortal();
  const isAdmin = authSession?.role === 'admin';
  const activeSession = db.schoolInfo.activeSession;
  const activeTerm = db.schoolInfo.activeTerm;

  const availableClasses = useMemo(() => {
    if (isAdmin) return db.classes;
    if (!currentStaff) return [];
    return db.classes.filter(
      (c) =>
        db.classTeacherAllocations.some((ct) => ct.classId === c.id && ct.staffId === currentStaff.id) ||
        db.subjectAllocations.some((sa) => sa.classId === c.id && sa.staffId === currentStaff.id)
    );
  }, [db.classes, db.classTeacherAllocations, db.subjectAllocations, isAdmin, currentStaff]);

  const [selectedClassId, setSelectedClassId] = useState(
    availableClasses[0]?.id || db.classes[0]?.id || ''
  );

  useEffect(() => {
    if (availableClasses.length > 0 && !availableClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(availableClasses[0].id);
    }
  }, [availableClasses, selectedClassId]);

  const allSummaries = useMemo(
    () =>
      availableClasses
        .map((c) => computeClassResults(db, activeSession, activeTerm, c.id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [db, activeSession, activeTerm, availableClasses]
  );

  const activeSummary = useMemo(
    () => allSummaries.find((s) => s.schoolClass.id === selectedClassId) || allSummaries[0],
    [allSummaries, selectedClassId]
  );

  const subjectAverages = useMemo(() => {
    if (!activeSummary) return [];
    const map: Record<string, { name: string; total: number; count: number }> = {};
    for (const stuRes of activeSummary.regularStudentResults) {
      for (const line of stuRes.subjectLines) {
        if (line.grade === '-') continue;
        if (!map[line.subjectId]) {
          map[line.subjectId] = { name: line.subjectName, total: 0, count: 0 };
        }
        map[line.subjectId].total += line.total;
        map[line.subjectId].count += 1;
      }
    }
    return Object.values(map)
      .map((item) => ({
        name: item.name,
        avg: Math.round((item.total / item.count) * 10) / 10,
        entries: item.count,
      }))
      .sort((a, b) => b.avg - a.avg);
  }, [activeSummary]);

  const generatedSummaries = useMemo(
    () => allSummaries.filter((s) => s.isGenerated),
    [allSummaries]
  );

  const handleExportSummary = () => {
    if (generatedSummaries.length === 0) return;
    exportRowsToCsv(
      `result-summary-${activeSession}-${activeTerm}.csv`,
      ['Class', 'Students', 'Pass', 'Fail', 'Pass %', 'Class Avg', 'Max Avg', 'Min Avg'],
      generatedSummaries.map((s) => [
        s.schoolClass.name,
        s.totalStudents,
        s.totalPass,
        s.totalFail,
        `${s.percentPass}%`,
        s.classAverage,
        s.maxAverage,
        s.minAverage,
      ])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-800">Result Summary</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            A-School Result / Result Summary · {activeSession} {activeTerm}
          </p>
        </div>
        <button
          type="button"
          disabled={generatedSummaries.length === 0}
          onClick={handleExportSummary}
          title={
            generatedSummaries.length === 0
              ? 'Generate at least one class result first'
              : 'Export generated class summaries'
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Export School Summary CSV
        </button>
      </div>

      {/* School-wide Class Performance Bars */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-teal-600" />
          <h2 className="font-display text-sm font-bold text-slate-800">
            Class-by-Class Average Performance
          </h2>
        </div>

        {allSummaries.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            No classes or score data available yet. Add classes and enter scores to view school performance summaries.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {allSummaries.map((item) => (
              <button
                key={item.schoolClass.id}
                type="button"
                onClick={() => setSelectedClassId(item.schoolClass.id)}
                className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                  selectedClassId === item.schoolClass.id
                    ? 'border-teal-500 bg-teal-50/40'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>{item.schoolClass.name}</span>
                  <span
                    className={`font-mono tabular-nums ${
                      item.isGenerated
                        ? 'text-teal-700'
                        : item.isComplete
                          ? 'text-amber-600'
                          : 'text-slate-400'
                    }`}
                  >
                    {item.isGenerated
                      ? `${item.classAverage}%`
                      : item.isComplete
                        ? 'Ready to Generate'
                        : 'Incomplete'}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      item.isGenerated ? 'bg-[#20C997]' : 'bg-slate-300'
                    }`}
                    style={{
                      width: `${
                        item.isGenerated
                          ? Math.min(100, item.classAverage)
                          : item.totalSubjects > 0
                            ? Math.round((item.completedSubjects / item.totalSubjects) * 100)
                            : 0
                      }%`,
                    }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>
                    {item.isGenerated
                      ? `Pass: ${item.totalPass} · Fail: ${item.totalFail}`
                      : item.isComplete
                        ? 'Awaiting generation'
                        : 'Scores incomplete'}
                  </span>
                  <span>
                    Subjects: {item.completedSubjects}/{item.totalSubjects}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Selected Class Honor Roll & Subject Ranking */}
      {activeSummary && !activeSummary.isGenerated ? (
        <div className="rounded-xl border border-amber-200 bg-white p-8 text-center shadow-xs space-y-2">
          <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Lock className="h-5 w-5" />
          </div>
          <h3 className="font-display text-sm font-bold text-slate-900">
            {activeSummary.schoolClass.name} Rankings Locked Until Generated
          </h3>
          <p className="text-xs text-slate-600 max-w-lg mx-auto">
            {activeSummary.isComplete
              ? 'All subject scores are submitted. Generate the class result on Generate Result to unlock Top Performers and Subject Performance Rankings.'
              : `Only ${activeSummary.completedSubjects} of ${activeSummary.totalSubjects} subjects are complete. Complete all subject scores and generate the class result first.`}
          </p>
        </div>
      ) : activeSummary && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-800 flex items-center gap-2">
                <Award className="h-4 w-4 text-amber-500" />
                Top Performers — {activeSummary.schoolClass.name}
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                Pass Rate: {activeSummary.percentPass}%
                {activeSummary.specialStudentsCount > 0 && (
                  <span className="ml-1.5 text-indigo-700 font-semibold">
                    · {activeSummary.specialStudentsCount} Special excluded
                  </span>
                )}
              </span>
            </div>

            {activeSummary.regularStudentResults.filter(
              (r) => !isStudentPositionExempt(r.student) && r.subjectsWithScores > 0
            ).length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No ranked students with scores in {activeSummary.schoolClass.name} yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {activeSummary.regularStudentResults
                  .filter((r) => !isStudentPositionExempt(r.student) && r.subjectsWithScores > 0)
                  .slice(0, 8)
                  .map((res) => (
                    <div
                      key={res.student.id}
                      className="flex items-center justify-between py-2.5 tabular-nums"
                    >
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-6 w-10 items-center justify-center rounded bg-slate-100 font-mono text-[11px] font-bold text-slate-700">
                          {formatOrdinal(res.position)}
                        </span>
                        <div>
                          <p className="font-semibold text-slate-800">{res.fullName}</p>
                          <p className="font-mono text-[10.5px] text-slate-400">
                            {res.student.serialNumber}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-teal-700">{res.average}%</p>
                        <p className="text-[10.5px] text-slate-500">
                          Grade {res.overallGrade.grade}
                        </p>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <h3 className="font-display text-sm font-bold text-slate-800 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-600" />
              Subject Performance Ranking — {activeSummary.schoolClass.name}
            </h3>

            {subjectAverages.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No subject scores entered for {activeSummary.schoolClass.name} yet.
              </p>
            ) : (
              <div className="space-y-3 text-xs tabular-nums">
                {subjectAverages.map((sub) => (
                  <div key={sub.name} className="space-y-1">
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-700">{sub.name}</span>
                      <span className="font-bold text-slate-900">{sub.avg}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-blue-500"
                        style={{ width: `${Math.min(100, sub.avg)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
