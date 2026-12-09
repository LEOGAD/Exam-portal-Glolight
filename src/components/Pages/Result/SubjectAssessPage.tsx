import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart2,
  BookOpen,
  CheckCircle2,
  Download,
  Lock,
  PlusCircle,
  RotateCcw,
  Search,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { ClassGroup, StudentScoreEntry } from '../../../types/portal';
import {
  computeEntryTotal,
  doesStudentOfferSubject,
  exportRowsToCsv,
  formatOrdinal,
  getStudentFullName,
  lookupGrade,
  makeSheetKey,
} from '../../../utils/examEngine';

interface AssessRow {
  classId: string;
  className: string;
  classGroup: ClassGroup;
  subjectId: string;
  subjectName: string;
  status: 'Not Submitted' | 'Draft' | 'Submitted';
  assignedStaffName: string;
  isMySubject: boolean;
}

export const SubjectAssessPage: React.FC = () => {
  const {
    db,
    session,
    currentStaff,
    saveSubjectScores,
    saveSingleStudentScores,
    toggleStudentSubjectExclusion,
  } = usePortal();

  const isAdmin = session?.role === 'admin';
  const activeSession = db.schoolInfo.activeSession;
  const activeTerm = db.schoolInfo.activeTerm;

  const [entryMode, setEntryMode] = useState<'by-subject' | 'by-student'>('by-subject');

  // By-Subject Table State
  const [classFilter, setClassFilter] = useState('ALL');
  const [orderByClass, setOrderByClass] = useState(true);
  const [onlyMySubjects, setOnlyMySubjects] = useState(false);
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(25);
  const [pageIndex, setPageIndex] = useState(0);

  // Score Input / Edit Modal State (Class × Subject)
  const [inputTarget, setInputTarget] = useState<AssessRow | null>(null);
  const [draftScores, setDraftScores] = useState<Record<string, StudentScoreEntry>>({});
  const [viewTarget, setViewTarget] = useState<AssessRow | null>(null);

  const availableClasses = useMemo(() => {
    if (isAdmin) return db.classes;
    if (!currentStaff) return [];
    return db.classes.filter(
      (c) =>
        db.classTeacherAllocations.some((ct) => ct.classId === c.id && ct.staffId === currentStaff.id) ||
        db.subjectAllocations.some((sa) => sa.classId === c.id && sa.staffId === currentStaff.id)
    );
  }, [db.classes, db.classTeacherAllocations, db.subjectAllocations, isAdmin, currentStaff]);

  // By-Student Result Input State
  const [selectedStudentClassId, setSelectedStudentClassId] = useState(
    availableClasses[0]?.id || db.classes[0]?.id || ''
  );
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [studentDraftScores, setStudentDraftScores] = useState<Record<string, StudentScoreEntry>>(
    {}
  );

  // Ensure valid class selected for By-Student mode
  useEffect(() => {
    if (!selectedStudentClassId || !availableClasses.some((c) => c.id === selectedStudentClassId)) {
      if (availableClasses[0]) {
        setSelectedStudentClassId(availableClasses[0].id);
      }
    }
  }, [availableClasses, selectedStudentClassId]);

  const studentsInSelectedClass = useMemo(() => {
    return db.students
      .filter((s) => s.classId === selectedStudentClassId && s.mode === 'Active')
      .sort((a, b) => getStudentFullName(a).localeCompare(getStudentFullName(b)));
  }, [db.students, selectedStudentClassId]);

  useEffect(() => {
    if (
      studentsInSelectedClass.length > 0 &&
      !studentsInSelectedClass.some((s) => s.id === selectedStudentId)
    ) {
      setSelectedStudentId(studentsInSelectedClass[0].id);
    } else if (studentsInSelectedClass.length === 0) {
      setSelectedStudentId('');
    }
  }, [studentsInSelectedClass, selectedStudentId]);

  const selectedStudentClass = db.classes.find((c) => c.id === selectedStudentClassId);
  const selectedStudent = studentsInSelectedClass.find((s) => s.id === selectedStudentId) || null;

  // Load saved scores whenever selectedStudent changes
  useEffect(() => {
    if (!selectedStudent || !selectedStudentClass) {
      setStudentDraftScores({});
      return;
    }
    const next: Record<string, StudentScoreEntry> = {};
    for (const subId of selectedStudentClass.subjectIds) {
      const sheet =
        db.scoreSheets[makeSheetKey(activeSession, activeTerm, selectedStudentClass.id, subId)];
      const existing = sheet?.scores?.[selectedStudent.id];
      next[subId] = existing ? { ...existing } : { ca1: 0, ca2: 0, ca3: 0, exam: 0 };
    }
    setStudentDraftScores(next);
  }, [selectedStudent, selectedStudentClass, db.scoreSheets, activeSession, activeTerm]);

  const rows: AssessRow[] = useMemo(() => {
    const list: AssessRow[] = [];
    for (const cls of db.classes) {
      for (const subId of cls.subjectIds) {
        const sub = db.subjects.find((s) => s.id === subId);
        if (!sub) continue;
        const key = makeSheetKey(activeSession, activeTerm, cls.id, sub.id);
        const sheet = db.scoreSheets[key];
        const alloc = db.subjectAllocations.find(
          (a) => a.classId === cls.id && a.subjectId === sub.id
        );
        const staffObj = alloc ? db.staff.find((st) => st.id === alloc.staffId) : null;
        const isMySubject = Boolean(currentStaff && alloc?.staffId === currentStaff.id);
        const isClassTeacher = Boolean(
          currentStaff && db.classTeacherAllocations.some((ct) => ct.classId === cls.id && ct.staffId === currentStaff.id)
        );

        if (!isAdmin && !isMySubject && !isClassTeacher) continue;

        list.push({
          classId: cls.id,
          className: cls.name,
          classGroup: cls.group,
          subjectId: sub.id,
          subjectName: sub.name,
          status: sheet?.status || 'Not Submitted',
          assignedStaffName: staffObj?.fullName || 'Unassigned',
          isMySubject,
        });
      }
    }

    const q = search.trim().toLowerCase();
    return list
      .filter((r) => {
        if (classFilter !== 'ALL' && r.classId !== classFilter) return false;
        if (!isAdmin && onlyMySubjects && !r.isMySubject) return false;
        if (!q) return true;
        return (
          r.className.toLowerCase().includes(q) ||
          r.subjectName.toLowerCase().includes(q) ||
          r.status.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (orderByClass) {
          const cmp = a.className.localeCompare(b.className);
          return cmp !== 0 ? cmp : a.subjectName.localeCompare(b.subjectName);
        }
        return a.subjectName.localeCompare(b.subjectName);
      });
  }, [
    db.classes,
    db.subjects,
    db.scoreSheets,
    db.subjectAllocations,
    db.staff,
    activeSession,
    activeTerm,
    classFilter,
    isAdmin,
    onlyMySubjects,
    search,
    orderByClass,
    currentStaff,
  ]);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(pageIndex, totalPages - 1);
  const paginated = rows.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const openInputModal = (row: AssessRow) => {
    const key = makeSheetKey(activeSession, activeTerm, row.classId, row.subjectId);
    const existing = db.scoreSheets[key]?.scores || {};
    const cls = db.classes.find((c) => c.id === row.classId);
    const classStudents = db.students.filter(
      (s) =>
        s.classId === row.classId &&
        s.mode === 'Active' &&
        doesStudentOfferSubject(s, cls, row.subjectId)
    );
    const init: Record<string, StudentScoreEntry> = {};
    for (const stu of classStudents) {
      init[stu.id] = existing[stu.id]
        ? { ...existing[stu.id] }
        : { ca1: 0, ca2: 0, ca3: 0, exam: 0 };
    }
    setDraftScores(init);
    setInputTarget(row);
  };

  const targetStudents = useMemo(() => {
    const target = inputTarget || viewTarget;
    if (!target) return [];
    const cls = db.classes.find((c) => c.id === target.classId);
    return db.students
      .filter(
        (s) =>
          s.classId === target.classId &&
          s.mode === 'Active' &&
          doesStudentOfferSubject(s, cls, target.subjectId)
      )
      .sort((a, b) => getStudentFullName(a).localeCompare(getStudentFullName(b)));
  }, [inputTarget, viewTarget, db.students, db.classes]);

  const excludedTargetStudents = useMemo(() => {
    const target = inputTarget;
    if (!target) return [];
    const cls = db.classes.find((c) => c.id === target.classId);
    return db.students
      .filter(
        (s) =>
          s.classId === target.classId &&
          s.mode === 'Active' &&
          !doesStudentOfferSubject(s, cls, target.subjectId)
      )
      .sort((a, b) => getStudentFullName(a).localeCompare(getStudentFullName(b)));
  }, [inputTarget, db.students, db.classes]);

  const targetComponents = useMemo(() => {
    const target = inputTarget || viewTarget;
    if (!target) return db.scoreSettings.PRIMARY;
    return db.scoreSettings[target.classGroup] || db.scoreSettings.PRIMARY;
  }, [inputTarget, viewTarget, db.scoreSettings]);

  const targetGradeRules = useMemo(() => {
    const target = inputTarget || viewTarget;
    if (!target) return db.gradeSettings.PRIMARY;
    return db.gradeSettings[target.classGroup] || db.gradeSettings.PRIMARY;
  }, [inputTarget, viewTarget, db.gradeSettings]);

  const canStaffEdit = (row: AssessRow) => {
    if (isAdmin) return true;
    if (db.staffSettings.scoreEntryLocked) return false;
    if (row.status === 'Submitted' && !db.staffSettings.allowStaffEditSubmittedScores) {
      return false;
    }
    return true;
  };

  const canStaffEditSingleSubject = (classId: string, subjectId: string) => {
    if (isAdmin) return true;
    if (db.staffSettings.scoreEntryLocked) return false;
    const sheet = db.scoreSheets[makeSheetKey(activeSession, activeTerm, classId, subjectId)];
    if (sheet?.status === 'Submitted' && !db.staffSettings.allowStaffEditSubmittedScores) {
      return false;
    }
    if (!onlyMySubjects) return true;
    const alloc = db.subjectAllocations.find(
      (a) => a.classId === classId && a.subjectId === subjectId
    );
    const isClassTeacher = db.classTeacherAllocations.some(
      (ct) => ct.classId === classId && ct.staffId === currentStaff?.id
    );
    return Boolean(
      isClassTeacher || (currentStaff && alloc?.staffId === currentStaff.id)
    );
  };

  const handleResetScores = () => {
    const next: Record<string, StudentScoreEntry> = {};
    for (const stu of targetStudents) {
      next[stu.id] = { ca1: 0, ca2: 0, ca3: 0, exam: 0 };
    }
    setDraftScores(next);
  };

  const handleExportSheetCsv = () => {
    if (!inputTarget) return;
    const enabledComps = targetComponents.filter((c) => c.enabled);
    const headers = [
      'Reg No',
      'Student Name',
      ...enabledComps.map((c) => `${c.label} (/${c.max})`),
      'Total (100)',
      'Grade',
      'Remark',
    ];
    const csvRows = targetStudents.map((stu) => {
      const entry = draftScores[stu.id] || { ca1: 0, ca2: 0, ca3: 0, exam: 0 };
      const total = computeEntryTotal(entry, targetComponents);
      const rule = lookupGrade(total, targetGradeRules);
      return [
        stu.serialNumber,
        getStudentFullName(stu),
        ...enabledComps.map((c) => entry[c.key]),
        total,
        rule.grade,
        rule.remark,
      ];
    });
    exportRowsToCsv(
      `scores-${inputTarget.className}-${inputTarget.subjectName}-${activeSession}-${activeTerm}.csv`,
      headers,
      csvRows
    );
  };

  // Compute live positions for view modal
  const viewStats = useMemo(() => {
    if (!viewTarget) return null;
    const key = makeSheetKey(
      activeSession,
      activeTerm,
      viewTarget.classId,
      viewTarget.subjectId
    );
    const sheet = db.scoreSheets[key];
    const items = targetStudents.map((stu) => {
      const entry = sheet?.scores?.[stu.id];
      const total = entry ? computeEntryTotal(entry, targetComponents) : 0;
      const grade = entry ? lookupGrade(total, targetGradeRules) : null;
      return { stu, entry, total, grade };
    });

    const scored = items.filter((i) => i.entry);
    const totals = scored.map((i) => i.total);
    const sorted = [...scored].sort((a, b) => b.total - a.total);
    const positions: Record<string, number> = {};
    let rank = 1;
    sorted.forEach((item, idx) => {
      if (idx > 0 && item.total < sorted[idx - 1].total) rank = idx + 1;
      positions[item.stu.id] = rank;
    });

    const avg =
      totals.length > 0
        ? Math.round((totals.reduce((a, b) => a + b, 0) / totals.length) * 10) / 10
        : 0;

    return {
      sheet,
      items,
      positions,
      highest: totals.length ? Math.max(...totals) : 0,
      lowest: totals.length ? Math.min(...totals) : 0,
      average: avg,
      passCount: scored.filter((i) => i.total >= 50).length,
      scoredCount: scored.length,
    };
  }, [
    viewTarget,
    db.scoreSheets,
    activeSession,
    activeTerm,
    targetStudents,
    targetComponents,
    targetGradeRules,
  ]);

  // By-Student offered vs removed subjects
  const studentSubjectSplit = useMemo(() => {
    if (!selectedStudent || !selectedStudentClass) {
      return { offered: [], removed: [] };
    }
    const offered: { id: string; name: string; shortForm: string }[] = [];
    const removed: { id: string; name: string; shortForm: string }[] = [];

    for (const subId of selectedStudentClass.subjectIds) {
      const sub = db.subjects.find((s) => s.id === subId);
      if (!sub) continue;
      if (doesStudentOfferSubject(selectedStudent, selectedStudentClass, subId)) {
        offered.push(sub);
      } else {
        removed.push(sub);
      }
    }
    offered.sort((a, b) => a.name.localeCompare(b.name));
    removed.sort((a, b) => a.name.localeCompare(b.name));
    return { offered, removed };
  }, [selectedStudent, selectedStudentClass, db.subjects]);

  const studentComponents = selectedStudentClass
    ? db.scoreSettings[selectedStudentClass.group] || db.scoreSettings.PRIMARY
    : db.scoreSettings.PRIMARY;
  const studentGradeRules = selectedStudentClass
    ? db.gradeSettings[selectedStudentClass.group] || db.gradeSettings.PRIMARY
    : db.gradeSettings.PRIMARY;

  const studentAverageSummary = useMemo(() => {
    if (studentSubjectSplit.offered.length === 0) return { total: 0, avg: 0 };
    let sum = 0;
    for (const sub of studentSubjectSplit.offered) {
      const entry = studentDraftScores[sub.id];
      sum += computeEntryTotal(entry, studentComponents);
    }
    const avg = Math.round((sum / studentSubjectSplit.offered.length) * 100) / 100;
    return { total: Math.round(sum * 100) / 100, avg };
  }, [studentSubjectSplit.offered, studentDraftScores, studentComponents]);

  const handleSaveByStudent = (status: 'Draft' | 'Submitted') => {
    if (!selectedStudent || !selectedStudentClass) return;
    const payload: Record<string, StudentScoreEntry> = {};
    for (const sub of studentSubjectSplit.offered) {
      if (!canStaffEditSingleSubject(selectedStudentClass.id, sub.id)) continue;
      payload[sub.id] = studentDraftScores[sub.id] || { ca1: 0, ca2: 0, ca3: 0, exam: 0 };
    }
    if (Object.keys(payload).length === 0) return;
    saveSingleStudentScores(
      activeSession,
      activeTerm,
      selectedStudentClass.id,
      selectedStudent.id,
      payload,
      status
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-800">Result</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            <span className="text-blue-600">Result</span> / Class
          </p>
        </div>

        {/* Mode Switcher */}
        {isAdmin && (
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setEntryMode('by-subject')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                entryMode === 'by-subject'
                  ? 'bg-[#52C4A9] text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Class Result (By Subject)
            </button>
            <button
              type="button"
              onClick={() => setEntryMode('by-student')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                entryMode === 'by-student'
                  ? 'bg-[#52C4A9] text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Student Result Input (Per Student)
            </button>
          </div>
        )}
      </div>

      {entryMode === 'by-subject' ? (
        /* Main Card matching Reference Screenshot */
        <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold tracking-wide text-slate-700 uppercase">
              ALL CLASSES FOR {activeSession} {activeTerm.toUpperCase()}
            </h2>
            {!isAdmin && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyMySubjects}
                  onChange={(e) => {
                    setOnlyMySubjects(e.target.checked);
                    setPageIndex(0);
                  }}
                  className="h-4 w-4 rounded text-teal-600"
                />
                Show Only My Assigned Subjects
              </label>
            )}
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setOrderByClass((o) => !o)}
              className="rounded bg-[#52C4A9] px-3.5 py-1.5 text-[11px] font-bold tracking-wide text-white hover:bg-[#40b398] cursor-pointer"
            >
              {orderByClass ? 'ORDER BY CLASS' : 'ORDER BY SUBJECT'}
            </button>

            <div>
              <select
                value={classFilter}
                onChange={(e) => {
                  setClassFilter(e.target.value);
                  setPageIndex(0);
                }}
                className="w-56 rounded bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none"
              >
                <option value="ALL">All</option>
                {availableClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span>Show</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPageIndex(0);
                }}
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
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPageIndex(0);
                  }}
                  placeholder="Subject or class..."
                  className="rounded border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  <th className="py-3 px-4">Class</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Teacher</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {paginated.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      No subject score sheets match the current filter. Allocate subjects to classes under Admin Panel → Class first.
                    </td>
                  </tr>
                ) : (
                  paginated.map((row) => {
                    const editable = canStaffEdit(row);
                    return (
                      <tr
                        key={`${row.classId}-${row.subjectId}`}
                        className="hover:bg-slate-50/70"
                      >
                        <td className="py-3.5 px-4 font-medium text-slate-700">
                          {row.className}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-slate-700">
                          {row.subjectName}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500">
                          {row.assignedStaffName}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-block rounded px-2.5 py-0.5 text-[11px] font-bold text-white ${
                              row.status === 'Submitted'
                                ? 'bg-emerald-600'
                                : row.status === 'Draft'
                                  ? 'bg-amber-500'
                                  : 'bg-[#EF4444]'
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {editable ? (
                              <button
                                type="button"
                                onClick={() => openInputModal(row)}
                                className="rounded bg-[#52C4A9] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#40b398] cursor-pointer"
                              >
                                {row.status === 'Not Submitted' ? 'INPUT SCORES' : 'EDIT SCORES'}
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded bg-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-500">
                                <Lock className="h-3 w-3" /> Locked
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setViewTarget(row)}
                              className="rounded bg-[#4A90E2] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-blue-600 cursor-pointer"
                            >
                              VIEW SCORES
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-500 tabular-nums">
            <span>
              Showing {rows.length === 0 ? 0 : safePage * pageSize + 1} to{' '}
              {Math.min((safePage + 1) * pageSize, rows.length)} of {rows.length} entries
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                className="rounded border border-slate-200 px-3 py-1 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="px-2">
                Page {safePage + 1} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
                className="rounded border border-slate-200 px-3 py-1 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* BY-STUDENT RESULT INPUT VIEW */
        <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-base font-bold tracking-wide text-slate-700 uppercase">
                STUDENT RESULT ENTRY — {activeSession} {activeTerm.toUpperCase()}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Input scores across all subjects for an individual student, or remove any subject that student is not offering (will not affect other students in the class).
              </p>
            </div>
            {selectedStudent && (
              <div className="flex items-center gap-4 text-xs tabular-nums">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
                  Total: <strong className="text-slate-900">{studentAverageSummary.total}</strong>
                </div>
                <div className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5">
                  Average: <strong className="text-teal-700">{studentAverageSummary.avg}%</strong>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Class
              </label>
              <select
                value={selectedStudentClassId}
                onChange={(e) => setSelectedStudentClassId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-teal-500 focus:outline-none"
              >
                {availableClasses.length === 0 ? (
                  <option value="">No classes available</option>
                ) : (
                  availableClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.group})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Student ({studentsInSelectedClass.length} active)
              </label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                disabled={studentsInSelectedClass.length === 0}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-teal-500 focus:outline-none disabled:opacity-50"
              >
                {studentsInSelectedClass.length === 0 ? (
                  <option value="">No active students in this class</option>
                ) : (
                  studentsInSelectedClass.map((s) => (
                    <option key={s.id} value={s.id}>
                      {getStudentFullName(s)} ({s.serialNumber})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {!selectedStudent ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-12 text-center text-xs text-slate-400">
              Select a class with active students to enter individual student scores.
            </div>
          ) : (
            <>
              {studentSubjectSplit.offered.length === 0 ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-center text-xs text-amber-800">
                  No subjects are currently active for {getStudentFullName(selectedStudent)}. Allocate subjects to {selectedStudentClass?.name} or restore removed subjects below.
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Desktop Table View */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-y border-slate-200 bg-slate-50 text-slate-700">
                          <th className="py-2.5 px-3">Subject</th>
                          {studentComponents
                            .filter((c) => c.enabled)
                            .map((comp) => (
                              <th key={comp.key} className="py-2.5 px-2 text-center">
                                {comp.label} <span className="text-slate-400">(/{comp.max})</span>
                              </th>
                            ))}
                          <th className="py-2.5 px-3 text-center">Total (100)</th>
                          <th className="py-2.5 px-3 text-center">Grade</th>
                          <th className="py-2.5 px-3">Remark</th>
                          <th className="py-2.5 px-3 text-right">Subject Enrollment</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {studentSubjectSplit.offered.map((sub) => {
                          const entry = studentDraftScores[sub.id] || {
                            ca1: 0,
                            ca2: 0,
                            ca3: 0,
                            exam: 0,
                          };
                          const total = computeEntryTotal(entry, studentComponents);
                          const rule = lookupGrade(total, studentGradeRules);
                          const editable =
                            selectedStudentClass &&
                            canStaffEditSingleSubject(selectedStudentClass.id, sub.id);

                          return (
                            <tr key={sub.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 font-semibold text-slate-800">
                                {sub.name}
                              </td>
                              {studentComponents
                                .filter((c) => c.enabled)
                                .map((comp) => (
                                  <td key={comp.key} className="py-2 px-2 text-center">
                                    <input
                                      type="number"
                                      min={0}
                                      max={comp.max}
                                      step="0.5"
                                      disabled={!editable}
                                      value={entry[comp.key]}
                                      onChange={(e) => {
                                        const val = Math.min(
                                          comp.max,
                                          Math.max(0, Number(e.target.value) || 0)
                                        );
                                        setStudentDraftScores((prev) => ({
                                          ...prev,
                                          [sub.id]: {
                                            ...entry,
                                            [comp.key]: val,
                                          },
                                        }));
                                      }}
                                      className="w-16 rounded border border-slate-300 px-2 py-1.5 text-center font-mono text-xs font-semibold focus:border-teal-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                                    />
                                  </td>
                                ))}
                              <td className="py-2.5 px-3 text-center font-bold text-slate-900">
                                {total}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span
                                  className={`font-bold ${
                                    rule.grade === 'F9' ? 'text-rose-600' : 'text-teal-700'
                                  }`}
                                >
                                  {rule.grade}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-[11px] font-medium text-slate-600">
                                {rule.remark}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    toggleStudentSubjectExclusion(
                                      selectedStudent.id,
                                      sub.id,
                                      false
                                    )
                                  }
                                  title="Remove subject from this student only (other students in the class keep it)"
                                  className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-100 cursor-pointer"
                                >
                                  <UserMinus className="h-3 w-3" />
                                  Not Offering
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card Stack View */}
                  <div className="block sm:hidden space-y-3">
                    {studentSubjectSplit.offered.map((sub) => {
                      const entry = studentDraftScores[sub.id] || {
                        ca1: 0,
                        ca2: 0,
                        ca3: 0,
                        exam: 0,
                      };
                      const total = computeEntryTotal(entry, studentComponents);
                      const rule = lookupGrade(total, studentGradeRules);
                      const editable =
                        selectedStudentClass &&
                        canStaffEditSingleSubject(selectedStudentClass.id, sub.id);

                      return (
                        <div key={sub.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <h4 className="font-display text-sm font-bold text-slate-800">{sub.name}</h4>
                            <div className="text-right">
                              <span className="inline-block rounded-lg bg-teal-50 px-2.5 py-1 font-bold text-teal-700 text-xs">
                                Total: {total}
                              </span>
                              <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                                Grade: <span className={rule.grade === 'F9' ? 'text-rose-600 font-bold' : 'text-teal-700 font-bold'}>{rule.grade}</span> ({rule.remark})
                              </div>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {studentComponents.filter(c => c.enabled).map(comp => (
                              <div key={comp.key} className="space-y-1">
                                <label className="block text-[11px] font-semibold text-slate-600">
                                  {comp.label} <span className="text-slate-400">({comp.max})</span>
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={comp.max}
                                  step="0.5"
                                  disabled={!editable}
                                  value={entry[comp.key]}
                                  onChange={(e) => {
                                    const val = Math.min(comp.max, Math.max(0, Number(e.target.value) || 0));
                                    setStudentDraftScores(prev => ({
                                      ...prev,
                                      [sub.id]: { ...entry, [comp.key]: val }
                                    }));
                                  }}
                                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-center font-mono text-sm font-bold text-slate-800 focus:border-teal-500 focus:outline-none disabled:bg-slate-100"
                                />
                              </div>
                            ))}
                          </div>
                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                toggleStudentSubjectExclusion(
                                  selectedStudent.id,
                                  sub.id,
                                  false
                                )
                              }
                              className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100 cursor-pointer"
                            >
                              <UserMinus className="h-3.5 w-3.5" />
                              Not Offering
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {studentSubjectSplit.removed.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 space-y-2">
                  <p className="text-xs font-semibold text-amber-900">
                    Subjects Removed for {getStudentFullName(selectedStudent)} Only ({studentSubjectSplit.removed.length}):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {studentSubjectSplit.removed.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() =>
                          toggleStudentSubjectExclusion(selectedStudent.id, sub.id, true)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                      >
                        <PlusCircle className="h-3.5 w-3.5 text-teal-600" />
                        Re-add {sub.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={studentSubjectSplit.offered.length === 0}
                  onClick={() => handleSaveByStudent('Draft')}
                  className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-40 cursor-pointer"
                >
                  Save Student Draft
                </button>
                <button
                  type="button"
                  disabled={studentSubjectSplit.offered.length === 0}
                  onClick={() => handleSaveByStudent('Submitted')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#20C997] px-5 py-2 text-xs font-semibold text-white hover:bg-[#17b083] disabled:opacity-40 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Submit Student Scores
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* INPUT / EDIT SCORES MODAL (Class × Subject) */}
      {inputTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5">
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-800">
                  Score Entry — {inputTarget.className} · {inputTarget.subjectName}
                </h3>
                <p className="text-xs text-slate-500">
                  {activeSession} {activeTerm} · Enter scores or mark individual students as Not Offering
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportSheetCsv}
                  disabled={targetStudents.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-teal-600" />
                  Export Sheet CSV
                </button>
                <button
                  type="button"
                  onClick={handleResetScores}
                  disabled={targetStudents.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
                  Reset to 0
                </button>
                <button
                  type="button"
                  onClick={() => setInputTarget(null)}
                  className="rounded p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {targetStudents.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  No active students in {inputTarget.className} are currently enrolled for{' '}
                  {inputTarget.subjectName}. Admit students or restore exempted students below.
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Desktop Table View */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-y border-slate-200 bg-slate-50 text-slate-700">
                          <th className="py-2.5 px-3">Reg No</th>
                          <th className="py-2.5 px-3">Student Name</th>
                          {targetComponents
                            .filter((c) => c.enabled)
                            .map((comp) => (
                              <th key={comp.key} className="py-2.5 px-2 text-center">
                                {comp.label} <span className="text-slate-400">(/{comp.max})</span>
                              </th>
                            ))}
                          <th className="py-2.5 px-3 text-center">Total (100)</th>
                          <th className="py-2.5 px-3 text-center">Grade</th>
                          <th className="py-2.5 px-3">Remark</th>
                          <th className="py-2.5 px-3 text-right">Subject Opt-Out</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {targetStudents.map((stu) => {
                          const entry = draftScores[stu.id] || {
                            ca1: 0,
                            ca2: 0,
                            ca3: 0,
                            exam: 0,
                          };
                          const total = computeEntryTotal(entry, targetComponents);
                          const rule = lookupGrade(total, targetGradeRules);

                          return (
                            <tr key={stu.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 font-mono text-slate-500">
                                {stu.serialNumber}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-800">
                                {getStudentFullName(stu)}
                              </td>
                              {targetComponents
                                .filter((c) => c.enabled)
                                .map((comp) => (
                                  <td key={comp.key} className="py-2 px-2 text-center">
                                    <input
                                      type="number"
                                      min={0}
                                      max={comp.max}
                                      step="0.5"
                                      value={entry[comp.key]}
                                      onChange={(e) => {
                                        const val = Math.min(
                                          comp.max,
                                          Math.max(0, Number(e.target.value) || 0)
                                        );
                                        setDraftScores((prev) => ({
                                          ...prev,
                                          [stu.id]: {
                                            ...entry,
                                            [comp.key]: val,
                                          },
                                        }));
                                      }}
                                      className="w-16 rounded border border-slate-300 px-2 py-1.5 text-center font-mono text-xs font-semibold focus:border-teal-500 focus:outline-none"
                                    />
                                  </td>
                                ))}
                              <td className="py-2.5 px-3 text-center font-bold text-slate-900">
                                {total}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span
                                  className={`font-bold ${
                                    rule.grade === 'F9' ? 'text-rose-600' : 'text-teal-700'
                                  }`}
                                >
                                  {rule.grade}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-[11px] font-medium text-slate-600">
                                {rule.remark}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    toggleStudentSubjectExclusion(
                                      stu.id,
                                      inputTarget.subjectId,
                                      false
                                    );
                                    setDraftScores((prev) => {
                                      const next = { ...prev };
                                      delete next[stu.id];
                                      return next;
                                    });
                                  }}
                                  title="Remove this subject from this student only (other students in class keep it)"
                                  className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-100 cursor-pointer"
                                >
                                  <UserMinus className="h-3 w-3" />
                                  Not Offering
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card Stack View */}
                  <div className="block sm:hidden space-y-3">
                    {targetStudents.map((stu) => {
                      const entry = draftScores[stu.id] || {
                        ca1: 0,
                        ca2: 0,
                        ca3: 0,
                        exam: 0,
                      };
                      const total = computeEntryTotal(entry, targetComponents);
                      const rule = lookupGrade(total, targetGradeRules);

                      return (
                        <div key={stu.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <div>
                              <span className="font-mono text-[11px] text-slate-500">{stu.serialNumber}</span>
                              <h4 className="font-display text-sm font-bold text-slate-800">{getStudentFullName(stu)}</h4>
                            </div>
                            <div className="text-right">
                              <span className="inline-block rounded-lg bg-teal-50 px-2.5 py-1 font-bold text-teal-700 text-sm">
                                Total: {total}
                              </span>
                              <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                                Grade: <span className={rule.grade === 'F9' ? 'text-rose-600 font-bold' : 'text-teal-700 font-bold'}>{rule.grade}</span> ({rule.remark})
                              </div>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {targetComponents.filter((c) => c.enabled).map((comp) => (
                              <div key={comp.key} className="space-y-1">
                                <label className="block text-[11px] font-semibold text-slate-600">
                                  {comp.label} <span className="text-slate-400">({comp.max})</span>
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={comp.max}
                                  step="0.5"
                                  value={entry[comp.key]}
                                  onChange={(e) => {
                                    const val = Math.min(
                                      comp.max,
                                      Math.max(0, Number(e.target.value) || 0)
                                    );
                                    setDraftScores((prev) => ({
                                      ...prev,
                                      [stu.id]: {
                                        ...entry,
                                        [comp.key]: val,
                                      },
                                    }));
                                  }}
                                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-center font-mono text-sm font-bold text-slate-800 focus:border-teal-500 focus:outline-none"
                                />
                              </div>
                            ))}
                          </div>
                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                toggleStudentSubjectExclusion(
                                  stu.id,
                                  inputTarget.subjectId,
                                  false
                                );
                                setDraftScores((prev) => {
                                  const next = { ...prev };
                                  delete next[stu.id];
                                  return next;
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100 cursor-pointer"
                            >
                              <UserMinus className="h-3.5 w-3.5" />
                              Not Offering
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {excludedTargetStudents.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 space-y-2">
                  <p className="text-xs font-semibold text-amber-900">
                    Students Not Offering {inputTarget.subjectName} ({excludedTargetStudents.length}):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {excludedTargetStudents.map((stu) => (
                      <button
                        key={stu.id}
                        type="button"
                        onClick={() => {
                          toggleStudentSubjectExclusion(stu.id, inputTarget.subjectId, true);
                          setDraftScores((prev) => ({
                            ...prev,
                            [stu.id]: prev[stu.id] || { ca1: 0, ca2: 0, ca3: 0, exam: 0 },
                          }));
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                      >
                        <UserCheck className="h-3.5 w-3.5 text-teal-600" />
                        Re-add {getStudentFullName(stu)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <span className="text-xs text-slate-500 tabular-nums">
                {targetStudents.length} student(s) taking this subject
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInputTarget(null)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    saveSubjectScores(
                      activeSession,
                      activeTerm,
                      inputTarget.classId,
                      inputTarget.subjectId,
                      draftScores,
                      'Draft'
                    );
                    setInputTarget(null);
                  }}
                  className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-600 cursor-pointer"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => {
                    saveSubjectScores(
                      activeSession,
                      activeTerm,
                      inputTarget.classId,
                      inputTarget.subjectId,
                      draftScores,
                      'Submitted'
                    );
                    setInputTarget(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#20C997] px-5 py-2 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Submit Scores
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW SCORES & ANALYTICS MODAL */}
      {viewTarget && viewStats && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5">
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-800 flex items-center gap-2">
                  <BarChart2 className="h-4 w-4 text-blue-600" />
                  {viewTarget.className} · {viewTarget.subjectName} — Score Sheet
                </h3>
                <p className="text-xs text-slate-500">
                  Status: {viewTarget.status} · Last Updated by{' '}
                  {viewStats.sheet?.updatedBy || 'N/A'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewTarget(null)}
                className="rounded p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-slate-100 bg-slate-50 px-6 py-3 text-xs tabular-nums">
              <div>
                <span className="text-slate-500">Class Average:</span>{' '}
                <strong className="text-slate-900">{viewStats.average}%</strong>
              </div>
              <div>
                <span className="text-slate-500">Highest Score:</span>{' '}
                <strong className="text-emerald-600">{viewStats.highest}</strong>
              </div>
              <div>
                <span className="text-slate-500">Lowest Score:</span>{' '}
                <strong className="text-rose-600">{viewStats.lowest}</strong>
              </div>
              <div>
                <span className="text-slate-500">Passes (≥50):</span>{' '}
                <strong className="text-slate-900">
                  {viewStats.passCount} / {viewStats.scoredCount}
                </strong>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <table className="w-full text-left border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2.5 px-3">Pos</th>
                    <th className="py-2.5 px-3">Reg No</th>
                    <th className="py-2.5 px-3">Student Name</th>
                    {targetComponents
                      .filter((c) => c.enabled)
                      .map((c) => (
                        <th key={c.key} className="py-2.5 px-2 text-center">
                          {c.label}
                        </th>
                      ))}
                    <th className="py-2.5 px-3 text-center">Total</th>
                    <th className="py-2.5 px-3 text-center">Grade</th>
                    <th className="py-2.5 px-3">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewStats.items.map(({ stu, entry, total, grade }) => (
                    <tr key={stu.id}>
                      <td className="py-2.5 px-3 font-bold text-teal-700">
                        {entry ? formatOrdinal(viewStats.positions[stu.id] || 0) : '-'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-500">
                        {stu.serialNumber}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">
                        {getStudentFullName(stu)}
                      </td>
                      {targetComponents
                        .filter((c) => c.enabled)
                        .map((c) => (
                          <td key={c.key} className="py-2.5 px-2 text-center">
                            {entry ? entry[c.key] : '-'}
                          </td>
                        ))}
                      <td className="py-2.5 px-3 text-center font-bold">
                        {entry ? total : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">
                        {grade ? grade.grade : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {grade ? grade.remark : 'NOT ENTERED'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3">
              {canStaffEdit(viewTarget) && (
                <button
                  type="button"
                  onClick={() => {
                    const t = viewTarget;
                    setViewTarget(null);
                    openInputModal(t);
                  }}
                  className="rounded-lg bg-[#52C4A9] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Edit Scores
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewTarget(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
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
