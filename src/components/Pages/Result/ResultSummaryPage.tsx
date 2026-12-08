import React, { useMemo, useState } from 'react';
import { Award, BarChart3, Download, TrendingUp } from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { computeClassResults, exportRowsToCsv, formatOrdinal } from '../../../utils/examEngine';

export const ResultSummaryPage: React.FC = () => {
  const { db } = usePortal();
  const activeSession = db.schoolInfo.activeSession;
  const activeTerm = db.schoolInfo.activeTerm;

  const [selectedClassId, setSelectedClassId] = useState(
    db.classes[8]?.id || db.classes[0]?.id || ''
  );

  const allSummaries = useMemo(
    () =>
      db.classes
        .map((c) => computeClassResults(db, activeSession, activeTerm, c.id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [db, activeSession, activeTerm]
  );

  const activeSummary = useMemo(
    () => allSummaries.find((s) => s.schoolClass.id === selectedClassId) || allSummaries[0],
    [allSummaries, selectedClassId]
  );

  const subjectAverages = useMemo(() => {
    if (!activeSummary) return [];
    const map: Record<string, { name: string; total: number; count: number }> = {};
    for (const stuRes of activeSummary.studentResults) {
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

  const handleExportSummary = () => {
    exportRowsToCsv(
      `result-summary-${activeSession}-${activeTerm}.csv`,
      ['Class', 'Students', 'Pass', 'Fail', 'Pass %', 'Class Avg', 'Max Avg', 'Min Avg'],
      allSummaries.map((s) => [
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
          onClick={handleExportSummary}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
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
                  <span className="font-mono text-teal-700 tabular-nums">
                    {item.classAverage}%
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-[#20C997]"
                    style={{ width: `${Math.min(100, item.classAverage)}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>
                    Pass: {item.totalPass} · Fail: {item.totalFail}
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
      {activeSummary && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-800 flex items-center gap-2">
                <Award className="h-4 w-4 text-amber-500" />
                Top Performers — {activeSummary.schoolClass.name}
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                Pass Rate: {activeSummary.percentPass}%
              </span>
            </div>

            {activeSummary.studentResults.filter((r) => r.subjectsWithScores > 0).length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                No scored students in {activeSummary.schoolClass.name} yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {activeSummary.studentResults
                  .filter((r) => r.subjectsWithScores > 0)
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
