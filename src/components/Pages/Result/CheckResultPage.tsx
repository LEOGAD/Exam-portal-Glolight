import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarRange,
  CheckCircle2,
  FileText,
  Lock,
  Printer,
  Search,
  Users,
} from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import {
  GradeRule,
  OfficialBehaviourTraits,
  PortalPageId,
  ScoreComponentConfig,
  TermName,
} from '../../../types/portal';
import {
  computeClassResults,
  computeStudentTranscript,
  ComputedClassSummary,
  ComputedStudentResult,
  formatOrdinal,
  formatReportDate,
  getSpecialGradeRules,
  getStudentFullName,
  getStudentHeadProfile,
  makeStudentTermKey,
  resolveClassTeacherRemark,
  resolveHeadTeacherRemark,
} from '../../../utils/examEngine';

export const ResultModeTabs: React.FC = () => {
  const { activePage, setActivePage } = usePortal();
  const tabs: { id: PortalPageId; label: string; shortLabel: string; icon: React.ReactNode }[] = [
    {
      id: 'check-result',
      label: 'Termly Result',
      shortLabel: 'Termly',
      icon: <Award className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'annual-result',
      label: 'Annual Result (1st–3rd Term)',
      shortLabel: 'Annual',
      icon: <CalendarRange className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'transcript',
      label: 'Student Transcript',
      shortLabel: 'Transcript',
      icon: <FileText className="h-3.5 w-3.5 shrink-0" />,
    },
  ];

  return (
    <div className="no-print flex items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
      {tabs.map((tab) => {
        const isActive = activePage === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActivePage(tab.id)}
            className={`inline-flex flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              isActive
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.icon}
            <span className="hidden sm:inline">{tab.label}</span>
            <span className="sm:hidden">{tab.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
};

export const SchoolCrestSvg: React.FC<{ schoolName: string }> = ({ schoolName }) => (
  <svg viewBox="0 0 100 100" className="h-[96px] w-[96px] shrink-0" aria-label={schoolName}>
    <defs>
      <linearGradient id="shieldBg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#1e3a8a" />
        <stop offset="100%" stopColor="#0f172a" />
      </linearGradient>
    </defs>
    <path
      d="M50 6 L88 20 L84 62 C82 78 67 90 50 95 C33 90 18 78 16 62 L12 20 Z"
      fill="none"
      stroke="#1e3a8a"
      strokeWidth="3.5"
    />
    <path
      d="M50 13 L81 25 L77 60 C75 73 63 83 50 88 C37 83 25 73 23 60 L19 25 Z"
      fill="url(#shieldBg)"
    />
    <path d="M50 28 C44 28 38 30 34 33 L34 62 C38 59 44 58 50 60 C56 58 62 59 66 62 L66 33 C62 30 56 28 50 28 Z" fill="#ffffff" />
    <line x1="50" y1="29" x2="50" y2="60" stroke="#1e3a8a" strokeWidth="2" />
    <circle cx="50" cy="21" r="4" fill="#facc15" />
    <path d="M26 70 Q50 78 74 70" fill="none" stroke="#facc15" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

export const SchoolStampSvg: React.FC<{ schoolName: string; signatureText: string }> = ({
  schoolName,
  signatureText,
}) => {
  const words = schoolName.toUpperCase().trim().split(/\s+/);
  const topArcText = words.slice(0, Math.ceil(words.length / 2)).join(' ');
  const bottomArcText = words.slice(Math.ceil(words.length / 2)).join(' ') || 'ACADEMY';

  return (
    <svg viewBox="0 0 180 140" className="h-[110px] w-[155px] shrink-0 select-none" aria-label="Official School Stamp">
      <g transform="translate(90, 70) rotate(-14)">
        <ellipse cx="0" cy="0" rx="68" ry="48" fill="none" stroke="#1e293b" strokeWidth="2.5" strokeDasharray="1.5 0.5" />
        <ellipse cx="0" cy="0" rx="46" ry="30" fill="none" stroke="#1e293b" strokeWidth="1.2" />
        <text
          x="0"
          y="-34"
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="800"
          fill="#1e293b"
          letterSpacing="1.1"
        >
          {topArcText}
        </text>
        <text
          x="0"
          y="42"
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="800"
          fill="#1e293b"
          letterSpacing="1.5"
        >
          {bottomArcText}
        </text>
        <text x="-53" y="4" fontSize="11" fontWeight="700" fill="#1e293b">★</text>
        <text x="45" y="4" fontSize="11" fontWeight="700" fill="#1e293b">★</text>
        <path
          d="M-24 2 C-16 -14 -8 12 -2 -8 C4 -18 10 10 18 -6 C22 -10 26 2 28 -2"
          fill="none"
          stroke="#0f172a"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <text
          x="0"
          y="18"
          textAnchor="middle"
          fontSize="8.5"
          fontWeight="700"
          fill="#1e293b"
        >
          Sign: {signatureText ? signatureText.slice(0, 12) : '................'}
        </text>
      </g>
    </svg>
  );
};

interface OfficialReportSheetProps {
  studentResult: ComputedStudentResult;
  classSummary: ComputedClassSummary;
  session: string;
  term: TermName;
  enabledComponents: ScoreComponentConfig[];
  gradeRules: GradeRule[];
}

const OfficialReportSheet: React.FC<OfficialReportSheetProps> = ({
  studentResult,
  classSummary,
  session,
  term,
  enabledComponents,
  gradeRules,
}) => {
  const { db } = usePortal();
  const stu = studentResult.student;
  const studentKey = makeStudentTermKey(session, term, stu.id);
  const behaviour = db.behaviours[studentKey];
  const remark = db.remarks[studentKey];

  const headProfile = useMemo(
    () => getStudentHeadProfile(classSummary.schoolClass, db.headSettings),
    [classSummary.schoolClass, db.headSettings]
  );

  const autoHeadRemark = useMemo(
    () =>
      resolveHeadTeacherRemark(
        studentResult.average,
        studentResult.subjectsWithScores,
        remark?.headTeacherRemark,
        db.headSettings
      ),
    [remark?.headTeacherRemark, db.headSettings, studentResult.average, studentResult.subjectsWithScores]
  );

  const autoClassTeacherRemark = useMemo(
    () =>
      resolveClassTeacherRemark(
        studentResult.average,
        studentResult.subjectsWithScores,
        remark?.classTeacherRemark,
        db.headSettings
      ),
    [
      remark?.classTeacherRemark,
      db.headSettings,
      studentResult.average,
      studentResult.subjectsWithScores,
    ]
  );

  const classTeacher =
    db.classTeacherAllocations.find(
      (ct) => ct.classId === stu.classId && ct.subclass === stu.subclass
    ) ||
    db.classTeacherAllocations.find(
      (ct) => ct.classId === stu.classId && ct.subclass === 'NONE'
    ) ||
    db.classTeacherAllocations.find((ct) => ct.classId === stu.classId);

  const classTeacherObj = classTeacher
    ? db.staff.find((s) => s.id === classTeacher.staffId)
    : null;

  const traits: Partial<OfficialBehaviourTraits> | null = behaviour
    ? behaviour.traits || {
        handwriting: behaviour.psychomotor?.handwriting,
        neatness: behaviour.affective?.neatness,
        punctuality: behaviour.affective?.punctuality,
        attentiveness: behaviour.affective?.attentiveness,
        initiative: behaviour.psychomotor?.verbalFluency,
        respect: behaviour.affective?.politeness,
        obedience: behaviour.affective?.cooperation,
        attitude: behaviour.psychomotor?.sports,
        honesty: behaviour.affective?.honesty,
        creativity: behaviour.psychomotor?.crafts,
      }
    : null;

  const formattedGender =
    stu.gender === 'FEMALE' ? 'Female' : stu.gender === 'MALE' ? 'Male' : stu.gender;

  const formattedNextTerm = formatReportDate(db.schoolInfo.nextTermBegins);
  const totalObtainable = studentResult.subjectsOffered * 100;

  const isSpecial = Boolean(stu.isSpecialStudent);
  const effectiveGradeRules = isSpecial ? getSpecialGradeRules(db) : gradeRules;

  const gradeColorCls = (grade: string) => {
    if (grade === '-') return 'text-slate-400';
    if (grade.startsWith('F') || grade === 'S6') return 'text-red-600';
    if (
      grade.startsWith('C') ||
      grade.startsWith('D') ||
      grade.startsWith('E') ||
      grade === 'S4' ||
      grade === 'S5'
    ) {
      return 'text-amber-600';
    }
    return 'text-emerald-600';
  };

  const renderTrait = (val: number | undefined) => (val !== undefined && val > 0 ? val : '—');

  const classPosText =
    stu.resultSetting.exemptFromPosition || studentResult.subjectsWithScores === 0
      ? '—'
      : `${formatOrdinal(studentResult.position)} OUT OF ${classSummary.totalStudents}`;

  const subclassPosText =
    stu.resultSetting.exemptFromPosition || studentResult.subjectsWithScores === 0
      ? '—'
      : `${formatOrdinal(studentResult.subclassPosition)} OUT OF ${studentResult.subclassTotal}`;

  const classLabel =
    stu.subclass && stu.subclass !== 'NONE'
      ? `${classSummary.schoolClass.name} (${stu.subclass})`
      : classSummary.schoolClass.name;

  const totalTableCols = 1 + enabledComponents.length + (isSpecial ? 3 : 7);

  return (
    <div className="report-sheet-page mx-auto max-w-[880px] rounded-xl border-2 border-slate-800 bg-white p-4 sm:p-7 shadow-sm text-black font-sans">
      {/* Header: Crest Left, School Title + Address + Motto + Banner Center, Passport Right */}
      <div className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-4">
        <div className="w-24 sm:w-28 flex justify-center shrink-0">
          {db.schoolInfo.logoUrl ? (
            <img
              src={db.schoolInfo.logoUrl}
              alt="School Crest"
              className="h-[96px] w-[96px] object-contain"
            />
          ) : (
            <SchoolCrestSvg schoolName={db.schoolInfo.name} />
          )}
        </div>

        <div className="flex-1 text-center px-2">
          <h2 className="text-[22px] sm:text-[25px] font-extrabold tracking-tight uppercase text-slate-950 leading-tight">
            {db.schoolInfo.name}
          </h2>
          <p className="mt-1 text-[11.5px] font-medium uppercase tracking-wide text-slate-800 leading-snug">
            {db.schoolInfo.address}
          </p>
          {(db.schoolInfo.motto || db.schoolInfo.phone || db.schoolInfo.email) && (
            <p className="mt-0.5 text-[10.5px] font-medium text-slate-600">
              {db.schoolInfo.motto ? `Motto: ${db.schoolInfo.motto}` : ''}
              {db.schoolInfo.motto && db.schoolInfo.phone ? '  |  ' : ''}
              {db.schoolInfo.phone ? `Tel: ${db.schoolInfo.phone}` : ''}
              {db.schoolInfo.email ? `  |  ${db.schoolInfo.email}` : ''}
            </p>
          )}
          <div className="mt-2.5 inline-block rounded bg-slate-900 px-4 py-1.5 text-[13px] font-bold uppercase tracking-wider text-white">
            REPORT SHEET FOR {term.toUpperCase()} {session} SESSION
          </div>
        </div>

        <div className="w-28 sm:w-32 flex justify-center shrink-0">
          <div className="h-[120px] w-[120px] rounded-full overflow-hidden border-2 border-slate-900 bg-slate-100 flex items-center justify-center text-base font-bold text-slate-600 shadow-md">
            {stu.passportUrl ? (
              <img
                src={stu.passportUrl}
                alt={studentResult.fullName}
                className="h-full w-full object-cover object-[50%_16%] contrast-[1.12] brightness-[1.02]"
              />
            ) : (
              `${stu.lastName.slice(0, 1)}${stu.firstName.slice(0, 1)}`
            )}
          </div>
        </div>
      </div>

      {/* Student Metadata Table (5 Rows x 4 Columns) */}
      <table className="mt-3.5 w-full border-collapse border border-black text-[12px] leading-normal">
        <tbody>
          <tr>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase w-[22%]">NAME</td>
            <td className="border border-black px-2.5 py-1.5 font-bold uppercase w-[28%]">
              {studentResult.fullName}
            </td>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase w-[25%]">CLASS</td>
            <td className="border border-black px-2.5 py-1.5 font-semibold uppercase w-[25%]">{classLabel}</td>
          </tr>
          <tr>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">REGISTRATION NO</td>
            <td className="border border-black px-2.5 py-1.5 font-mono">{stu.serialNumber}</td>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">NEXT TERM BEGINS</td>
            <td className="border border-black px-2.5 py-1.5">{formattedNextTerm || '—'}</td>
          </tr>
          <tr>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">GENDER</td>
            <td className="border border-black px-2.5 py-1.5">{formattedGender}</td>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">TERM AVERAGE</td>
            <td className="border border-black px-2.5 py-1.5 font-bold text-slate-950 tabular-nums">
              {studentResult.average.toFixed(2)}%
            </td>
          </tr>
          <tr>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">TOTAL OBTAINED</td>
            <td className="border border-black px-2.5 py-1.5 font-semibold tabular-nums">
              {studentResult.totalScore.toFixed(2)}
            </td>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">TOTAL OBTAINABLE</td>
            <td className="border border-black px-2.5 py-1.5 tabular-nums">
              {totalObtainable.toFixed(2)}
            </td>
          </tr>
          {isSpecial ? (
            <tr>
              <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">GRADING SYSTEM</td>
              <td className="border border-black px-2.5 py-1.5 font-bold text-slate-950 uppercase">SPECIAL GRADING (NO CLASS POSITION)</td>
              <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">OVERALL GRADE</td>
              <td className="border border-black px-2.5 py-1.5 font-bold text-slate-950">
                {studentResult.subjectsWithScores > 0
                  ? `${studentResult.overallGrade.grade} (${studentResult.overallGrade.remark})`
                  : '—'}
              </td>
            </tr>
          ) : (
            <tr>
              <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">POSITION IN CLASS</td>
              <td className="border border-black px-2.5 py-1.5 font-bold text-slate-950 tabular-nums">{classPosText}</td>
              <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">POSITION IN SUBCLASS</td>
              <td className="border border-black px-2.5 py-1.5 font-bold text-slate-950 tabular-nums">{subclassPosText}</td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Academic Subjects Table */}
      <div className="mt-3.5 overflow-x-auto">
        <table className="w-full border-collapse border border-black text-[11.5px] leading-normal tabular-nums">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="border border-black px-2 py-2 text-left font-bold uppercase">
                SUBJECT
              </th>
              {enabledComponents.map((comp) => (
                <th
                  key={comp.key}
                  className="border border-black px-1.5 py-2 text-center font-bold uppercase whitespace-nowrap"
                >
                  {comp.label.toUpperCase()} ({comp.max})
                </th>
              ))}
              <th className="border border-black px-1.5 py-2 text-center font-bold uppercase whitespace-nowrap">
                TOTAL (100)
              </th>
              {!isSpecial && (
                <>
                  <th className="border border-black px-1.5 py-2 text-center font-bold uppercase whitespace-nowrap">
                    MAX SCORE
                  </th>
                  <th className="border border-black px-1.5 py-2 text-center font-bold uppercase whitespace-nowrap">
                    MIN SCORE
                  </th>
                  <th className="border border-black px-1.5 py-2 text-center font-bold uppercase whitespace-nowrap">
                    CLASS AVG
                  </th>
                  <th className="border border-black px-1.5 py-2 text-center font-bold uppercase">
                    POSITION
                  </th>
                </>
              )}
              <th className="border border-black px-1.5 py-2 text-center font-bold uppercase">
                GRADE
              </th>
              <th className="border border-black px-1.5 py-2 text-center font-bold uppercase">
                REMARK
              </th>
            </tr>
          </thead>
          <tbody>
            {studentResult.subjectLines.length === 0 ? (
              <tr>
                <td colSpan={totalTableCols} className="border border-black px-3 py-4 text-center text-slate-500">
                  No subjects allocated to this student yet.
                </td>
              </tr>
            ) : (
              studentResult.subjectLines.map((line, idx) => {
                const hasEntry = line.grade !== '-';
                return (
                  <tr
                    key={line.subjectId}
                    className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}
                  >
                    <td className="border border-black px-2 py-1.5 text-left font-medium uppercase">
                      {line.subjectName}
                    </td>
                    {enabledComponents.map((comp) => {
                      const val = line[comp.key];
                      return (
                        <td key={comp.key} className="border border-black px-1.5 py-1.5 text-center">
                          {hasEntry ? Number(val).toFixed(2) : '—'}
                        </td>
                      );
                    })}
                    <td className="border border-black px-1.5 py-1.5 text-center font-bold">
                      {hasEntry ? line.total.toFixed(2) : '—'}
                    </td>
                    {!isSpecial && (
                      <>
                        <td className="border border-black px-1.5 py-1.5 text-center">
                          {line.highestScore > 0 || hasEntry ? line.highestScore.toFixed(2) : '—'}
                        </td>
                        <td className="border border-black px-1.5 py-1.5 text-center">
                          {line.highestScore > 0 || hasEntry ? line.lowestScore.toFixed(2) : '—'}
                        </td>
                        <td className="border border-black px-1.5 py-1.5 text-center">
                          {line.classAverage > 0 || hasEntry ? line.classAverage.toFixed(2) : '—'}
                        </td>
                        <td className="border border-black px-1.5 py-1.5 text-center font-semibold">
                          {line.position ? formatOrdinal(line.position) : '—'}
                        </td>
                      </>
                    )}
                    <td
                      className={`border border-black px-1.5 py-1.5 text-center font-bold ${gradeColorCls(
                        line.grade
                      )}`}
                    >
                      {line.grade}
                    </td>
                    <td className="border border-black px-1.5 py-1.5 text-center">
                      {line.remark}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50">
              <td colSpan={totalTableCols} className="border border-black px-2.5 py-2 text-[11px]">
                <span className="font-bold mr-3">
                  {isSpecial ? 'Special Grades Key:' : 'Grades Key:'}
                </span>
                <span className="inline-flex flex-wrap gap-x-3 gap-y-0.5 font-semibold">
                  {effectiveGradeRules.map((g) => (
                    <span key={g.id}>
                      {g.grade} [{g.min}–{g.max}]
                    </span>
                  ))}
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Behaviour 2x5 Grid Table */}
      <div className="mt-3.5 overflow-x-auto">
        <table className="w-full border-collapse border border-black text-[10.5px] leading-normal tabular-nums">
          <thead>
            <tr className="bg-slate-100">
              {[0, 1, 2, 3, 4].map((idx) => (
                <React.Fragment key={idx}>
                  <th className="border border-black px-1.5 py-1.5 text-center font-bold uppercase">
                    BEHAVIOUR
                  </th>
                  <th className="border border-black px-1.5 py-1.5 text-center font-bold uppercase w-9">
                    RATE
                  </th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-black px-1.5 py-1.5 text-center uppercase">HANDWRITING</td>
              <td className="border border-black px-1.5 py-1.5 text-center font-semibold">{renderTrait(traits?.handwriting)}</td>
              <td className="border border-black px-1.5 py-1.5 text-center uppercase">NEATNESS</td>
              <td className="border border-black px-1.5 py-1.5 text-center font-semibold">{renderTrait(traits?.neatness)}</td>
              <td className="border border-black px-1.5 py-1.5 text-center uppercase">PUNCTUALITY</td>
              <td className="border border-black px-1.5 py-1.5 text-center font-semibold">{renderTrait(traits?.punctuality)}</td>
              <td className="border border-black px-1.5 py-1.5 text-center uppercase">ATTENTIVENESS</td>
              <td className="border border-black px-1.5 py-1.5 text-center font-semibold">{renderTrait(traits?.attentiveness)}</td>
              <td className="border border-black px-1.5 py-1.5 text-center uppercase">INITIATIVE</td>
              <td className="border border-black px-1.5 py-1.5 text-center font-semibold">{renderTrait(traits?.initiative)}</td>
            </tr>
            <tr>
              <td className="border border-black px-1.5 py-1.5 text-center uppercase">RESPECT</td>
              <td className="border border-black px-1.5 py-1.5 text-center font-semibold">{renderTrait(traits?.respect)}</td>
              <td className="border border-black px-1.5 py-1.5 text-center uppercase">OBEDIENCE</td>
              <td className="border border-black px-1.5 py-1.5 text-center font-semibold">{renderTrait(traits?.obedience)}</td>
              <td className="border border-black px-1.5 py-1.5 text-center uppercase">ATTITUDE</td>
              <td className="border border-black px-1.5 py-1.5 text-center font-semibold">{renderTrait(traits?.attitude)}</td>
              <td className="border border-black px-1.5 py-1.5 text-center uppercase">HONESTY</td>
              <td className="border border-black px-1.5 py-1.5 text-center font-semibold">{renderTrait(traits?.honesty)}</td>
              <td className="border border-black px-1.5 py-1.5 text-center uppercase">CREATIVITY</td>
              <td className="border border-black px-1.5 py-1.5 text-center font-semibold">{renderTrait(traits?.creativity)}</td>
            </tr>
            <tr>
              <td colSpan={10} className="border border-black bg-slate-50 px-2 py-1.5 text-center font-bold uppercase text-[10.5px]">
                KEY RATING: 5 - EXCELLENT | 4 - VERY GOOD | 3 - SATISFACTORY | 2 - POOR | 1 - VERY POOR
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Footer Remarks & Official Stamp with Signature */}
      <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-6">
        <div className="flex-1 space-y-3 text-[12.5px] text-black leading-normal">
          <div className="border-b border-slate-400 pb-1.5">
            <span className="font-bold">{headProfile.headTitle || 'School Head'}&apos;s Name: </span>
            <span className="uppercase">{headProfile.headName || ''}</span>
          </div>
          <div className="border-b border-slate-400 pb-1.5">
            <span className="font-bold">School Head&apos;s Comment: </span>
            <span className="uppercase">{autoHeadRemark || ''}</span>
          </div>
          <div className="border-b border-slate-400 pb-1.5">
            <span className="font-bold">Class Teacher&apos;s Name: </span>
            <span className="uppercase">{classTeacherObj?.fullName || ''}</span>
          </div>
          <div className="border-b border-slate-400 pb-1.5">
            <span className="font-bold">Class Teacher&apos;s Comment: </span>
            <span className="uppercase">{autoClassTeacherRemark || ''}</span>
          </div>
        </div>

        <div className="flex flex-col items-center justify-end shrink-0">
          {db.schoolInfo.stampUrl ? (
            <img
              src={db.schoolInfo.stampUrl}
              alt="Official School Stamp with Signature"
              className="h-[108px] max-w-[185px] object-contain mix-blend-multiply"
            />
          ) : (
            <SchoolStampSvg
              schoolName={db.schoolInfo.name}
              signatureText={headProfile.signatureText || headProfile.headName}
            />
          )}
          <span className="mt-0.5 border-t border-slate-500 px-3 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-700">
            Authorized Stamp &amp; Signature
          </span>
        </div>
      </div>
    </div>
  );
};

export const CheckResultPage: React.FC = () => {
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
  const [studentId, setStudentId] = useState(db.students[0]?.id || '');
  const [serialSearch, setSerialSearch] = useState('');
  const [viewMode, setViewMode] = useState<'single' | 'class'>('single');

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

  useEffect(() => {
    if (availableClasses.length > 0 && !availableClasses.some((c) => c.id === classId)) {
      setClassId(availableClasses[0].id);
    }
  }, [availableClasses, classId]);

  const classStudents = useMemo(() => {
    if (!classId || availableClasses.length === 0) return [];
    if (!isAdmin && !availableClasses.some((c) => c.id === classId)) return [];
    let list = db.students.filter((s) => s.classId === classId && s.mode === 'Active');
    if (!isAdmin && currentStaff) {
      const ctAlloc = db.classTeacherAllocations.find(
        (ct) => ct.classId === classId && ct.staffId === currentStaff.id
      );
      if (ctAlloc && ctAlloc.subclass && ctAlloc.subclass !== 'NONE' && ctAlloc.subclass !== 'ALL') {
        list = list.filter((s) => s.subclass === ctAlloc.subclass);
      }
    }
    return list.sort((a, b) => getStudentFullName(a).localeCompare(getStudentFullName(b)));
  }, [db.students, classId, availableClasses, isAdmin, currentStaff, db.classTeacherAllocations]);

  const handleSerialLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const q = serialSearch.trim().toLowerCase();
    if (!q) return;
    const found = db.students.find(
      (s) =>
        availableClasses.some((c) => c.id === s.classId) &&
        (s.serialNumber.toLowerCase() === q ||
          getStudentFullName(s).toLowerCase().includes(q))
    );
    if (found) {
      setClassId(found.classId);
      setStudentId(found.id);
      setViewMode('single');
    }
  };

  const activeStudentId =
    classStudents.some((s) => s.id === studentId)
      ? studentId
      : classStudents[0]?.id || '';

  const classSummary = useMemo(() => {
    if (!classId || availableClasses.length === 0) return null;
    if (!isAdmin && !availableClasses.some((c) => c.id === classId)) return null;
    return computeClassResults(db, session, term, classId);
  }, [db, session, term, classId, availableClasses, isAdmin]);

  const isResultAvailable = Boolean(classSummary && classSummary.isGenerated);

  const studentResult = useMemo(() => {
    if (!classSummary || !activeStudentId) return null;
    if (!classStudents.some((s) => s.id === activeStudentId)) return null;
    return classSummary.studentResults.find((r) => r.student.id === activeStudentId) || null;
  }, [classSummary, activeStudentId, classStudents]);

  const enabledComponents = useMemo(() => {
    const group = classSummary?.schoolClass.group || 'PRIMARY';
    const comps = db.scoreSettings[group] || db.scoreSettings.PRIMARY;
    return comps.filter((c) => c.enabled);
  }, [classSummary, db.scoreSettings]);

  const gradeRules = classSummary
    ? db.gradeSettings[classSummary.schoolClass.group] || db.gradeSettings.PRIMARY
    : db.gradeSettings.PRIMARY;

  const printableClassResults = useMemo(() => {
    if (!classSummary) return [];
    let list = (classSummary.studentResults || []).filter(
      (r) => !r.student.resultSetting.holdResult
    );
    if (!isAdmin && currentStaff) {
      const ctAlloc = db.classTeacherAllocations.find(
        (ct) => ct.classId === classId && ct.staffId === currentStaff.id
      );
      if (ctAlloc && ctAlloc.subclass && ctAlloc.subclass !== 'NONE' && ctAlloc.subclass !== 'ALL') {
        list = list.filter((r) => r.student.subclass === ctAlloc.subclass);
      }
    }
    return list;
  }, [classSummary, isAdmin, currentStaff, classId, db.classTeacherAllocations]);

  return (
    <div className="space-y-4">
      <ResultModeTabs />

      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-800">
            Check Result (Termly Report Card)
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            A-School Result / Check Result
          </p>
        </div>

        {isResultAvailable && classSummary && classSummary.studentResults.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('single')}
                className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                  viewMode === 'single'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Single Student
              </button>
              <button
                type="button"
                onClick={() => setViewMode('class')}
                className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                  viewMode === 'class'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Entire Class ({printableClassResults.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              {viewMode === 'class'
                ? `Print Entire Class (${printableClassResults.length})`
                : 'Print Report Sheet'}
            </button>
          </div>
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
        <div className="lg:col-span-3">
          <label className="block font-semibold text-slate-600 mb-1">Select Student</label>
          <select
            value={activeStudentId}
            onChange={(e) => {
              setStudentId(e.target.value);
              setViewMode('single');
            }}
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
            Quick Lookup by Reg No / Name
          </label>
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={serialSearch}
                onChange={(e) => setSerialSearch(e.target.value)}
                placeholder="e.g. 102 or S/26/0010"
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

      {/* Report Card Sheet(s) or Locked Procedure Notice */}
      {!classSummary ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
          Select a class to check its generated Termly Report Sheet.
        </div>
      ) : !classSummary.isGenerated ? (
        <div className="rounded-xl border border-amber-200 bg-white p-6 sm:p-8 shadow-xs space-y-5">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-amber-100 p-2.5 text-amber-700 shrink-0">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                {classSummary.schoolClass.name} Result Cannot Be Checked Yet
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                By school procedure, all subject scores for <strong>{session} {term}</strong> must be <strong>completed and submitted</strong>, and the class result must be <strong>generated</strong> before report cards can be viewed or printed.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div
              className={`rounded-lg border p-3.5 ${
                classSummary.isComplete
                  ? 'border-emerald-200 bg-emerald-50/70'
                  : 'border-amber-200 bg-amber-50/70'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                {classSummary.isComplete ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                )}
                1. Complete Scores
              </div>
              <p className="mt-1 text-slate-600 tabular-nums">
                {classSummary.completedSubjects} / {classSummary.totalSubjects} subjects submitted
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <Lock className="h-4 w-4 text-slate-500" />
                2. Generate Result
              </div>
              <p className="mt-1 text-slate-600">
                {classSummary.isComplete
                  ? 'Scores complete — ready to generate'
                  : 'Blocked until all scores are complete'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <Lock className="h-4 w-4 text-slate-500" />
                3. Check &amp; Print
              </div>
              <p className="mt-1 text-slate-600">Unlocks once class is generated</p>
            </div>
          </div>

          {!classSummary.isComplete && classSummary.incompleteReasons.length > 0 && (
            <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-4 text-xs text-rose-900 space-y-1.5">
              <p className="font-bold">Pending items to complete for {classSummary.schoolClass.name}:</p>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                {classSummary.incompleteReasons.slice(0, 6).map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
                {classSummary.incompleteReasons.length > 6 && (
                  <li>...and {classSummary.incompleteReasons.length - 6} more subject(s)</li>
                )}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {!classSummary.isComplete && (
              <button
                type="button"
                onClick={() => setActivePage('subject-assess')}
                className="rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
              >
                Go to Score Entry
              </button>
            )}
            <button
              type="button"
              onClick={() => setActivePage('generate-result')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer ${
                classSummary.isComplete
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {classSummary.isComplete ? 'Generate Result Now →' : 'View Checklist on Generate Result'}
            </button>
          </div>
        </div>
      ) : classStudents.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
          No active students found in this class.
        </div>
      ) : viewMode === 'class' ? (
        printableClassResults.length === 0 ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-10 text-center text-xs text-amber-800">
            All students in this class currently have results withheld.
          </div>
        ) : (
          <div className="print-container space-y-6">
            {printableClassResults.map((res) => (
              <OfficialReportSheet
                key={res.student.id}
                studentResult={res}
                classSummary={classSummary}
                session={session}
                term={term}
                enabledComponents={enabledComponents}
                gradeRules={gradeRules}
              />
            ))}
          </div>
        )
      ) : !studentResult ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
          Select a student to view their official Termly Report Sheet.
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
        <div className="print-container">
          <OfficialReportSheet
            studentResult={studentResult}
            classSummary={classSummary}
            session={session}
            term={term}
            enabledComponents={enabledComponents}
            gradeRules={gradeRules}
          />
        </div>
      )}
    </div>
  );
};

export const TranscriptPage: React.FC = () => {
  const { db, session: authSession, currentStaff, setActivePage } = usePortal();
  const isAdmin = authSession?.role === 'admin';

  const availableStudents = useMemo(() => {
    const base = isAdmin
      ? db.students.filter((s) => s.mode === 'Active')
      : (() => {
          if (!currentStaff) return [];
          const staffClassIds = db.classes
            .filter(
              (c) =>
                db.classTeacherAllocations.some(
                  (ct) => ct.classId === c.id && ct.staffId === currentStaff.id
                ) ||
                db.subjectAllocations.some(
                  (sa) => sa.classId === c.id && sa.staffId === currentStaff.id
                )
            )
            .map((c) => c.id);
          return db.students.filter(
            (s) => s.mode === 'Active' && staffClassIds.includes(s.classId)
          );
        })();

    return [...base].sort((a, b) => getStudentFullName(a).localeCompare(getStudentFullName(b)));
  }, [db.students, db.classes, db.classTeacherAllocations, db.subjectAllocations, isAdmin, currentStaff]);

  const [studentQuery, setStudentQuery] = useState('');
  const [studentId, setStudentId] = useState(availableStudents[0]?.id || '');

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return availableStudents;
    return availableStudents.filter(
      (s) =>
        getStudentFullName(s).toLowerCase().includes(q) ||
        s.serialNumber.toLowerCase().includes(q)
    );
  }, [availableStudents, studentQuery]);

  useEffect(() => {
    if (availableStudents.length > 0 && !availableStudents.some((s) => s.id === studentId)) {
      setStudentId(availableStudents[0].id);
    }
  }, [availableStudents, studentId]);

  const student = availableStudents.find((s) => s.id === studentId);
  const cls = student ? db.classes.find((c) => c.id === student.classId) : null;

  const transcript = useMemo(() => {
    if (!student) return null;
    return computeStudentTranscript(db, student);
  }, [db, student]);

  const headProfile = useMemo(
    () => getStudentHeadProfile(cls || undefined, db.headSettings),
    [cls, db.headSettings]
  );

  const handleFindSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (filteredStudents[0]) {
      setStudentId(filteredStudents[0].id);
    }
  };

  return (
    <div className="space-y-4">
      <ResultModeTabs />

      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-800">
            Student Academic Transcript
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Cumulative record of every generated term &amp; subject score across the student&apos;s time in school.
          </p>
        </div>
        {transcript && transcript.termRecords.length > 0 && (
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print Transcript
          </button>
        )}
      </div>

      {/* Lookup Controls */}
      <div className="no-print grid grid-cols-1 gap-3 md:grid-cols-12 rounded-xl border border-slate-200 bg-white p-4 shadow-xs text-xs">
        <form onSubmit={handleFindSubmit} className="md:col-span-5">
          <label className="block font-semibold text-slate-700 mb-1">
            Search Student by Name or Reg No
          </label>
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="Type name or reg number..."
                className="w-full rounded-lg border border-slate-200 pl-8 pr-2.5 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-3 py-2 font-semibold text-white cursor-pointer"
            >
              Find
            </button>
          </div>
        </form>

        <div className="md:col-span-7">
          <label className="block font-semibold text-slate-700 mb-1">
            Select Student ({filteredStudents.length})
          </label>
          <select
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium"
          >
            {filteredStudents.length === 0 ? (
              <option value="">No matching students found</option>
            ) : (
              filteredStudents.map((s) => {
                const c = db.classes.find((cl) => cl.id === s.classId);
                return (
                  <option key={s.id} value={s.id}>
                    {getStudentFullName(s)} ({s.serialNumber}) — {c?.name || 'Unassigned'}
                  </option>
                );
              })
            )}
          </select>
        </div>
      </div>

      {!student || !transcript ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
          No students admitted yet. Admit students to view and print cumulative academic transcripts.
        </div>
      ) : (
        <div className="print-container report-sheet-page mx-auto max-w-[900px] rounded-xl border-2 border-slate-800 bg-white p-4 sm:p-7 space-y-5 text-xs text-black">
          {/* Official Header */}
          <div className="flex items-center justify-between gap-3 border-b-2 border-slate-900 pb-4">
            <div className="w-16 sm:w-24 flex justify-center shrink-0">
              {db.schoolInfo.logoUrl ? (
                <img
                  src={db.schoolInfo.logoUrl}
                  alt="School Crest"
                  className="h-16 w-16 sm:h-[88px] sm:w-[88px] object-contain"
                />
              ) : (
                <SchoolCrestSvg schoolName={db.schoolInfo.name} />
              )}
            </div>

            <div className="flex-1 text-center px-1">
              <h2 className="text-lg sm:text-[23px] font-extrabold tracking-tight uppercase text-slate-950 leading-tight">
                {db.schoolInfo.name}
              </h2>
              <p className="mt-1 text-[11.5px] font-medium uppercase tracking-wide text-slate-700 leading-snug">
                {db.schoolInfo.address}
              </p>
              <div className="mt-2 inline-block rounded bg-slate-900 px-3 sm:px-4 py-1.5 text-[12px] font-bold uppercase tracking-wider text-white">
                OFFICIAL CUMULATIVE ACADEMIC TRANSCRIPT
              </div>
            </div>

            <div className="w-24 sm:w-28 flex justify-center shrink-0">
              <div className="h-24 w-24 sm:h-[110px] sm:w-[110px] rounded-full overflow-hidden border-2 border-slate-900 bg-slate-100 flex items-center justify-center text-sm font-bold text-slate-600 shadow-md">
                {student.passportUrl ? (
                  <img
                    src={student.passportUrl}
                    alt={getStudentFullName(student)}
                    className="h-full w-full object-cover object-[50%_16%] contrast-[1.12] brightness-[1.02]"
                  />
                ) : (
                  `${student.lastName.slice(0, 1)}${student.firstName.slice(0, 1)}`
                )}
              </div>
            </div>
          </div>

          {/* Student Bio & Cumulative Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg bg-slate-50 p-4 border border-slate-300 text-[13px]">
            <div>
              <span className="text-[11px] uppercase text-slate-500 font-semibold">Student Name</span>
              <p className="font-bold text-slate-900 uppercase">{getStudentFullName(student)}</p>
            </div>
            <div>
              <span className="text-[11px] uppercase text-slate-500 font-semibold">Registration No</span>
              <p className="font-mono font-bold text-slate-900">{student.serialNumber}</p>
            </div>
            <div>
              <span className="text-[11px] uppercase text-slate-500 font-semibold">Current Class</span>
              <p className="font-bold text-slate-900">
                {cls?.name || '—'}
                {student.subclass && student.subclass !== 'NONE' ? ` (${student.subclass})` : ''}
              </p>
            </div>
            <div>
              <span className="text-[11px] uppercase text-slate-500 font-semibold">Gender</span>
              <p className="font-semibold text-slate-900">{student.gender}</p>
            </div>
            <div>
              <span className="text-[11px] uppercase text-slate-500 font-semibold">Terms Completed</span>
              <p className="font-bold text-slate-900 tabular-nums">{transcript.totalTermsCompleted}</p>
            </div>
            <div>
              <span className="text-[11px] uppercase text-slate-500 font-semibold">Cumulative Score</span>
              <p className="font-bold text-slate-900 tabular-nums">
                {transcript.overallCumulativeScore.toFixed(2)} / {transcript.overallObtainableScore.toFixed(2)}
              </p>
            </div>
            <div>
              <span className="text-[11px] uppercase text-slate-500 font-semibold">Cumulative Average</span>
              <p className="font-extrabold text-teal-700 tabular-nums">
                {transcript.overallCumulativeAverage.toFixed(2)}%
              </p>
            </div>
            <div>
              <span className="text-[11px] uppercase text-slate-500 font-semibold">Overall Grade</span>
              <p className="font-extrabold text-slate-900">
                {transcript.totalTermsCompleted > 0
                  ? `${transcript.overallGrade.grade} (${transcript.overallGrade.remark})`
                  : '—'}
                {student.isSpecialStudent && transcript.totalTermsCompleted > 0 && (
                  <span className="ml-1.5 text-[11px] font-semibold text-indigo-700">
                    (Special Grading)
                  </span>
                )}
              </p>
            </div>
          </div>

          {transcript.termRecords.length === 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-6 text-center space-y-3">
              <p className="font-semibold text-slate-800">
                No generated term results recorded yet for {getStudentFullName(student)}.
              </p>
              <p className="text-[11px] text-slate-600">
                Scores appear on a student&apos;s transcript only after their class results are completed and generated.
              </p>
              <div className="no-print">
                <button
                  type="button"
                  onClick={() => setActivePage('generate-result')}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Go to Generate Result
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Cumulative Subject-by-Subject Summary */}
              <div className="space-y-2">
                <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-slate-800">
                  Cumulative Subject Performance So Far ({transcript.subjectCumulatives.length} Subjects)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-black text-[12px] tabular-nums">
                    <thead>
                      <tr className="bg-slate-900 text-white">
                        <th className="border border-black px-2.5 py-2 text-left uppercase">Subject</th>
                        <th className="border border-black px-2 py-2 text-center uppercase whitespace-nowrap">Terms Taken</th>
                        <th className="border border-black px-2 py-2 text-center uppercase whitespace-nowrap">Cum. Total</th>
                        <th className="border border-black px-2 py-2 text-center uppercase whitespace-nowrap">Obtainable</th>
                        <th className="border border-black px-2 py-2 text-center uppercase whitespace-nowrap">Cum. Avg %</th>
                        <th className="border border-black px-2 py-2 text-center uppercase">Grade</th>
                        <th className="border border-black px-2 py-2 text-left uppercase">Remark</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transcript.subjectCumulatives.map((sub, idx) => (
                        <tr key={sub.subjectId} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                          <td className="border border-black px-2.5 py-1.5 font-semibold uppercase">
                            {sub.subjectName}
                          </td>
                          <td className="border border-black px-2 py-1.5 text-center">{sub.termsTaken}</td>
                          <td className="border border-black px-2 py-1.5 text-center font-semibold">
                            {sub.cumulativeTotal.toFixed(2)}
                          </td>
                          <td className="border border-black px-2 py-1.5 text-center text-slate-600">
                            {sub.obtainableTotal.toFixed(2)}
                          </td>
                          <td className="border border-black px-2 py-1.5 text-center font-bold text-teal-800">
                            {sub.cumulativeAverage.toFixed(2)}%
                          </td>
                          <td className="border border-black px-2 py-1.5 text-center font-bold">
                            {sub.grade}
                          </td>
                          <td className="border border-black px-2 py-1.5">{sub.remark}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Term-by-Term Chronological History */}
              <div className="space-y-4">
                <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-slate-800">
                  Term-by-Term Academic History
                </h3>
                {transcript.termRecords.map((item) => (
                  <div key={`${item.session}-${item.term}-${item.classId}`} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-800 px-3 py-2 text-white rounded-t text-[12.5px]">
                      <span className="font-bold">
                        {item.session} — {item.term} · {item.className}
                      </span>
                      <span className="font-mono tabular-nums">
                        Total: {item.totalScore.toFixed(2)}/{item.obtainable} · Avg: {item.average.toFixed(2)}% ({item.grade})
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse border border-black text-[12px] tabular-nums">
                        <thead>
                          <tr className="bg-slate-100 text-slate-800">
                            <th className="border border-black px-2.5 py-1.5 text-left uppercase">Subject</th>
                            <th className="border border-black px-2 py-1.5 text-center uppercase">C.A Total</th>
                            <th className="border border-black px-2 py-1.5 text-center uppercase">Exam</th>
                            <th className="border border-black px-2 py-1.5 text-center uppercase">Total</th>
                            <th className="border border-black px-2 py-1.5 text-center uppercase">Grade</th>
                            <th className="border border-black px-2 py-1.5 text-left uppercase">Remark</th>
                          </tr>
                        </thead>
                        <tbody>
                          {item.lines.map((l) => (
                            <tr key={l.subjectId}>
                              <td className="border border-black px-2.5 py-1.5 font-medium uppercase">
                                {l.name}
                              </td>
                              <td className="border border-black px-2 py-1.5 text-center">
                                {l.caTotal.toFixed(2)}
                              </td>
                              <td className="border border-black px-2 py-1.5 text-center">
                                {l.exam.toFixed(2)}
                              </td>
                              <td className="border border-black px-2 py-1.5 text-center font-bold">
                                {l.total.toFixed(2)}
                              </td>
                              <td className="border border-black px-2 py-1.5 text-center font-bold text-teal-700">
                                {l.grade}
                              </td>
                              <td className="border border-black px-2 py-1.5 text-slate-700">
                                {l.remark}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Official Stamp Footer */}
          <div className="pt-4 border-t border-slate-300 flex flex-col sm:flex-row items-center sm:items-end justify-between gap-4">
            <div className="text-[12px] text-slate-600 space-y-1 text-center sm:text-left">
              <p className="font-bold text-slate-900 uppercase">
                Certified by: {headProfile.headName || headProfile.headTitle || 'School Head'}
              </p>
              <p>Generated on {new Date().toLocaleDateString()} · {db.schoolInfo.name}</p>
            </div>
            <div className="flex flex-col items-center shrink-0">
              {db.schoolInfo.stampUrl ? (
                <img
                  src={db.schoolInfo.stampUrl}
                  alt="Official School Stamp with Signature"
                  className="h-[96px] max-w-[170px] object-contain mix-blend-multiply"
                />
              ) : (
                <SchoolStampSvg
                  schoolName={db.schoolInfo.name}
                  signatureText={headProfile.signatureText || headProfile.headName}
                />
              )}
              <span className="mt-0.5 border-t border-slate-500 px-3 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-700">
                Registrar / School Head Stamp
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
