import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart2,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  Download,
  Loader2,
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
import { UploadScoresModal } from '../../Modals/UploadScoresModal';
import { ClassGroup, StudentScoreEntry } from '../../../types/portal';
import {
  computeEntryTotal,
  doesStudentOfferSubject,
  exportRowsToCsv,
  formatOrdinal,
  getStudentFullName,
  getStudentGradeRules,
  hasScoreEntryValue,
  isClassResultGenerated,
  isStudentPositionExempt,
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
  isGenerated: boolean;
  scoredCount: number;
  offeringCount: number;
}

const EMPTY_ENTRY: StudentScoreEntry = { ca1: 0, ca2: 0, ca3: 0, exam: 0 };

export const SubjectAssessPage: React.FC = () => {
  const {
    db,
    session,
    currentStaff,
    saveSubjectScores,
    saveSingleStudentScores,
    toggleStudentSubjectExclusion,
    setActivePage,
    showToast,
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
  const [modalDirty, setModalDirty] = useState(false);
  const [modalAutoSaveStatus, setModalAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [modalSavedTime, setModalSavedTime] = useState('');
  const [modalStudentSearch, setModalStudentSearch] = useState('');
  const [viewTarget, setViewTarget] = useState<AssessRow | null>(null);
  const [photoUploadTarget, setPhotoUploadTarget] = useState<{
    studentId: string;
    classId: string;
    fromSheetModal?: boolean;
  } | null>(null);
  const [studentListSearch, setStudentListSearch] = useState('');

  const availableClasses = useMemo(() => {
    if (isAdmin) return db.classes;
    if (!currentStaff) return [];
    return db.classes.filter(
      (c) =>
        db.classTeacherAllocations.some(
          (ct) => ct.classId === c.id && ct.staffId === currentStaff.id
        ) ||
        db.subjectAllocations.some(
          (sa) => sa.classId === c.id && sa.staffId === currentStaff.id
        )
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
  const [studentDirty, setStudentDirty] = useState(false);
  const [studentAutoSaveStatus, setStudentAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>(
    'idle'
  );
  const [studentSavedTime, setStudentSavedTime] = useState('');
  const [modalCellInputs, setModalCellInputs] = useState<Record<string, string>>({});
  const [studentCellInputs, setStudentCellInputs] = useState<Record<string, string>>({});
  const loadedStudentKeyRef = useRef('');
  const editedStudentIdsRef = useRef<Set<string>>(new Set());
  const sessionEditedStudentIdsRef = useRef<Set<string>>(new Set());
  const resetModalRequestedRef = useRef(false);
  const editedSubjectIdsRef = useRef<Set<string>>(new Set());
  const sessionEditedSubjectIdsRef = useRef<Set<string>>(new Set());
  const modalDirtyRef = useRef(modalDirty);
  modalDirtyRef.current = modalDirty;
  const studentDirtyRef = useRef(studentDirty);
  studentDirtyRef.current = studentDirty;

  // Ensure valid class selected for By-Student mode
  useEffect(() => {
    if (
      !selectedStudentClassId ||
      !availableClasses.some((c) => c.id === selectedStudentClassId)
    ) {
      if (availableClasses[0]) {
        setSelectedStudentClassId(availableClasses[0].id);
      }
    }
  }, [availableClasses, selectedStudentClassId]);

  const studentsInSelectedClass = useMemo(() => {
    const targetClass = db.classes.find((c) => c.id === selectedStudentClassId);
    return db.students
      .filter((s) => {
        if (s.mode !== 'Active') return false;
        if (s.classId === selectedStudentClassId) return true;
        if (
          targetClass &&
          (s.classId === targetClass.name ||
            (s as unknown as { class?: string }).class === targetClass.name)
        ) {
          return true;
        }
        return false;
      })
      .sort((a, b) => getStudentFullName(a).localeCompare(getStudentFullName(b)));
  }, [db.students, db.classes, selectedStudentClassId]);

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
  const isSelectedStudentClassGenerated = selectedStudentClass
    ? isClassResultGenerated(db, activeSession, activeTerm, selectedStudentClass.id)
    : false;
  const isSelectedStudentClassTeacher = Boolean(
    isAdmin ||
      (selectedStudentClass &&
        currentStaff &&
        db.classTeacherAllocations.some(
          (ct) => ct.classId === selectedStudentClass.id && ct.staffId === currentStaff.id
        ))
  );

  // Load saved scores when student changes and sync untouched subjects when remote updates arrive
  useEffect(() => {
    const nextKey =
      selectedStudent && selectedStudentClass
        ? `${activeSession}|${activeTerm}|${selectedStudentClass.id}|${selectedStudent.id}`
        : '';
    const isNewStudent = loadedStudentKeyRef.current !== nextKey;
    if (isNewStudent) {
      loadedStudentKeyRef.current = nextKey;
      editedSubjectIdsRef.current.clear();
      sessionEditedSubjectIdsRef.current.clear();
      setStudentCellInputs({});
      setStudentDirty(false);
      setStudentAutoSaveStatus('idle');
      setStudentSavedTime('');
    }

    if (!selectedStudent || !selectedStudentClass) {
      setStudentDraftScores({});
      return;
    }
    const comps = db.scoreSettings[selectedStudentClass.group] || db.scoreSettings.PRIMARY;
    if (isNewStudent) {
      const next: Record<string, StudentScoreEntry> = {};
      for (const subId of selectedStudentClass.subjectIds) {
        const sheet =
          db.scoreSheets[makeSheetKey(activeSession, activeTerm, selectedStudentClass.id, subId)];
        const existing = sheet?.scores?.[selectedStudent.id];
        if (hasScoreEntryValue(existing, comps)) {
          next[subId] = { ...existing! };
        }
      }
      setStudentDraftScores(next);
    } else {
      if (studentDirtyRef.current) return;
      setStudentDraftScores((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const subId of selectedStudentClass.subjectIds) {
          if (
            editedSubjectIdsRef.current.has(subId) ||
            sessionEditedSubjectIdsRef.current.has(subId)
          ) {
            continue;
          }
          const sheet =
            db.scoreSheets[
              makeSheetKey(activeSession, activeTerm, selectedStudentClass.id, subId)
            ];
          const existing = sheet?.scores?.[selectedStudent.id];
          if (hasScoreEntryValue(existing, comps)) {
            const cur = next[subId];
            if (
              !cur ||
              cur.ca1 !== existing!.ca1 ||
              cur.ca2 !== existing!.ca2 ||
              cur.ca3 !== existing!.ca3 ||
              cur.exam !== existing!.exam
            ) {
              next[subId] = { ...existing! };
              changed = true;
            }
          } else if (next[subId] !== undefined) {
            delete next[subId];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
  }, [
    selectedStudent,
    selectedStudentClass,
    db.scoreSheets,
    db.scoreSettings,
    activeSession,
    activeTerm,
  ]);

  const rows: AssessRow[] = useMemo(() => {
    const list: AssessRow[] = [];
    for (const cls of db.classes) {
      const generated = isClassResultGenerated(db, activeSession, activeTerm, cls.id);
      const comps = db.scoreSettings[cls.group] || db.scoreSettings.PRIMARY;
      const activeInClass = db.students.filter(
        (s) =>
          (s.classId === cls.id ||
            s.classId === cls.name ||
            (s as unknown as { class?: string }).class === cls.name) &&
          s.mode === 'Active'
      );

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
          currentStaff &&
            db.classTeacherAllocations.some(
              (ct) => ct.classId === cls.id && ct.staffId === currentStaff.id
            )
        );

        if (!isAdmin && !isMySubject && !isClassTeacher) continue;

        const offering = activeInClass.filter((stu) =>
          doesStudentOfferSubject(stu, cls, sub.id)
        );
        const scoredCount = offering.filter((stu) =>
          hasScoreEntryValue(sheet?.scores?.[stu.id], comps)
        ).length;

        list.push({
          classId: cls.id,
          className: cls.name,
          classGroup: cls.group,
          subjectId: sub.id,
          subjectName: sub.name,
          status: sheet?.status || 'Not Submitted',
          assignedStaffName: staffObj?.fullName || 'Unassigned',
          isMySubject,
          isGenerated: generated,
          scoredCount,
          offeringCount: offering.length,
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
    db,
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
    if (isClassResultGenerated(db, activeSession, activeTerm, row.classId)) {
      showToast(
        `${row.className} result is already generated. Re-open it from Generate Result before editing scores.`,
        'error'
      );
      return;
    }
    const key = makeSheetKey(activeSession, activeTerm, row.classId, row.subjectId);
    const existing = db.scoreSheets[key]?.scores || {};
    const cls = db.classes.find((c) => c.id === row.classId);
    const comps = db.scoreSettings[row.classGroup] || db.scoreSettings.PRIMARY;
    const classStudents = db.students.filter(
      (s) =>
        (s.classId === row.classId ||
          (cls &&
            (s.classId === cls.name ||
              (s as unknown as { class?: string }).class === cls.name))) &&
        s.mode === 'Active' &&
        doesStudentOfferSubject(s, cls, row.subjectId)
    );
    const init: Record<string, StudentScoreEntry> = {};
    for (const stu of classStudents) {
      if (hasScoreEntryValue(existing[stu.id], comps)) {
        init[stu.id] = { ...existing[stu.id] };
      }
    }
    setDraftScores(init);
    setModalCellInputs({});
    editedStudentIdsRef.current.clear();
    sessionEditedStudentIdsRef.current.clear();
    resetModalRequestedRef.current = false;
    setModalDirty(false);
    setModalAutoSaveStatus('idle');
    setModalSavedTime('');
    setModalStudentSearch('');
    setInputTarget(row);
  };

  // Sync untouched students live if remote updates arrive while score modal is open
  useEffect(() => {
    if (!inputTarget || resetModalRequestedRef.current || modalDirtyRef.current) return;
    const key = makeSheetKey(activeSession, activeTerm, inputTarget.classId, inputTarget.subjectId);
    const existing = db.scoreSheets[key]?.scores || {};
    const comps = db.scoreSettings[inputTarget.classGroup] || db.scoreSettings.PRIMARY;
    setDraftScores((prev) => {
      let changed = false;
      const next = { ...prev };
      const cls = db.classes.find((c) => c.id === inputTarget.classId);
      const classStudents = db.students.filter(
        (s) =>
          (s.classId === inputTarget.classId ||
            (cls &&
              (s.classId === cls.name ||
                (s as unknown as { class?: string }).class === cls.name))) &&
          s.mode === 'Active' &&
          doesStudentOfferSubject(s, cls, inputTarget.subjectId)
      );
      for (const stu of classStudents) {
        if (
          editedStudentIdsRef.current.has(stu.id) ||
          sessionEditedStudentIdsRef.current.has(stu.id)
        ) {
          continue;
        }
        const remoteEntry = existing[stu.id];
        if (hasScoreEntryValue(remoteEntry, comps)) {
          const cur = next[stu.id];
          if (
            !cur ||
            cur.ca1 !== remoteEntry.ca1 ||
            cur.ca2 !== remoteEntry.ca2 ||
            cur.ca3 !== remoteEntry.ca3 ||
            cur.exam !== remoteEntry.exam
          ) {
            next[stu.id] = { ...remoteEntry };
            changed = true;
          }
        } else if (next[stu.id] !== undefined) {
          delete next[stu.id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [inputTarget, db.scoreSheets, db.scoreSettings, db.classes, db.students, activeSession, activeTerm]);

  const targetStudents = useMemo(() => {
    const target = inputTarget || viewTarget;
    if (!target) return [];
    const cls = db.classes.find((c) => c.id === target.classId);
    return db.students
      .filter(
        (s) =>
          (s.classId === target.classId ||
            (cls &&
              (s.classId === cls.name ||
                (s as unknown as { class?: string }).class === cls.name))) &&
          s.mode === 'Active' &&
          doesStudentOfferSubject(s, cls, target.subjectId)
      )
      .sort((a, b) => getStudentFullName(a).localeCompare(getStudentFullName(b)));
  }, [inputTarget, viewTarget, db.students, db.classes]);

  const filteredModalStudents = useMemo(() => {
    const q = modalStudentSearch.trim().toLowerCase();
    if (!q) return targetStudents;
    return targetStudents.filter(
      (s) =>
        getStudentFullName(s).toLowerCase().includes(q) ||
        s.serialNumber.toLowerCase().includes(q)
    );
  }, [targetStudents, modalStudentSearch]);

  const excludedTargetStudents = useMemo(() => {
    const target = inputTarget;
    if (!target) return [];
    const cls = db.classes.find((c) => c.id === target.classId);
    return db.students
      .filter(
        (s) =>
          (s.classId === target.classId ||
            (cls &&
              (s.classId === cls.name ||
                (s as unknown as { class?: string }).class === cls.name))) &&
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

  const canStaffEdit = (row: AssessRow) => {
    if (row.isGenerated) return false;
    if (isAdmin) return true;
    if (db.staffSettings.scoreEntryLocked) return false;
    if (row.status === 'Submitted' && !db.staffSettings.allowStaffEditSubmittedScores) {
      return false;
    }
    const isClassTeacher = Boolean(
      currentStaff &&
        db.classTeacherAllocations.some(
          (ct) => ct.classId === row.classId && ct.staffId === currentStaff.id
        )
    );
    return Boolean(row.isMySubject || isClassTeacher);
  };

  const canStaffEditSingleSubject = (classId: string, subjectId: string) => {
    if (isClassResultGenerated(db, activeSession, activeTerm, classId)) return false;
    if (isAdmin) return true;
    if (db.staffSettings.scoreEntryLocked) return false;
    const sheet = db.scoreSheets[makeSheetKey(activeSession, activeTerm, classId, subjectId)];
    if (sheet?.status === 'Submitted' && !db.staffSettings.allowStaffEditSubmittedScores) {
      return false;
    }
    const alloc = db.subjectAllocations.find(
      (a) => a.classId === classId && a.subjectId === subjectId
    );
    const isClassTeacher = Boolean(
      currentStaff &&
        db.classTeacherAllocations.some(
          (ct) => ct.classId === classId && ct.staffId === currentStaff.id
        )
    );
    return Boolean(isClassTeacher || (currentStaff && alloc?.staffId === currentStaff.id));
  };

  const modalScoredCount = useMemo(() => {
    return targetStudents.filter((stu) =>
      hasScoreEntryValue(draftScores[stu.id], targetComponents)
    ).length;
  }, [targetStudents, draftScores, targetComponents]);

  const buildSanitizedModalScores = useCallback(
    (scoresMap: Record<string, StudentScoreEntry>) => {
      const sanitized: Record<string, StudentScoreEntry> = {};
      for (const stu of targetStudents) {
        const entry = scoresMap[stu.id];
        if (hasScoreEntryValue(entry, targetComponents)) {
          sanitized[stu.id] = entry;
        }
      }
      return sanitized;
    },
    [targetStudents, targetComponents]
  );

  const saveSubjectScoresRef = useRef(saveSubjectScores);
  saveSubjectScoresRef.current = saveSubjectScores;

  const flushModalAutoSave = useCallback(() => {
    if (!inputTarget || !modalDirty || inputTarget.isGenerated) return;
    const sanitized = buildSanitizedModalScores(draftScores);
    const editedIds = resetModalRequestedRef.current
      ? undefined
      : Array.from(editedStudentIdsRef.current);
    if (editedIds && editedIds.length === 0) {
      setModalDirty(false);
      return;
    }
    saveSubjectScoresRef.current(
      activeSession,
      activeTerm,
      inputTarget.classId,
      inputTarget.subjectId,
      sanitized,
      'Draft',
      {
        silent: true,
        preserveSubmittedStatus: true,
        editedStudentIds: editedIds,
      }
    );
    editedStudentIdsRef.current.clear();
    resetModalRequestedRef.current = false;
    setModalDirty(false);
    setModalAutoSaveStatus('saved');
    setModalSavedTime(
      new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    );
  }, [inputTarget, modalDirty, draftScores, buildSanitizedModalScores, activeSession, activeTerm]);

  // Debounced auto-save for Subject Score Entry Modal
  useEffect(() => {
    if (!inputTarget || !modalDirty || inputTarget.isGenerated) return;
    const timer = window.setTimeout(() => {
      flushModalAutoSave();
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [inputTarget, modalDirty, draftScores, flushModalAutoSave]);

  const closeInputModal = () => {
    if (modalDirty) {
      flushModalAutoSave();
    }
    setModalCellInputs({});
    editedStudentIdsRef.current.clear();
    sessionEditedStudentIdsRef.current.clear();
    resetModalRequestedRef.current = false;
    setInputTarget(null);
  };

  const handleResetScores = () => {
    setDraftScores({});
    setModalCellInputs({});
    editedStudentIdsRef.current.clear();
    sessionEditedStudentIdsRef.current.clear();
    resetModalRequestedRef.current = true;
    setModalDirty(true);
    setModalAutoSaveStatus('saving');
  };

  const handleSaveModal = (status: 'Draft' | 'Submitted') => {
    if (!inputTarget) return;
    const sanitized = buildSanitizedModalScores(draftScores);
    if (status === 'Submitted' && Object.keys(sanitized).length < targetStudents.length) {
      const missing = targetStudents.length - Object.keys(sanitized).length;
      showToast(
        `Saved, but ${missing} student(s) still need scores before result generation can run.`,
        'info'
      );
    }
    const editedIds = resetModalRequestedRef.current
      ? undefined
      : Array.from(editedStudentIdsRef.current);
    setModalCellInputs({});
    editedStudentIdsRef.current.clear();
    sessionEditedStudentIdsRef.current.clear();
    resetModalRequestedRef.current = false;
    setModalDirty(false);
    setModalAutoSaveStatus('idle');
    saveSubjectScores(
      activeSession,
      activeTerm,
      inputTarget.classId,
      inputTarget.subjectId,
      sanitized,
      status,
      editedIds ? { editedStudentIds: editedIds } : undefined
    );
    setInputTarget(null);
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
      const entry = draftScores[stu.id] || EMPTY_ENTRY;
      const hasVal = hasScoreEntryValue(entry, targetComponents);
      const total = hasVal ? computeEntryTotal(entry, targetComponents) : 0;
      const rule = lookupGrade(
        total,
        getStudentGradeRules(db, inputTarget.classGroup, stu)
      );
      return [
        stu.serialNumber,
        getStudentFullName(stu),
        ...enabledComps.map((c) => (hasVal ? entry[c.key] : '')),
        hasVal ? total : '',
        hasVal ? rule.grade : '-',
        hasVal ? rule.remark : 'NOT ENTERED',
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
      const rawEntry = sheet?.scores?.[stu.id];
      const hasVal = hasScoreEntryValue(rawEntry, targetComponents);
      const entry = hasVal ? rawEntry : undefined;
      const total = entry ? computeEntryTotal(entry, targetComponents) : 0;
      const grade = entry
        ? lookupGrade(total, getStudentGradeRules(db, viewTarget.classGroup, stu))
        : null;
      return { stu, entry, total, grade };
    });

    const regularItems = items.filter((i) => !i.stu.isSpecialStudent);
    const specialItems = items.filter((i) => Boolean(i.stu.isSpecialStudent));

    const regularScored = regularItems.filter((i) => i.entry);
    const rankableScored = regularScored.filter((i) => !isStudentPositionExempt(i.stu));
    const totals = regularScored.map((i) => i.total);
    const sorted = [...rankableScored].sort((a, b) => b.total - a.total);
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
      regularItems,
      specialItems,
      positions,
      highest: totals.length ? Math.max(...totals) : 0,
      lowest: totals.length ? Math.min(...totals) : 0,
      average: avg,
      passCount: regularScored.filter((i) => i.total >= 50).length,
      scoredCount: regularScored.length,
    };
  }, [
    viewTarget,
    db.scoreSheets,
    db.gradeSettings,
    db.specialGradeSettings,
    activeSession,
    activeTerm,
    targetStudents,
    targetComponents,
  ]);

  // By-Student offered vs removed subjects
  const studentSubjectSplit = useMemo(() => {
    if (!selectedStudent || !selectedStudentClass) {
      return { offered: [], removed: [] };
    }
    const isClassTeacher = Boolean(
      isAdmin ||
        (currentStaff &&
          db.classTeacherAllocations.some(
            (ct) => ct.classId === selectedStudentClass.id && ct.staffId === currentStaff.id
          ))
    );
    const offered: { id: string; name: string; shortForm: string }[] = [];
    const removed: { id: string; name: string; shortForm: string }[] = [];

    for (const subId of selectedStudentClass.subjectIds) {
      const sub = db.subjects.find((s) => s.id === subId);
      if (!sub) continue;
      // Teachers who are not admin and not the class teacher can only see and assess their assigned subjects
      if (!isAdmin && !isClassTeacher) {
        const alloc = db.subjectAllocations.find(
          (a) => a.classId === selectedStudentClass.id && a.subjectId === subId
        );
        if (!currentStaff || alloc?.staffId !== currentStaff.id) {
          continue;
        }
      }
      if (doesStudentOfferSubject(selectedStudent, selectedStudentClass, subId)) {
        offered.push(sub);
      } else {
        removed.push(sub);
      }
    }
    offered.sort((a, b) => a.name.localeCompare(b.name));
    removed.sort((a, b) => a.name.localeCompare(b.name));
    return { offered, removed };
  }, [
    selectedStudent,
    selectedStudentClass,
    db.subjects,
    db.subjectAllocations,
    db.classTeacherAllocations,
    isAdmin,
    currentStaff,
  ]);

  const studentComponents = selectedStudentClass
    ? db.scoreSettings[selectedStudentClass.group] || db.scoreSettings.PRIMARY
    : db.scoreSettings.PRIMARY;
  const studentGradeRules = selectedStudentClass
    ? getStudentGradeRules(db, selectedStudentClass.group, selectedStudent)
    : db.gradeSettings.PRIMARY;

  const studentAverageSummary = useMemo(() => {
    if (studentSubjectSplit.offered.length === 0) return { total: 0, avg: 0 };
    let sum = 0;
    let count = 0;
    for (const sub of studentSubjectSplit.offered) {
      const entry = studentDraftScores[sub.id];
      if (hasScoreEntryValue(entry, studentComponents)) {
        sum += computeEntryTotal(entry, studentComponents);
        count++;
      }
    }
    const denom = count > 0 ? count : studentSubjectSplit.offered.length;
    const avg = count > 0 ? Math.round((sum / denom) * 100) / 100 : 0;
    return { total: Math.round(sum * 100) / 100, avg };
  }, [studentSubjectSplit.offered, studentDraftScores, studentComponents]);

  const saveSingleStudentScoresRef = useRef(saveSingleStudentScores);
  saveSingleStudentScoresRef.current = saveSingleStudentScores;

  const flushStudentAutoSave = useCallback(() => {
    if (
      !studentDirty ||
      !selectedStudent ||
      !selectedStudentClass ||
      isSelectedStudentClassGenerated
    ) {
      return;
    }
    const payload: Record<string, StudentScoreEntry> = {};
    for (const sub of studentSubjectSplit.offered) {
      if (!editedSubjectIdsRef.current.has(sub.id)) continue;
      if (!canStaffEditSingleSubject(selectedStudentClass.id, sub.id)) continue;
      payload[sub.id] = studentDraftScores[sub.id] || EMPTY_ENTRY;
    }
    if (Object.keys(payload).length === 0) {
      setStudentDirty(false);
      return;
    }
    saveSingleStudentScoresRef.current(
      activeSession,
      activeTerm,
      selectedStudentClass.id,
      selectedStudent.id,
      payload,
      'Draft',
      { silent: true }
    );
    editedSubjectIdsRef.current.clear();
    setStudentDirty(false);
    setStudentAutoSaveStatus('saved');
    setStudentSavedTime(
      new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    );
  }, [
    studentDirty,
    selectedStudent,
    selectedStudentClass,
    isSelectedStudentClassGenerated,
    studentSubjectSplit.offered,
    studentDraftScores,
    activeSession,
    activeTerm,
  ]);

  // Debounced auto-save for Per-Student Score Entry
  useEffect(() => {
    if (
      entryMode !== 'by-student' ||
      !studentDirty ||
      !selectedStudent ||
      !selectedStudentClass ||
      isSelectedStudentClassGenerated
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      flushStudentAutoSave();
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [
    entryMode,
    studentDirty,
    selectedStudent,
    selectedStudentClass,
    isSelectedStudentClassGenerated,
    studentDraftScores,
    flushStudentAutoSave,
  ]);

  const latestModalFlushRef = useRef(flushModalAutoSave);
  latestModalFlushRef.current = flushModalAutoSave;

  const latestStudentFlushRef = useRef(flushStudentAutoSave);
  latestStudentFlushRef.current = flushStudentAutoSave;

  useEffect(() => {
    const flushPendingDrafts = () => {
      if (modalDirtyRef.current) {
        latestModalFlushRef.current();
      }
      if (studentDirtyRef.current) {
        latestStudentFlushRef.current();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingDrafts();
      }
    };
    window.addEventListener('pagehide', flushPendingDrafts);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushPendingDrafts);
      document.removeEventListener('visibilitychange', onVisibility);
      flushPendingDrafts();
    };
  }, []);

  const handleSaveByStudent = (status: 'Draft' | 'Submitted') => {
    if (!selectedStudent || !selectedStudentClass) return;
    if (isSelectedStudentClassGenerated) {
      showToast(
        `${selectedStudentClass.name} result is generated. Re-open it from Generate Result to edit scores.`,
        'error'
      );
      return;
    }
    const payload: Record<string, StudentScoreEntry> = {};
    for (const sub of studentSubjectSplit.offered) {
      if (!canStaffEditSingleSubject(selectedStudentClass.id, sub.id)) continue;
      if (status === 'Draft' && !editedSubjectIdsRef.current.has(sub.id)) continue;
      if (
        status === 'Submitted' &&
        !editedSubjectIdsRef.current.has(sub.id) &&
        !studentDraftScores[sub.id]
      ) {
        continue;
      }
      payload[sub.id] = studentDraftScores[sub.id] || EMPTY_ENTRY;
    }
    setStudentCellInputs({});
    editedSubjectIdsRef.current.clear();
    setStudentDirty(false);
    setStudentAutoSaveStatus('saved');
    setStudentSavedTime(
      new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    );
    if (Object.keys(payload).length === 0) {
      if (status === 'Submitted') {
        showToast('No entered scores to submit yet.', 'info');
      }
      return;
    }
    saveSingleStudentScores(
      activeSession,
      activeTerm,
      selectedStudentClass.id,
      selectedStudent.id,
      payload,
      status
    );
  };

  const selectedFilterClass =
    classFilter !== 'ALL' ? db.classes.find((c) => c.id === classFilter) : null;
  const isFilteredClassGenerated = selectedFilterClass
    ? isClassResultGenerated(db, activeSession, activeTerm, selectedFilterClass.id)
    : false;

  const getCellDisplayValue = (
    cellKey: string,
    cellInputs: Record<string, string>,
    rawEntry: StudentScoreEntry | undefined,
    hasVal: boolean,
    compKey: 'ca1' | 'ca2' | 'ca3' | 'exam'
  ): string | number => {
    if (Object.prototype.hasOwnProperty.call(cellInputs, cellKey)) {
      return cellInputs[cellKey];
    }
    if (rawEntry && rawEntry[compKey] > 0) return rawEntry[compKey];
    if (rawEntry && hasVal && rawEntry[compKey] === 0) return 0;
    return '';
  };

  const formatCellBuffer = (rawVal: string, max: number): { buffer: string; numeric: number } => {
    const trimmed = rawVal.trim();
    if (trimmed === '') {
      return { buffer: '', numeric: 0 };
    }
    const parsed = Number(trimmed);
    const clamped = Number.isFinite(parsed) ? Math.min(max, Math.max(0, parsed)) : 0;
    const buffer = Number.isFinite(parsed) && parsed > max ? String(max) : rawVal;
    return { buffer, numeric: clamped };
  };

  const updateStudentField = (
    subjectId: string,
    key: 'ca1' | 'ca2' | 'ca3' | 'exam',
    rawVal: string,
    max: number
  ) => {
    const cellKey = `${subjectId}::${key}`;
    const { buffer, numeric } = formatCellBuffer(rawVal, max);
    editedSubjectIdsRef.current.add(subjectId);
    sessionEditedSubjectIdsRef.current.add(subjectId);
    setStudentCellInputs((prev) => ({ ...prev, [cellKey]: buffer }));
    setStudentDraftScores((prev) => {
      const existing = prev[subjectId] || EMPTY_ENTRY;
      return {
        ...prev,
        [subjectId]: {
          ...existing,
          [key]: numeric,
        },
      };
    });
    setStudentDirty(true);
    setStudentAutoSaveStatus('saving');
  };

  const clearStudentCellBuffer = (subjectId: string, key: 'ca1' | 'ca2' | 'ca3' | 'exam') => {
    const cellKey = `${subjectId}::${key}`;
    setStudentCellInputs((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, cellKey)) return prev;
      const next = { ...prev };
      delete next[cellKey];
      return next;
    });
  };

  const updateDraftField = (
    studentId: string,
    key: 'ca1' | 'ca2' | 'ca3' | 'exam',
    rawVal: string,
    max: number
  ) => {
    const cellKey = `${studentId}::${key}`;
    const { buffer, numeric } = formatCellBuffer(rawVal, max);
    editedStudentIdsRef.current.add(studentId);
    sessionEditedStudentIdsRef.current.add(studentId);
    setModalCellInputs((prev) => ({ ...prev, [cellKey]: buffer }));
    setDraftScores((prev) => {
      const existing = prev[studentId] || EMPTY_ENTRY;
      return {
        ...prev,
        [studentId]: { ...existing, [key]: numeric },
      };
    });
    setModalDirty(true);
    setModalAutoSaveStatus('saving');
  };

  const clearModalCellBuffer = (studentId: string, key: 'ca1' | 'ca2' | 'ca3' | 'exam') => {
    const cellKey = `${studentId}::${key}`;
    setModalCellInputs((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, cellKey)) return prev;
      const next = { ...prev };
      delete next[cellKey];
      return next;
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-800">Score Entry &amp; Result</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            <span className="text-blue-600">Result</span> / Score Entry · {activeSession}{' '}
            {activeTerm}
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex w-full sm:w-auto rounded-lg border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => {
              if (studentDirty) flushStudentAutoSave();
              setEntryMode('by-subject');
            }}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              entryMode === 'by-subject'
                ? 'bg-[#52C4A9] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            By Subject
          </button>
          <button
            type="button"
            onClick={() => setEntryMode('by-student')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              entryMode === 'by-student'
                ? 'bg-[#52C4A9] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Per Student
          </button>
        </div>
      </div>

      {entryMode === 'by-subject' ? (
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-sm sm:text-base font-bold tracking-wide text-slate-700 uppercase">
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

          {isFilteredClassGenerated && selectedFilterClass && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  <strong>{selectedFilterClass.name}</strong> result is generated. Scores are locked and cannot be edited until re-opened (ungenerated).
                </span>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActivePage('generate-result')}
                  className="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700 cursor-pointer"
                >
                  Re-Open on Generate Result
                </button>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <button
              type="button"
              onClick={() => setOrderByClass((o) => !o)}
              className="w-full sm:w-auto rounded-lg bg-[#52C4A9] px-3.5 py-2 text-[11px] font-bold tracking-wide text-white hover:bg-[#40b398] cursor-pointer"
            >
              {orderByClass ? 'ORDER BY CLASS' : 'ORDER BY SUBJECT'}
            </button>

            <select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setPageIndex(0);
              }}
              className="w-full sm:w-56 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none"
            >
              <option value="ALL">All Classes</option>
              {availableClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {isClassResultGenerated(db, activeSession, activeTerm, c.id)
                    ? ' (Generated · Locked)'
                    : ''}
                </option>
              ))}
            </select>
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

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPageIndex(0);
                }}
                placeholder="Search subject or class..."
                className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                  <th className="py-3 px-4">Class</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Teacher</th>
                  <th className="py-3 px-4 text-center">Scored</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {paginated.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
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
                        <td className="py-3.5 px-4 text-center font-mono tabular-nums text-slate-600">
                          {row.scoredCount} / {row.offeringCount}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-block rounded px-2.5 py-0.5 text-[11px] font-bold text-white ${
                              row.isGenerated
                                ? 'bg-slate-700'
                                : row.status === 'Submitted' && row.scoredCount === row.offeringCount
                                  ? 'bg-emerald-600'
                                  : row.status === 'Submitted' || row.status === 'Draft'
                                    ? 'bg-amber-500'
                                    : 'bg-[#EF4444]'
                            }`}
                          >
                            {row.isGenerated
                              ? 'Generated · Locked'
                              : row.status === 'Submitted' && row.scoredCount < row.offeringCount
                                ? `Submitted (${row.offeringCount - row.scoredCount} missing)`
                                : row.status}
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
                              <span
                                title={
                                  row.isGenerated
                                    ? 'Locked because class result is generated. Re-open on Generate Result to edit.'
                                    : 'Locked by staff permissions'
                                }
                                className="inline-flex items-center gap-1 rounded bg-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-600"
                              >
                                <Lock className="h-3 w-3" />
                                {row.isGenerated ? 'Generated' : 'Locked'}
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

          {/* Mobile Card List View */}
          <div className="block md:hidden space-y-3">
            {paginated.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 px-4 text-center text-xs text-slate-400">
                No subject score sheets match the current filter.
              </div>
            ) : (
              paginated.map((row) => {
                const editable = canStaffEdit(row);
                return (
                  <div
                    key={`${row.classId}-${row.subjectId}`}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                          {row.className}
                        </p>
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          {row.subjectName}
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Teacher: {row.assignedStaffName} · Scored: {row.scoredCount}/{row.offeringCount}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-bold text-white ${
                          row.isGenerated
                            ? 'bg-slate-700'
                            : row.status === 'Submitted' && row.scoredCount === row.offeringCount
                              ? 'bg-emerald-600'
                              : row.status === 'Submitted' || row.status === 'Draft'
                                ? 'bg-amber-500'
                                : 'bg-[#EF4444]'
                        }`}
                      >
                        {row.isGenerated ? 'Generated' : row.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {editable ? (
                        <button
                          type="button"
                          onClick={() => openInputModal(row)}
                          className="rounded-lg bg-[#52C4A9] py-2.5 text-xs font-bold text-white hover:bg-[#40b398] cursor-pointer"
                        >
                          {row.status === 'Not Submitted' ? 'INPUT SCORES' : 'EDIT SCORES'}
                        </button>
                      ) : (
                        <span className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-200 py-2.5 text-xs font-semibold text-slate-600">
                          <Lock className="h-3.5 w-3.5" />
                          {row.isGenerated ? 'Locked (Gen)' : 'Locked'}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setViewTarget(row)}
                        className="rounded-lg bg-[#4A90E2] py-2.5 text-xs font-bold text-white hover:bg-blue-600 cursor-pointer"
                      >
                        VIEW SCORES
                      </button>
                    </div>
                  </div>
                );
              })
            )}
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
                className="rounded border border-slate-200 px-3 py-1.5 disabled:opacity-40 cursor-pointer"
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
                className="rounded border border-slate-200 px-3 py-1.5 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* BY-STUDENT RESULT INPUT VIEW */
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold tracking-wide text-slate-700 uppercase">
                STUDENT RESULT ENTRY — {activeSession} {activeTerm.toUpperCase()}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Input scores across all subjects for an individual student, or remove any subject that student is not offering.
              </p>
            </div>
            {selectedStudent && selectedStudentClass && (
              <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs tabular-nums">
                <button
                  type="button"
                  disabled={
                    isSelectedStudentClassGenerated ||
                    (!isAdmin && db.staffSettings.scoreEntryLocked) ||
                    studentSubjectSplit.offered.length === 0
                  }
                  onClick={() => {
                    if (studentDirty) flushStudentAutoSave();
                    setPhotoUploadTarget({
                      studentId: selectedStudent.id,
                      classId: selectedStudentClass.id,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#20C997] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17b083] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Upload Student Score Sheet
                </button>
                {selectedStudent.isSpecialStudent && (
                  <div className="rounded border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 font-bold text-indigo-700">
                    Special Student · Special Grading
                  </div>
                )}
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
                onChange={(e) => {
                  if (studentDirty) flushStudentAutoSave();
                  setSelectedStudentClassId(e.target.value);
                  setStudentListSearch('');
                }}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 focus:border-teal-500 focus:outline-none"
              >
                {availableClasses.length === 0 ? (
                  <option value="">No classes available</option>
                ) : (
                  availableClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.group})
                      {isClassResultGenerated(db, activeSession, activeTerm, c.id)
                        ? ' — Generated · Locked'
                        : ''}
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
                onChange={(e) => {
                  if (studentDirty) flushStudentAutoSave();
                  setSelectedStudentId(e.target.value);
                }}
                disabled={studentsInSelectedClass.length === 0}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 focus:border-teal-500 focus:outline-none disabled:opacity-50"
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

          {/* Per-Student Photo Upload Directory for Selected Class */}
          {selectedStudentClass && studentsInSelectedClass.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    Students in {selectedStudentClass.name} — Snap / Upload Full Score Photo
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Upload a picture of any student&apos;s full score sheet to automatically detect all their subjects and fill their scores.
                  </p>
                </div>
                <div className="relative w-full sm:w-56">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={studentListSearch}
                    onChange={(e) => setStudentListSearch(e.target.value)}
                    placeholder="Find student..."
                    className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Reg No</th>
                      <th className="py-2 px-3">Student Name</th>
                      <th className="py-2 px-3 text-center">Subjects Scored</th>
                      <th className="py-2 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {studentsInSelectedClass
                      .filter((stu) => {
                        const q = studentListSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          getStudentFullName(stu).toLowerCase().includes(q) ||
                          stu.serialNumber.toLowerCase().includes(q)
                        );
                      })
                      .map((stu) => {
                        const isCt = isSelectedStudentClassTeacher;
                        const visibleSubs = selectedStudentClass.subjectIds.filter((sid) => {
                          if (!doesStudentOfferSubject(stu, selectedStudentClass, sid)) return false;
                          if (isAdmin || isCt) return true;
                          const alloc = db.subjectAllocations.find(
                            (a) => a.classId === selectedStudentClass.id && a.subjectId === sid
                          );
                          return Boolean(currentStaff && alloc?.staffId === currentStaff.id);
                        });
                        const scoredSubs = visibleSubs.filter((sid) => {
                          const sheet =
                            db.scoreSheets[
                              makeSheetKey(activeSession, activeTerm, selectedStudentClass.id, sid)
                            ];
                          return hasScoreEntryValue(sheet?.scores?.[stu.id], studentComponents);
                        }).length;
                        const isCurrent = stu.id === selectedStudentId;

                        return (
                          <tr
                            key={stu.id}
                            className={isCurrent ? 'bg-teal-50/50' : 'hover:bg-slate-50/70'}
                          >
                            <td className="py-2 px-3 font-mono text-[11px] text-slate-500">
                              {stu.serialNumber}
                            </td>
                            <td className="py-2 px-3 font-semibold text-slate-800">
                              {getStudentFullName(stu)}
                            </td>
                            <td className="py-2 px-3 text-center font-mono text-slate-600">
                              {scoredSubs} / {visibleSubs.length}
                            </td>
                            <td className="py-2 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={
                                    isSelectedStudentClassGenerated ||
                                    (!isAdmin && db.staffSettings.scoreEntryLocked) ||
                                    visibleSubs.length === 0
                                  }
                                  onClick={() => {
                                    if (studentDirty) flushStudentAutoSave();
                                    setSelectedStudentId(stu.id);
                                    setPhotoUploadTarget({
                                      studentId: stu.id,
                                      classId: selectedStudentClass.id,
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 rounded bg-[#20C997] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#17b083] disabled:opacity-40 cursor-pointer"
                                >
                                  <Camera className="h-3 w-3" />
                                  Upload Photo
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (studentDirty) flushStudentAutoSave();
                                    setSelectedStudentId(stu.id);
                                  }}
                                  className={`rounded border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                                    isCurrent
                                      ? 'border-teal-600 bg-teal-600 text-white'
                                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                  }`}
                                >
                                  {isCurrent ? 'Selected' : 'View Scores'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {isSelectedStudentClassGenerated && selectedStudentClass && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  <strong>{selectedStudentClass.name}</strong> result has been generated. Scores are locked and cannot be edited unless re-opened from Generate Result.
                </span>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActivePage('generate-result')}
                  className="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700 cursor-pointer"
                >
                  Re-Open Result
                </button>
              )}
            </div>
          )}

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
                                {comp.label}{' '}
                                <span className="text-slate-400">(/{comp.max})</span>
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
                          const rawEntry = studentDraftScores[sub.id];
                          const hasVal = hasScoreEntryValue(rawEntry, studentComponents);
                          const entry = rawEntry || EMPTY_ENTRY;
                          const total = hasVal ? computeEntryTotal(entry, studentComponents) : 0;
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
                                      inputMode="decimal"
                                      min={0}
                                      max={comp.max}
                                      step="0.5"
                                      disabled={!editable}
                                      placeholder="0"
                                      value={getCellDisplayValue(
                                        `${sub.id}::${comp.key}`,
                                        studentCellInputs,
                                        rawEntry,
                                        hasVal,
                                        comp.key
                                      )}
                                      onFocus={(e) => e.target.select()}
                                      onBlur={() => clearStudentCellBuffer(sub.id, comp.key)}
                                      onChange={(e) =>
                                        updateStudentField(
                                          sub.id,
                                          comp.key,
                                          e.target.value,
                                          comp.max
                                        )
                                      }
                                      className="w-16 rounded border border-slate-300 px-2 py-1.5 text-center font-mono text-xs font-semibold focus:border-teal-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                                    />
                                  </td>
                                ))}
                              <td className="py-2.5 px-3 text-center font-bold text-slate-900">
                                {hasVal ? total : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span
                                  className={`font-bold ${
                                    !hasVal
                                      ? 'text-slate-400'
                                      : rule.point === 0 || rule.grade === 'F9' || rule.grade === 'S6'
                                        ? 'text-rose-600'
                                        : 'text-teal-700'
                                  }`}
                                >
                                  {hasVal ? rule.grade : '—'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-[11px] font-medium text-slate-600">
                                {hasVal ? rule.remark : 'NOT ENTERED'}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  disabled={
                                    isSelectedStudentClassGenerated ||
                                    (!isAdmin && !isSelectedStudentClassTeacher)
                                  }
                                  onClick={() =>
                                    toggleStudentSubjectExclusion(
                                      selectedStudent.id,
                                      sub.id,
                                      false
                                    )
                                  }
                                  title="Remove subject from this student only (other students in the class keep it)"
                                  className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-100 disabled:opacity-40 cursor-pointer"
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
                      const rawEntry = studentDraftScores[sub.id];
                      const hasVal = hasScoreEntryValue(rawEntry, studentComponents);
                      const entry = rawEntry || EMPTY_ENTRY;
                      const total = hasVal ? computeEntryTotal(entry, studentComponents) : 0;
                      const rule = lookupGrade(total, studentGradeRules);
                      const editable =
                        selectedStudentClass &&
                        canStaffEditSingleSubject(selectedStudentClass.id, sub.id);

                      return (
                        <div
                          key={sub.id}
                          className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
                        >
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <h4 className="font-display text-sm font-bold text-slate-800">
                              {sub.name}
                            </h4>
                            <div className="text-right">
                              <span className="inline-block rounded-lg bg-teal-50 px-2.5 py-1 font-bold text-teal-700 text-xs">
                                Total: {hasVal ? total : '—'}
                              </span>
                              <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                                {hasVal ? (
                                  <>
                                    Grade:{' '}
                                    <span
                                      className={
                                        rule.point === 0 || rule.grade === 'F9' || rule.grade === 'S6'
                                          ? 'text-rose-600 font-bold'
                                          : 'text-teal-700 font-bold'
                                      }
                                    >
                                      {rule.grade}
                                    </span>{' '}
                                    ({rule.remark})
                                  </>
                                ) : (
                                  'Not entered'
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            {studentComponents
                              .filter((c) => c.enabled)
                              .map((comp) => (
                                <div key={comp.key} className="space-y-1">
                                  <label className="block text-[11px] font-semibold text-slate-600">
                                    {comp.label}{' '}
                                    <span className="text-slate-400">(/{comp.max})</span>
                                  </label>
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    min={0}
                                    max={comp.max}
                                    step="0.5"
                                    disabled={!editable}
                                    placeholder="0"
                                    value={getCellDisplayValue(
                                      `${sub.id}::${comp.key}`,
                                      studentCellInputs,
                                      rawEntry,
                                      hasVal,
                                      comp.key
                                    )}
                                    onFocus={(e) => e.target.select()}
                                    onBlur={() => clearStudentCellBuffer(sub.id, comp.key)}
                                    onChange={(e) =>
                                      updateStudentField(
                                        sub.id,
                                        comp.key,
                                        e.target.value,
                                        comp.max
                                      )
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-center font-mono text-sm font-bold text-slate-800 focus:border-teal-500 focus:outline-none disabled:bg-slate-100"
                                  />
                                </div>
                              ))}
                          </div>
                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              disabled={isSelectedStudentClassGenerated}
                              onClick={() =>
                                toggleStudentSubjectExclusion(
                                  selectedStudent.id,
                                  sub.id,
                                  false
                                )
                              }
                              className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100 disabled:opacity-40 cursor-pointer"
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
                    Subjects Removed for {getStudentFullName(selectedStudent)} Only (
                    {studentSubjectSplit.removed.length}):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {studentSubjectSplit.removed.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        disabled={isSelectedStudentClassGenerated}
                        onClick={() =>
                          toggleStudentSubjectExclusion(selectedStudent.id, sub.id, true)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-40 cursor-pointer"
                      >
                        <PlusCircle className="h-3.5 w-3.5 text-teal-600" />
                        Re-add {sub.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-4">
                <div className="text-xs">
                  {studentAutoSaveStatus === 'saving' ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Saving changes...
                    </span>
                  ) : studentAutoSaveStatus === 'saved' ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                      <Check className="h-3.5 w-3.5" />
                      Auto-saved at {studentSavedTime}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      Scores auto-save as you type
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 ml-auto">
                  <button
                    type="button"
                    disabled={
                      studentSubjectSplit.offered.length === 0 || isSelectedStudentClassGenerated
                    }
                    onClick={() => handleSaveByStudent('Draft')}
                    className="flex-1 sm:flex-initial rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-40 cursor-pointer"
                  >
                    Save Student Draft
                  </button>
                  <button
                    type="button"
                    disabled={
                      studentSubjectSplit.offered.length === 0 || isSelectedStudentClassGenerated
                    }
                    onClick={() => handleSaveByStudent('Submitted')}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#20C997] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#17b083] disabled:opacity-40 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Submit Student Scores
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* INPUT / EDIT SCORES MODAL (Class × Subject) */}
      {inputTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 sm:p-5">
          <div className="flex h-[94vh] sm:h-auto sm:max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl sm:rounded-xl bg-white shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-sm sm:text-base font-bold text-slate-800 truncate">
                    {inputTarget.className} · {inputTarget.subjectName}
                  </h3>
                  {modalAutoSaveStatus === 'saving' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Saving...
                    </span>
                  ) : modalAutoSaveStatus === 'saved' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                      <Check className="h-3 w-3" />
                      Auto-saved {modalSavedTime}
                    </span>
                  ) : (
                    <span className="hidden sm:inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-500">
                      Auto-save on
                    </span>
                  )}
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500">
                  {activeSession} {activeTerm} ·{' '}
                  <span className="font-semibold text-teal-700">
                    {modalScoredCount}/{targetStudents.length} scored
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={handleExportSheetCsv}
                  disabled={targetStudents.length === 0}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-teal-600" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={handleResetScores}
                  disabled={targetStudents.length === 0}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
                  Clear
                </button>
                <button
                  type="button"
                  onClick={closeInputModal}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Quick Student Search Inside Modal */}
            {targetStudents.length > 0 && (
              <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 sm:px-6 flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={modalStudentSearch}
                    onChange={(e) => setModalStudentSearch(e.target.value)}
                    placeholder="Filter student by name or reg no..."
                    className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-teal-500 focus:outline-none"
                  />
                </div>
                {modalScoredCount < targetStudents.length && (
                  <span className="text-[11px] font-medium text-amber-700">
                    {targetStudents.length - modalScoredCount} student(s) still missing scores
                  </span>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {targetStudents.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  No active students in {inputTarget.className} are currently enrolled for{' '}
                  {inputTarget.subjectName}. Admit students or restore exempted students below.
                </div>
              ) : filteredModalStudents.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No student matches &ldquo;{modalStudentSearch}&rdquo;.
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
                                {comp.label}{' '}
                                <span className="text-slate-400">(/{comp.max})</span>
                              </th>
                            ))}
                          <th className="py-2.5 px-3 text-center">Total (100)</th>
                          <th className="py-2.5 px-3 text-center">Grade</th>
                          <th className="py-2.5 px-3">Remark</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {filteredModalStudents.map((stu) => {
                          const rawEntry = draftScores[stu.id];
                          const hasVal = hasScoreEntryValue(rawEntry, targetComponents);
                          const entry = rawEntry || EMPTY_ENTRY;
                          const total = hasVal ? computeEntryTotal(entry, targetComponents) : 0;
                          const rule = lookupGrade(
                            total,
                            getStudentGradeRules(db, inputTarget.classGroup, stu)
                          );

                          return (
                            <tr key={stu.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 font-mono text-slate-500">
                                {stu.serialNumber}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-800">
                                {getStudentFullName(stu)}
                                {stu.isSpecialStudent && (
                                  <span className="ml-1.5 rounded border border-indigo-200 bg-indigo-50 px-1 py-0.5 text-[9px] font-bold text-indigo-700">
                                    SPECIAL
                                  </span>
                                )}
                              </td>
                              {targetComponents
                                .filter((c) => c.enabled)
                                .map((comp) => (
                                  <td key={comp.key} className="py-2 px-2 text-center">
                                    <input
                                      type="number"
                                      inputMode="decimal"
                                      min={0}
                                      max={comp.max}
                                      step="0.5"
                                      placeholder="0"
                                      value={getCellDisplayValue(
                                        `${stu.id}::${comp.key}`,
                                        modalCellInputs,
                                        rawEntry,
                                        hasVal,
                                        comp.key
                                      )}
                                      onFocus={(e) => e.target.select()}
                                      onBlur={() => clearModalCellBuffer(stu.id, comp.key)}
                                      onChange={(e) =>
                                        updateDraftField(
                                          stu.id,
                                          comp.key,
                                          e.target.value,
                                          comp.max
                                        )
                                      }
                                      className="w-16 rounded border border-slate-300 px-2 py-1.5 text-center font-mono text-xs font-semibold focus:border-teal-500 focus:outline-none"
                                    />
                                  </td>
                                ))}
                              <td className="py-2.5 px-3 text-center font-bold text-slate-900">
                                {hasVal ? total : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span
                                  className={`font-bold ${
                                    !hasVal
                                      ? 'text-slate-400'
                                      : rule.point === 0 || rule.grade === 'F9' || rule.grade === 'S6'
                                        ? 'text-rose-600'
                                        : 'text-teal-700'
                                  }`}
                                >
                                  {hasVal ? rule.grade : '—'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-[11px] font-medium text-slate-600">
                                {hasVal ? rule.remark : 'NOT ENTERED'}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPhotoUploadTarget({
                                        studentId: stu.id,
                                        classId: inputTarget.classId,
                                        fromSheetModal: true,
                                      })
                                    }
                                    title={`Snap or upload full score sheet for ${getStudentFullName(stu)} (all subjects)`}
                                    className="inline-flex items-center gap-1 rounded border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-100 cursor-pointer"
                                  >
                                    <Camera className="h-3 w-3" />
                                    Snap Photo
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      toggleStudentSubjectExclusion(
                                        stu.id,
                                        inputTarget.subjectId,
                                        false
                                      );
                                      editedStudentIdsRef.current.add(stu.id);
                                      sessionEditedStudentIdsRef.current.add(stu.id);
                                      setDraftScores((prev) => {
                                        const next = { ...prev };
                                        delete next[stu.id];
                                        return next;
                                      });
                                      setModalDirty(true);
                                      setModalAutoSaveStatus('saving');
                                    }}
                                    title="Remove this subject from this student only (other students in class keep it)"
                                    className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-100 cursor-pointer"
                                  >
                                    <UserMinus className="h-3 w-3" />
                                    Not Offering
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card Stack View */}
                  <div className="block sm:hidden space-y-3">
                    {filteredModalStudents.map((stu, idx) => {
                      const rawEntry = draftScores[stu.id];
                      const hasVal = hasScoreEntryValue(rawEntry, targetComponents);
                      const entry = rawEntry || EMPTY_ENTRY;
                      const total = hasVal ? computeEntryTotal(entry, targetComponents) : 0;
                      const rule = lookupGrade(
                        total,
                        getStudentGradeRules(db, inputTarget.classGroup, stu)
                      );

                      return (
                        <div
                          key={stu.id}
                          className={`rounded-xl border p-4 shadow-xs space-y-3 ${
                            hasVal
                              ? 'border-teal-200 bg-white'
                              : 'border-slate-200 bg-slate-50/40'
                          }`}
                        >
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <div className="min-w-0 pr-2">
                              <span className="font-mono text-[11px] text-slate-500">
                                #{idx + 1} · {stu.serialNumber}
                              </span>
                              <h4 className="font-display text-sm font-bold text-slate-800 truncate">
                                {getStudentFullName(stu)}
                                {stu.isSpecialStudent && (
                                  <span className="ml-1.5 rounded border border-indigo-200 bg-indigo-50 px-1 py-0.5 text-[9px] font-bold text-indigo-700 align-middle">
                                    SPECIAL
                                  </span>
                                )}
                              </h4>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="inline-block rounded-lg bg-teal-50 px-2.5 py-1 font-bold text-teal-700 text-sm">
                                {hasVal ? `Total: ${total}` : 'Pending'}
                              </span>
                              <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                                {hasVal ? (
                                  <>
                                    <span
                                      className={
                                        rule.point === 0 || rule.grade === 'F9' || rule.grade === 'S6'
                                          ? 'text-rose-600 font-bold'
                                          : 'text-teal-700 font-bold'
                                      }
                                    >
                                      {rule.grade}
                                    </span>{' '}
                                    · {rule.remark}
                                  </>
                                ) : (
                                  'Tap below to enter'
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            {targetComponents
                              .filter((c) => c.enabled)
                              .map((comp) => (
                                <div key={comp.key} className="space-y-1">
                                  <label className="block text-[11px] font-semibold text-slate-600">
                                    {comp.label}{' '}
                                    <span className="text-slate-400">(/{comp.max})</span>
                                  </label>
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    min={0}
                                    max={comp.max}
                                    step="0.5"
                                    placeholder="0"
                                    value={getCellDisplayValue(
                                      `${stu.id}::${comp.key}`,
                                      modalCellInputs,
                                      rawEntry,
                                      hasVal,
                                      comp.key
                                    )}
                                    onFocus={(e) => e.target.select()}
                                    onBlur={() => clearModalCellBuffer(stu.id, comp.key)}
                                    onChange={(e) =>
                                      updateDraftField(
                                        stu.id,
                                        comp.key,
                                        e.target.value,
                                        comp.max
                                      )
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-center font-mono text-base font-bold text-slate-900 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
                                  />
                                </div>
                              ))}
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                setPhotoUploadTarget({
                                  studentId: stu.id,
                                  classId: inputTarget.classId,
                                  fromSheetModal: true,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-100 cursor-pointer"
                            >
                              <Camera className="h-3.5 w-3.5" />
                              Snap Photo
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                toggleStudentSubjectExclusion(
                                  stu.id,
                                  inputTarget.subjectId,
                                  false
                                );
                                editedStudentIdsRef.current.add(stu.id);
                                sessionEditedStudentIdsRef.current.add(stu.id);
                                setDraftScores((prev) => {
                                  const next = { ...prev };
                                  delete next[stu.id];
                                  return next;
                                });
                                setModalDirty(true);
                                setModalAutoSaveStatus('saving');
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
                    Students Not Offering {inputTarget.subjectName} (
                    {excludedTargetStudents.length}):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {excludedTargetStudents.map((stu) => (
                      <button
                        key={stu.id}
                        type="button"
                        onClick={() => {
                          toggleStudentSubjectExclusion(stu.id, inputTarget.subjectId, true);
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

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6 sm:py-3.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                <span>
                  {modalScoredCount} of {targetStudents.length} student(s) scored
                </span>
                <span className="text-slate-300">·</span>
                <span className="text-[11px] text-slate-500">
                  {modalAutoSaveStatus === 'saving'
                    ? 'Saving...'
                    : modalAutoSaveStatus === 'saved'
                      ? `Auto-saved at ${modalSavedTime}`
                      : 'Changes auto-save automatically'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeInputModal}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveModal('Draft')}
                  className="flex-1 sm:flex-initial rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-amber-600 cursor-pointer"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveModal('Submitted')}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#20C997] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 sm:p-5">
          <div className="flex h-[90vh] sm:h-auto sm:max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl sm:rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-800 flex items-center gap-2">
                  <BarChart2 className="h-4 w-4 text-blue-600 shrink-0" />
                  {viewTarget.className} · {viewTarget.subjectName} — Score Sheet
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500">
                  Status: {viewTarget.isGenerated ? 'Generated (Locked)' : viewTarget.status} ·
                  Last Updated by {viewStats.sheet?.updatedBy || 'N/A'}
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

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3 sm:px-6 text-xs tabular-nums">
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

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              <div className="overflow-x-auto">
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
                    {viewStats.regularItems.map(({ stu, entry, total, grade }) => (
                      <tr key={stu.id}>
                        <td className="py-2.5 px-3 font-bold text-teal-700">
                          {entry
                            ? isStudentPositionExempt(stu)
                              ? '—'
                              : formatOrdinal(viewStats.positions[stu.id] || 0)
                            : '-'}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-500">
                          {stu.serialNumber}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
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

              {viewStats.specialItems.length > 0 && (
                <div className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/40 p-3.5">
                  <p className="text-xs font-bold text-indigo-900">
                    Special Students — Graded Separately ({viewStats.specialItems.length}, No Class Position)
                  </p>
                  <div className="overflow-x-auto bg-white rounded border border-indigo-100">
                    <table className="w-full text-left border-collapse text-xs tabular-nums">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="py-2 px-3">Reg No</th>
                          <th className="py-2 px-3">Student Name</th>
                          {targetComponents
                            .filter((c) => c.enabled)
                            .map((c) => (
                              <th key={c.key} className="py-2 px-2 text-center">
                                {c.label}
                              </th>
                            ))}
                          <th className="py-2 px-3 text-center">Total</th>
                          <th className="py-2 px-3 text-center">Special Grade</th>
                          <th className="py-2 px-3">Remark</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {viewStats.specialItems.map(({ stu, entry, total, grade }) => (
                          <tr key={stu.id}>
                            <td className="py-2 px-3 font-mono text-slate-500">
                              {stu.serialNumber}
                            </td>
                            <td className="py-2 px-3 font-semibold text-slate-800 whitespace-nowrap">
                              {getStudentFullName(stu)}
                              <span className="ml-1.5 rounded border border-indigo-200 bg-indigo-50 px-1 py-0.5 text-[9px] font-bold text-indigo-700">
                                SPECIAL
                              </span>
                            </td>
                            {targetComponents
                              .filter((c) => c.enabled)
                              .map((c) => (
                                <td key={c.key} className="py-2 px-2 text-center">
                                  {entry ? entry[c.key] : '-'}
                                </td>
                              ))}
                            <td className="py-2 px-3 text-center font-bold">
                              {entry ? total : '-'}
                            </td>
                            <td className="py-2 px-3 text-center font-bold text-indigo-700">
                              {grade ? grade.grade : '-'}
                            </td>
                            <td className="py-2 px-3 text-slate-600">
                              {grade ? grade.remark : 'NOT ENTERED'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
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
      {/* Per-Student Snap / Upload Score Photo Modal */}
      {photoUploadTarget && (
        <UploadScoresModal
          isOpen={true}
          onClose={() => setPhotoUploadTarget(null)}
          studentId={photoUploadTarget.studentId}
          classId={photoUploadTarget.classId}
          onScoresApplied={
            photoUploadTarget.fromSheetModal && inputTarget
              ? (appliedBySubject) => {
                  const patchMap = appliedBySubject[inputTarget.subjectId];
                  if (!patchMap) return;
                  setModalCellInputs((prev) => {
                    const next = { ...prev };
                    for (const stuId of Object.keys(patchMap)) {
                      for (const key of ['ca1', 'ca2', 'ca3', 'exam'] as const) {
                        delete next[`${stuId}::${key}`];
                      }
                    }
                    return next;
                  });
                  setDraftScores((prev) => {
                    const next = { ...prev };
                    for (const [stuId, patch] of Object.entries(patchMap)) {
                      const base = next[stuId] || { ...EMPTY_ENTRY };
                      next[stuId] = {
                        ca1: patch.ca1 !== undefined ? patch.ca1 : base.ca1,
                        ca2: patch.ca2 !== undefined ? patch.ca2 : base.ca2,
                        ca3: patch.ca3 !== undefined ? patch.ca3 : base.ca3,
                        exam: patch.exam !== undefined ? patch.exam : base.exam,
                      };
                    }
                    return next;
                  });
                }
              : undefined
          }
        />
      )}
    </div>
  );
};
