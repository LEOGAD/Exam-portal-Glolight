import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  Printer,
  Search,
  Users,
} from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { GradeRule, TermName } from '../../../types/portal';
import {
  AnnualClassSummary,
  AnnualStudentResult,
  computeAnnualClassResults,
  exportRowsToCsv,
  formatOrdinal,
  formatReportDate,
  getSpecialGradeRules,
  getStudentFullName,
  getStudentHeadProfile,
  makeStudentTermKey,
  resolveClassTeacherRemark,
  resolveHeadTeacherRemark,
} from '../../../utils/examEngine';
import { ResultModeTabs, SchoolCrestSvg, SchoolStampSvg } from './CheckResultPage';

interface OfficialAnnualReportSheetProps {
  studentResult: AnnualStudentResult;
  annualSummary: AnnualClassSummary;
  gradeRules: GradeRule[];
}

const OfficialAnnualReportSheet: React.FC<OfficialAnnualReportSheetProps> = ({
  studentResult,
  annualSummary,
  gradeRules,
}) => {
  const { db } = usePortal();
  const stu = studentResult.student;
  const studentKey3rd = makeStudentTermKey(annualSummary.session, '3rd Term', stu.id);
  const remark =
    db.remarks[studentKey3rd] ||
    db.remarks[makeStudentTermKey(annualSummary.session, '2nd Term', stu.id)] ||
    db.remarks[makeStudentTermKey(annualSummary.session, '1st Term', stu.id)];

  const headProfile = useMemo(
    () => getStudentHeadProfile(annualSummary.schoolClass, db.headSettings),
    [annualSummary.schoolClass, db.headSettings]
  );

  const autoHeadRemark = useMemo(
    () =>
      resolveHeadTeacherRemark(
        studentResult.annualAverage,
        studentResult.subjectsWithScores,
        remark?.headTeacherRemark,
        db.headSettings
      ),
    [
      remark?.headTeacherRemark,
      db.headSettings,
      studentResult.annualAverage,
      studentResult.subjectsWithScores,
    ]
  );

  const autoClassTeacherRemark = useMemo(
    () =>
      resolveClassTeacherRemark(
        studentResult.annualAverage,
        studentResult.subjectsWithScores,
        remark?.classTeacherRemark,
        db.headSettings
      ),
    [
      remark?.classTeacherRemark,
      db.headSettings,
      studentResult.annualAverage,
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

  const formattedGender =
    stu.gender === 'FEMALE' ? 'Female' : stu.gender === 'MALE' ? 'Male' : stu.gender;
  const formattedNextTerm = formatReportDate(db.schoolInfo.nextTermBegins);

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

  const classPosText =
    stu.resultSetting.exemptFromPosition || studentResult.subjectsWithScores === 0
      ? '—'
      : `${formatOrdinal(studentResult.position)} OUT OF ${annualSummary.totalStudents}`;

  const subclassPosText =
    stu.resultSetting.exemptFromPosition || studentResult.subjectsWithScores === 0
      ? '—'
      : `${formatOrdinal(studentResult.subclassPosition)} OUT OF ${studentResult.subclassTotal}`;

  const classLabel =
    stu.subclass && stu.subclass !== 'NONE'
      ? `${annualSummary.schoolClass.name} (${stu.subclass})`
      : annualSummary.schoolClass.name;

  const promotionText = !annualSummary.allThreeTermsGenerated
    ? `PROVISIONAL (${annualSummary.generatedTerms.length}/3 TERMS)`
    : studentResult.subjectsWithScores === 0
      ? 'PENDING'
      : isSpecial
        ? studentResult.promoted
          ? 'PROMOTED (SPECIAL GRADING)'
          : 'NOT PROMOTED (SPECIAL GRADING)'
        : studentResult.promoted
          ? `PROMOTED (PASS AVG ${annualSummary.schoolClass.promotionalAverage}%)`
          : `NOT PROMOTED (BELOW ${annualSummary.schoolClass.promotionalAverage}%)`;

  return (
    <div className="report-sheet-page mx-auto max-w-[900px] rounded-xl border-2 border-slate-800 bg-white p-4 sm:p-7 shadow-sm text-black font-sans">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b-2 border-slate-900 pb-4">
        <div className="w-16 sm:w-24 flex justify-center shrink-0">
          {db.schoolInfo.logoUrl ? (
            <img
              src={db.schoolInfo.logoUrl}
              alt="School Crest"
              className="h-16 w-16 sm:h-[92px] sm:w-[92px] object-contain"
            />
          ) : (
            <SchoolCrestSvg schoolName={db.schoolInfo.name} />
          )}
        </div>

        <div className="flex-1 text-center px-1">
          <h2 className="text-lg sm:text-[24px] font-extrabold tracking-tight uppercase text-slate-950 leading-tight">
            {db.schoolInfo.name}
          </h2>
          <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-slate-800 leading-snug">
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
          <div className="mt-2 inline-block rounded bg-slate-900 px-3 sm:px-4 py-1.5 text-[12px] font-bold uppercase tracking-wider text-white">
            ANNUAL CUMULATIVE REPORT SHEET (1ST–3RD TERM) · {annualSummary.session} SESSION
          </div>
        </div>

        <div className="w-24 sm:w-28 flex justify-center shrink-0">
          <div className="h-24 w-24 sm:h-[112px] sm:w-[112px] rounded-full overflow-hidden border-2 border-slate-900 bg-slate-100 flex items-center justify-center text-sm font-bold text-slate-600 shadow-md">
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

      {/* Metadata Table */}
      <table className="mt-3.5 w-full border-collapse border border-black text-[12px] leading-normal">
        <tbody>
          <tr>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase w-[22%]">
              NAME
            </td>
            <td className="border border-black px-2.5 py-1.5 font-bold uppercase w-[28%]">
              {studentResult.fullName}
            </td>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase w-[24%]">
              CLASS
            </td>
            <td className="border border-black px-2.5 py-1.5 font-semibold uppercase w-[26%]">
              {classLabel}
            </td>
          </tr>
          <tr>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">
              REGISTRATION NO
            </td>
            <td className="border border-black px-2.5 py-1.5 font-mono">{stu.serialNumber}</td>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">
              GENDER
            </td>
            <td className="border border-black px-2.5 py-1.5">{formattedGender}</td>
          </tr>
          <tr>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">
              TERM AVERAGES
            </td>
            <td className="border border-black px-2.5 py-1.5 tabular-nums font-semibold">
              1st: {studentResult.term1Average !== null ? `${studentResult.term1Average.toFixed(1)}%` : '—'} ·{' '}
              2nd: {studentResult.term2Average !== null ? `${studentResult.term2Average.toFixed(1)}%` : '—'} ·{' '}
              3rd: {studentResult.term3Average !== null ? `${studentResult.term3Average.toFixed(1)}%` : '—'}
            </td>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">
              ANNUAL AVERAGE
            </td>
            <td className="border border-black px-2.5 py-1.5 font-extrabold text-slate-950 tabular-nums">
              {studentResult.annualAverage.toFixed(2)}% ({studentResult.overallGrade.grade})
            </td>
          </tr>
          {isSpecial ? (
            <tr>
              <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">
                GRADING SYSTEM
              </td>
              <td className="border border-black px-2.5 py-1.5 font-bold uppercase">
                SPECIAL GRADING (NO CLASS POSITION)
              </td>
              <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">
                OVERALL GRADE
              </td>
              <td className="border border-black px-2.5 py-1.5 font-bold">
                {studentResult.subjectsWithScores > 0
                  ? `${studentResult.overallGrade.grade} (${studentResult.overallGrade.remark})`
                  : '—'}
              </td>
            </tr>
          ) : (
            <tr>
              <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">
                POSITION IN CLASS
              </td>
              <td className="border border-black px-2.5 py-1.5 font-bold tabular-nums">{classPosText}</td>
              <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">
                POSITION IN SUBCLASS
              </td>
              <td className="border border-black px-2.5 py-1.5 font-bold tabular-nums">{subclassPosText}</td>
            </tr>
          )}
          <tr>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">
              PROMOTION VERDICT
            </td>
            <td
              className={`border border-black px-2.5 py-1.5 font-extrabold ${
                !annualSummary.allThreeTermsGenerated
                  ? 'text-amber-700'
                  : studentResult.promoted
                    ? 'text-emerald-700'
                    : 'text-rose-700'
              }`}
            >
              {promotionText}
            </td>
            <td className="border border-black bg-slate-100 px-2.5 py-1.5 font-bold uppercase">
              NEXT TERM BEGINS
            </td>
            <td className="border border-black px-2.5 py-1.5">{formattedNextTerm || '—'}</td>
          </tr>
        </tbody>
      </table>

      {/* Annual Subjects Table */}
      <div className="mt-3.5 overflow-x-auto">
        <table className="w-full border-collapse border border-black text-[11px] leading-normal tabular-nums">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="border border-black px-2 py-2 text-left font-bold uppercase">
                SUBJECT
              </th>
              <th className="border border-black px-1.5 py-2 text-center font-bold uppercase whitespace-nowrap">
                1ST TERM
              </th>
              <th className="border border-black px-1.5 py-2 text-center font-bold uppercase whitespace-nowrap">
                2ND TERM
              </th>
              <th className="border border-black px-1.5 py-2 text-center font-bold uppercase whitespace-nowrap">
                3RD TERM
              </th>
              <th className="border border-black px-1.5 py-2 text-center font-bold uppercase whitespace-nowrap">
                CUM. TOTAL
              </th>
              <th className="border border-black px-1.5 py-2 text-center font-bold uppercase whitespace-nowrap">
                ANNUAL AVG
              </th>
              {!isSpecial && (
                <>
                  <th className="border border-black px-1.5 py-2 text-center font-bold uppercase whitespace-nowrap">
                    MAX AVG
                  </th>
                  <th className="border border-black px-1.5 py-2 text-center font-bold uppercase whitespace-nowrap">
                    MIN AVG
                  </th>
                  <th className="border border-black px-1.5 py-2 text-center font-bold uppercase whitespace-nowrap">
                    CLASS AVG
                  </th>
                  <th className="border border-black px-1.5 py-2 text-center font-bold uppercase">
                    POS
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
                <td colSpan={isSpecial ? 8 : 12} className="border border-black px-3 py-4 text-center text-slate-500">
                  No subjects allocated to this student.
                </td>
              </tr>
            ) : (
              studentResult.subjectLines.map((line, idx) => {
                const hasEntry = line.termsCount > 0;
                return (
                  <tr
                    key={line.subjectId}
                    className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}
                  >
                    <td className="border border-black px-2 py-1.5 text-left font-medium uppercase">
                      {line.subjectName}
                    </td>
                    <td className="border border-black px-1.5 py-1.5 text-center">
                      {line.term1 !== null ? line.term1.toFixed(1) : '—'}
                    </td>
                    <td className="border border-black px-1.5 py-1.5 text-center">
                      {line.term2 !== null ? line.term2.toFixed(1) : '—'}
                    </td>
                    <td className="border border-black px-1.5 py-1.5 text-center">
                      {line.term3 !== null ? line.term3.toFixed(1) : '—'}
                    </td>
                    <td className="border border-black px-1.5 py-1.5 text-center font-semibold">
                      {hasEntry ? line.cumulativeTotal.toFixed(1) : '—'}
                    </td>
                    <td className="border border-black px-1.5 py-1.5 text-center font-bold text-slate-950">
                      {hasEntry ? line.annualAverage.toFixed(2) : '—'}
                    </td>
                    {!isSpecial && (
                      <>
                        <td className="border border-black px-1.5 py-1.5 text-center">
                          {line.highestScore > 0 || hasEntry ? line.highestScore.toFixed(1) : '—'}
                        </td>
                        <td className="border border-black px-1.5 py-1.5 text-center">
                          {line.highestScore > 0 || hasEntry ? line.lowestScore.toFixed(1) : '—'}
                        </td>
                        <td className="border border-black px-1.5 py-1.5 text-center">
                          {line.classAverage > 0 || hasEntry ? line.classAverage.toFixed(1) : '—'}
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
                    <td className="border border-black px-1.5 py-1.5 text-center">{line.remark}</td>
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50">
              <td colSpan={isSpecial ? 8 : 12} className="border border-black px-2.5 py-2 text-[11px]">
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

      {/* Footer Remarks & Official Stamp */}
      <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-6">
        <div className="flex-1 space-y-3 text-[12.5px] text-black leading-normal">
          <div className="border-b border-slate-400 pb-1.5">
            <span className="font-bold">{headProfile.headTitle || 'School Head'}&apos;s Name: </span>
            <span className="uppercase">{headProfile.headName || ''}</span>
          </div>
          <div className="border-b border-slate-400 pb-1.5">
            <span className="font-bold">School Head&apos;s Remark: </span>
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

export const AnnualResultPage: React.FC = () => {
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
  const [classId, setClassId] = useState(availableClasses[0]?.id || '');
  const [subclassFilter, setSubclassFilter] = useState('ALL');
  const [studentId, setStudentId] = useState('');
  const [serialSearch, setSerialSearch] = useState('');
  const [viewMode, setViewMode] = useState<'single' | 'class'>('single');

  useEffect(() => {
    if (availableClasses.length > 0 && !availableClasses.some((c) => c.id === classId)) {
      setClassId(availableClasses[0].id);
    }
  }, [availableClasses, classId]);

  const selectedClass = availableClasses.find((c) => c.id === classId);

  const classTermCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of availableClasses) {
      const ann = computeAnnualClassResults(db, session, c.id);
      map[c.id] = ann?.generatedTerms.length || 0;
    }
    return map;
  }, [db, session, availableClasses]);

  const annualSummary = useMemo(() => {
    if (!classId || availableClasses.length === 0) return null;
    if (!isAdmin && !availableClasses.some((c) => c.id === classId)) return null;
    return computeAnnualClassResults(db, session, classId, subclassFilter);
  }, [db, session, classId, subclassFilter, availableClasses, isAdmin]);

  const classStudents = useMemo(() => {
    if (!annualSummary) return [];
    return annualSummary.studentResults
      .map((r) => r.student)
      .sort((a, b) => getStudentFullName(a).localeCompare(getStudentFullName(b)));
  }, [annualSummary]);

  const activeStudentId = classStudents.some((s) => s.id === studentId)
    ? studentId
    : classStudents[0]?.id || '';

  const studentResult = useMemo(() => {
    if (!annualSummary || !activeStudentId) return null;
    return annualSummary.studentResults.find((r) => r.student.id === activeStudentId) || null;
  }, [annualSummary, activeStudentId]);

  const printableClassResults = useMemo(() => {
    if (!annualSummary) return [];
    let list = annualSummary.studentResults.filter((r) => !r.student.resultSetting.holdResult);
    if (!isAdmin && currentStaff) {
      const ctAlloc = db.classTeacherAllocations.find(
        (ct) => ct.classId === classId && ct.staffId === currentStaff.id
      );
      if (ctAlloc && ctAlloc.subclass && ctAlloc.subclass !== 'NONE' && ctAlloc.subclass !== 'ALL') {
        list = list.filter((r) => r.student.subclass === ctAlloc.subclass);
      }
    }
    return list;
  }, [annualSummary, isAdmin, currentStaff, classId, db.classTeacherAllocations]);

  const gradeRules = selectedClass
    ? db.gradeSettings[selectedClass.group] || db.gradeSettings.PRIMARY
    : db.gradeSettings.PRIMARY;

  const handleSerialLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const q = serialSearch.trim().toLowerCase();
    if (!q) return;
    const found = db.students.find(
      (s) =>
        availableClasses.some((c) => c.id === s.classId) &&
        (s.serialNumber.toLowerCase() === q || getStudentFullName(s).toLowerCase().includes(q))
    );
    if (found) {
      setClassId(found.classId);
      setSubclassFilter('ALL');
      setStudentId(found.id);
      setViewMode('single');
    }
  };

  const handleExportCsv = () => {
    if (!annualSummary) return;
    const headers = [
      'Pos',
      'Reg No',
      'Student Name',
      'Subclass',
      '1st Term Avg %',
      '2nd Term Avg %',
      '3rd Term Avg %',
      'Annual Avg %',
      'Grade',
      'Status',
    ];
    const toRow = (r: AnnualStudentResult, isSpec: boolean): (string | number)[] => [
      isSpec || r.student.resultSetting.exemptFromPosition || !r.position ? '-' : r.position,
      r.student.serialNumber,
      r.fullName,
      r.student.subclass,
      r.term1Average !== null ? r.term1Average.toFixed(2) : '-',
      r.term2Average !== null ? r.term2Average.toFixed(2) : '-',
      r.term3Average !== null ? r.term3Average.toFixed(2) : '-',
      r.annualAverage.toFixed(2),
      r.overallGrade.grade,
      !annualSummary.allThreeTermsGenerated
        ? 'PROVISIONAL'
        : r.promoted
          ? isSpec
            ? 'PROMOTED (SPECIAL)'
            : 'PROMOTED'
          : isSpec
            ? 'NOT PROMOTED (SPECIAL)'
            : 'NOT PROMOTED',
    ];
    const rows: (string | number)[][] = annualSummary.regularStudentResults.map((r) =>
      toRow(r, false)
    );
    if (annualSummary.specialStudentResults.length > 0) {
      rows.push([]);
      rows.push(['SPECIAL STUDENTS (GRADED SEPARATELY — NO CLASS POSITION)']);
      annualSummary.specialStudentResults.forEach((r) => rows.push(toRow(r, true)));
    }
    exportRowsToCsv(
      `annual_result_${annualSummary.schoolClass.name}_${session.replace('/', '-')}.csv`,
      headers,
      rows
    );
  };

  const hasAnyGeneratedTerm = Boolean(annualSummary && annualSummary.generatedTerms.length > 0);
  const termsOrder: TermName[] = ['1st Term', '2nd Term', '3rd Term'];

  return (
    <div className="space-y-4">
      <ResultModeTabs />

      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-800">
            Annual Result (1st, 2nd &amp; 3rd Term Cumulative)
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Cumulative annual academic summary across generated terms for {session}
          </p>
        </div>

        {hasAnyGeneratedTerm && annualSummary && annualSummary.studentResults.length > 0 && (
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
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              {viewMode === 'class'
                ? `Print Class (${printableClassResults.length})`
                : 'Print Annual Sheet'}
            </button>
          </div>
        )}
      </div>

      {/* Lookup Controls */}
      <div className="no-print grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 rounded-xl border border-slate-200 bg-white p-4 shadow-xs text-xs">
        <div className="lg:col-span-2">
          <label className="block font-semibold text-slate-600 mb-1">Session</label>
          <select
            value={session}
            onChange={(e) => setSession(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-2"
          >
            {db.schoolInfo.availableSessions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <label className="block font-semibold text-slate-600 mb-1">Class</label>
          <select
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setSubclassFilter('ALL');
            }}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-2"
          >
            {availableClasses.length === 0 ? (
              <option value="">No classes available</option>
            ) : (
              availableClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({classTermCounts[c.id] || 0}/3 Terms Generated)
                </option>
              ))
            )}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label className="block font-semibold text-slate-600 mb-1">Subclass</label>
          <select
            value={subclassFilter}
            onChange={(e) => setSubclassFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-2"
          >
            <option value="ALL">All Subclasses</option>
            {(selectedClass?.subclasses || []).map((sc) => (
              <option key={sc} value={sc}>
                {sc}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <label className="block font-semibold text-slate-600 mb-1">Student</label>
          <select
            value={activeStudentId}
            onChange={(e) => {
              setStudentId(e.target.value);
              setViewMode('single');
            }}
            className="w-full rounded-lg border border-slate-200 px-2.5 py-2"
          >
            {classStudents.length === 0 ? (
              <option value="">No students</option>
            ) : (
              classStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {getStudentFullName(s)} ({s.serialNumber})
                </option>
              ))
            )}
          </select>
        </div>

        <form onSubmit={handleSerialLookup} className="sm:col-span-2 lg:col-span-3">
          <label className="block font-semibold text-slate-600 mb-1">
            Quick Lookup by Reg No / Name
          </label>
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={serialSearch}
                onChange={(e) => setSerialSearch(e.target.value)}
                placeholder="Reg No or Name..."
                className="w-full rounded-lg border border-slate-200 pl-8 pr-2 py-2 font-mono"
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
      </div>

      {/* Term Generation Status Strip */}
      {annualSummary && (
        <div className="no-print rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800">
              {annualSummary.schoolClass.name} — {session} Term Generation Status
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                annualSummary.allThreeTermsGenerated
                  ? 'bg-emerald-100 text-emerald-800'
                  : hasAnyGeneratedTerm
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rose-100 text-rose-800'
              }`}
            >
              {annualSummary.allThreeTermsGenerated
                ? 'All 3 Terms Generated · Final Annual Result Ready'
                : hasAnyGeneratedTerm
                  ? `${annualSummary.generatedTerms.length} of 3 Terms Generated`
                  : 'No Terms Generated Yet'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
            {termsOrder.map((t) => {
              const st = annualSummary.termStatuses[t];
              return (
                <div
                  key={t}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                    st.isGenerated
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  <span className="font-semibold">{t}</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold">
                    {st.isGenerated ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        Generated
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5 text-slate-400" />
                        Not Generated
                      </>
                    )}
                  </span>
                </div>
              );
            })}
          </div>

          {hasAnyGeneratedTerm && !annualSummary.allThreeTermsGenerated && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Showing cumulative annual scores from generated terms ({annualSummary.generatedTerms.join(', ')}) only. Final Promotion Verdict is provisional until all 3 terms are completed and generated.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Content / Gate */}
      {!annualSummary ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
          Select a class to inspect its Annual Cumulative Result.
        </div>
      ) : !hasAnyGeneratedTerm ? (
        <div className="rounded-xl border border-amber-200 bg-white p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-amber-100 p-2.5 text-amber-700 shrink-0">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Annual Result Unavailable Until Termly Results Are Generated
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                None of <strong>1st Term</strong>, <strong>2nd Term</strong>, or <strong>3rd Term</strong> have been generated for <strong>{annualSummary.schoolClass.name}</strong> in <strong>{session}</strong> yet.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActivePage('subject-assess')}
              className="rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
            >
              Go to Score Entry
            </button>
            <button
              type="button"
              onClick={() => setActivePage('generate-result')}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Go to Generate Result →
            </button>
          </div>
        </div>
      ) : classStudents.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
          No active students found in this class/subclass.
        </div>
      ) : viewMode === 'class' ? (
        printableClassResults.length === 0 ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-10 text-center text-xs text-amber-800">
            All students in this class currently have results withheld.
          </div>
        ) : (
          <div className="print-container space-y-6">
            {printableClassResults.map((res) => (
              <OfficialAnnualReportSheet
                key={res.student.id}
                studentResult={res}
                annualSummary={annualSummary}
                gradeRules={gradeRules}
              />
            ))}
          </div>
        )
      ) : !studentResult ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
          Select a student to view their Annual Cumulative Report Sheet.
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
          <OfficialAnnualReportSheet
            studentResult={studentResult}
            annualSummary={annualSummary}
            gradeRules={gradeRules}
          />
        </div>
      )}
    </div>
  );
};
