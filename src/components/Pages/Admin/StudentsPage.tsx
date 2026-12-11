import React, { useMemo, useState } from 'react';
import { ChevronDown, Lock, Plus, Search, Trash2, X } from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { Student } from '../../../types/portal';
import {
  calculateAge,
  exportRowsToCsv,
  getStudentFullName,
  getStudentOfferedSubjectIds,
  isClassResultGenerated,
} from '../../../utils/examEngine';
import { AdmitStudentModal } from '../../Modals/AdmitStudentModal';

export const StudentsPage: React.FC = () => {
  const {
    db,
    deleteStudent,
    deleteStudents,
    toggleStudentMode,
    updateStudent,
    updateStudentSubjects,
    toggleSpecialStudent,
    linkStudentParent,
    bulkPromoteStudents,
    setActivePage,
  } = usePortal();

  const [classFilter, setClassFilter] = useState('ALL');
  const [subclassFilter, setSubclassFilter] = useState('ALL');
  const [specialFilter, setSpecialFilter] = useState<'ALL' | 'SPECIAL' | 'REGULAR'>('ALL');
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(50);
  const [sortAsc, setSortAsc] = useState(true);

  const [admitOpen, setAdmitOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [otherActionsOpen, setOtherActionsOpen] = useState(false);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteTargetStu, setDeleteTargetStu] = useState<Student | null>(null);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);

  // Subject Allocation Modal per Student
  const [subjectModalStu, setSubjectModalStu] = useState<Student | null>(null);
  const [tempSubjects, setTempSubjects] = useState<string[]>([]);

  // Result Setting Modal per Student
  const [settingModalStu, setSettingModalStu] = useState<Student | null>(null);
  const [isSpecialSetting, setIsSpecialSetting] = useState(false);
  const [exemptPos, setExemptPos] = useState(false);
  const [holdRes, setHoldRes] = useState(false);
  const [specialNote, setSpecialNote] = useState('');

  // Link Parent Modal
  const [parentModalStu, setParentModalStu] = useState<Student | null>(null);
  const [selectedParentId, setSelectedParentId] = useState<string>('');

  // Bulk Promote Modal
  const [promoteModalOpen, setPromoteModalOpen] = useState(false);
  const [fromCls, setFromCls] = useState('');
  const [toCls, setToCls] = useState('');

  const availableSubclasses = useMemo(() => {
    if (classFilter === 'ALL') {
      const set = new Set<string>(['NONE']);
      db.classes.forEach((c) => c.subclasses.forEach((sc) => set.add(sc)));
      return Array.from(set);
    }
    const cls = db.classes.find((c) => c.id === classFilter);
    return ['NONE', ...(cls?.subclasses || [])];
  }, [classFilter, db.classes]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.students
      .filter((s) => {
        if (classFilter !== 'ALL' && s.classId !== classFilter) return false;
        if (subclassFilter !== 'ALL' && s.subclass !== subclassFilter) return false;
        if (specialFilter === 'SPECIAL' && !s.isSpecialStudent) return false;
        if (specialFilter === 'REGULAR' && s.isSpecialStudent) return false;
        if (!q) return true;
        const fullName = getStudentFullName(s).toLowerCase();
        return (
          fullName.includes(q) ||
          s.serialNumber.toLowerCase().includes(q) ||
          s.type.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const na = getStudentFullName(a);
        const nb = getStudentFullName(b);
        return sortAsc ? na.localeCompare(nb) : nb.localeCompare(na);
      });
  }, [db.students, classFilter, subclassFilter, specialFilter, search, sortAsc]);

  const activeSession = db.schoolInfo.activeSession;
  const activeTerm = db.schoolInfo.activeTerm;

  const selectedHasLocked = useMemo(
    () =>
      selectedIds.some((sid) => {
        const stu = db.students.find((item) => item.id === sid);
        return stu
          ? isClassResultGenerated(db, activeSession, activeTerm, stu.classId)
          : false;
      }),
    [selectedIds, db, activeSession, activeTerm]
  );

  const displayed = filteredStudents.slice(0, pageSize);

  const selectedClassName =
    classFilter === 'ALL'
      ? 'ALL'
      : db.classes.find((c) => c.id === classFilter)?.name || 'ALL';

  const handleExportCsv = () => {
    exportRowsToCsv(
      `glolight-students-${selectedClassName.toLowerCase()}.csv`,
      ['Serial Number', 'Student Name', 'Class', 'Subclass', 'Gender', 'Age', 'Type', 'Special Student', 'Mode'],
      filteredStudents.map((s) => [
        s.serialNumber,
        getStudentFullName(s),
        db.classes.find((c) => c.id === s.classId)?.name || '',
        s.subclass,
        s.gender,
        calculateAge(s.dateOfBirth),
        s.type,
        s.isSpecialStudent ? 'YES' : 'NO',
        s.mode,
      ])
    );
    setOtherActionsOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Header Card matching Screenshot 2 */}
      <div className="rounded-xl border border-slate-200/80 bg-white px-6 py-5 shadow-xs">
        <h1 className="font-display text-2xl font-bold text-slate-800">Students</h1>
        <p className="mt-1 text-xs text-slate-600">
          Viewing: <span className="font-bold text-slate-900">{selectedClassName}</span>
        </p>
      </div>

      {/* Filter & Actions Bar matching Screenshot 2 */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="md:col-span-4 flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
          <label className="text-xs font-bold tracking-wide text-slate-600 shrink-0">
            CLASS
          </label>
          <select
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setSubclassFilter('ALL');
            }}
            className="w-full rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none"
          >
            <option value="ALL">ALL</option>
            {db.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
          <label className="text-xs font-bold tracking-wide text-slate-600 shrink-0">
            SUBCLASS
          </label>
          <select
            value={subclassFilter}
            onChange={(e) => setSubclassFilter(e.target.value)}
            className="w-full rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none"
          >
            <option value="ALL">ALL</option>
            {availableSubclasses.map((sc) => (
              <option key={sc} value={sc}>
                {sc}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 relative flex items-center justify-center rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
          <button
            type="button"
            onClick={() => setOtherActionsOpen((o) => !o)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#52C4A9] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#40b398] transition-colors whitespace-nowrap cursor-pointer"
          >
            Other Actions
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          {otherActionsOpen && (
            <>
              <div
                className="fixed inset-0 z-20"
                onClick={() => setOtherActionsOpen(false)}
              />
              <div className="absolute top-full left-4 right-4 z-30 mt-1 rounded-lg border border-slate-200 bg-white py-1 text-xs shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setOtherActionsOpen(false);
                    setPromoteModalOpen(true);
                  }}
                  className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Promote Class Students
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Export Student List (CSV)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOtherActionsOpen(false);
                    setActivePage('custom-print');
                  }}
                  className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Print ID Cards / Class List
                </button>
              </div>
            </>
          )}
        </div>

        <div className="md:col-span-2 flex items-center justify-center rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
          <button
            type="button"
            onClick={() => {
              setEditingStudent(null);
              setAdmitOpen(true);
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#DF2C3B] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#c82331] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Admit Student
          </button>
        </div>
      </div>

      {/* Table Card */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span>Show</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="rounded border border-slate-200 px-2 py-1 text-xs focus:outline-none"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
              <span>entries</span>
            </div>
            <div className="flex items-center gap-2">
              <span>Category:</span>
              <select
                value={specialFilter}
                onChange={(e) =>
                  setSpecialFilter(e.target.value as 'ALL' | 'SPECIAL' | 'REGULAR')
                }
                className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 focus:outline-none"
              >
                <option value="ALL">All Students</option>
                <option value="SPECIAL">Special Students Only</option>
                <option value="REGULAR">Regular Students Only</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {selectedIds.length > 0 && (
              <button
                type="button"
                disabled={selectedHasLocked}
                title={
                  selectedHasLocked
                    ? 'Cannot bulk delete: one or more selected students belong to a generated class'
                    : 'Delete selected students'
                }
                onClick={() => setBulkDeleteConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Selected ({selectedIds.length})
              </button>
            )}
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span>Search:</span>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name or serial..."
                  className="rounded border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto min-h-[200px]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                <th className="py-3 px-3 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all displayed students"
                    checked={
                      displayed.length > 0 &&
                      displayed.every((s) => selectedIds.includes(s.id))
                    }
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds(displayed.map((s) => s.id));
                      } else {
                        setSelectedIds([]);
                      }
                    }}
                    className="h-3.5 w-3.5 rounded text-teal-600 cursor-pointer"
                  />
                </th>
                <th
                  onClick={() => setSortAsc((s) => !s)}
                  className="py-3 px-3 cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  Student Name ↕
                </th>
                <th className="py-3 px-3 whitespace-nowrap">Age</th>
                <th className="py-3 px-3 whitespace-nowrap">Parent</th>
                <th className="py-3 px-3 whitespace-nowrap">Type</th>
                <th className="py-3 px-3 whitespace-nowrap">Passport</th>
                <th className="py-3 px-3 whitespace-nowrap">Class</th>
                <th className="py-3 px-3 whitespace-nowrap">Subclass</th>
                <th className="py-3 px-3 whitespace-nowrap">Subjects</th>
                <th className="py-3 px-3 whitespace-nowrap">Serial Number</th>
                <th className="py-3 px-3 whitespace-nowrap">Result Settings</th>
                <th className="py-3 px-3 whitespace-nowrap">Mode</th>
                <th className="py-3 px-3 whitespace-nowrap text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {displayed.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-10 text-center text-slate-400">
                    No students match your current filter.
                  </td>
                </tr>
              ) : (
                displayed.map((stu, idx) => {
                  const cls = db.classes.find((c) => c.id === stu.classId);
                  const isStuClassLocked = isClassResultGenerated(
                    db,
                    activeSession,
                    activeTerm,
                    stu.classId
                  );
                  const settingCount =
                    (stu.resultSetting.exemptFromPosition ? 1 : 0) +
                    (stu.resultSetting.holdResult ? 1 : 0) +
                    (stu.resultSetting.specialNote ? 1 : 0);
                  const isNearBottom = displayed.length > 3 && idx >= displayed.length - 2;

                  return (
                    <tr key={stu.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${getStudentFullName(stu)}`}
                          checked={selectedIds.includes(stu.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIds((prev) =>
                                prev.includes(stu.id) ? prev : [...prev, stu.id]
                              );
                            } else {
                              setSelectedIds((prev) => prev.filter((id) => id !== stu.id));
                            }
                          }}
                          className="h-3.5 w-3.5 rounded text-teal-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-700 min-w-[180px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{getStudentFullName(stu)}</span>
                          {stu.isSpecialStudent && (
                            <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-indigo-700">
                              SPECIAL
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                        {calculateAge(stu.dateOfBirth)} yrs
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setParentModalStu(stu);
                            setSelectedParentId(stu.parentId || '');
                          }}
                          className={`font-semibold cursor-pointer hover:underline ${
                            stu.parentId ? 'text-emerald-600' : 'text-rose-500'
                          }`}
                        >
                          {stu.parentId ? 'YES' : 'NO'}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                        {stu.type}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {stu.passportUrl ? (
                          <div className="inline-flex items-center gap-2">
                            <img
                              src={stu.passportUrl}
                              alt={getStudentFullName(stu)}
                              className="h-10 w-10 rounded-full object-cover object-[50%_18%] border border-slate-200 bg-slate-50 contrast-[1.04]"
                            />
                            <span className="font-semibold text-emerald-600">YES</span>
                          </div>
                        ) : (
                          <span className="font-semibold text-amber-600">NO</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setClassFilter(stu.classId)}
                          className="inline-flex items-center gap-1 text-blue-600 underline decoration-dashed underline-offset-4 hover:text-blue-800 cursor-pointer"
                        >
                          <span>{cls?.name || 'N/A'}</span>
                          {isStuClassLocked && (
                            <span title="Class result generated & locked">
                              <Lock className="h-3 w-3 text-amber-600" />
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-blue-600 underline decoration-dashed underline-offset-4">
                        {stu.subclass || 'NONE'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSubjectModalStu(stu);
                            setTempSubjects(getStudentOfferedSubjectIds(stu, cls));
                          }}
                          className={`rounded-full border px-3.5 py-1 text-[11px] font-semibold shadow-xs transition-colors cursor-pointer tabular-nums ${
                            isStuClassLocked
                              ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              : 'border-emerald-500 bg-white text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          Subjects ({getStudentOfferedSubjectIds(stu, cls).length})
                          {isStuClassLocked ? ' · Locked' : ''}
                        </button>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {stu.serialNumber}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSettingModalStu(stu);
                            setIsSpecialSetting(Boolean(stu.isSpecialStudent));
                            setExemptPos(
                              Boolean(stu.isSpecialStudent || stu.resultSetting.exemptFromPosition)
                            );
                            setHoldRes(stu.resultSetting.holdResult);
                            setSpecialNote(stu.resultSetting.specialNote);
                          }}
                          className="rounded-full border border-emerald-500 bg-white px-3.5 py-1 text-[11px] font-semibold text-emerald-700 shadow-xs hover:bg-emerald-50 transition-colors cursor-pointer tabular-nums"
                        >
                          Setting ({settingCount})
                        </button>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isStuClassLocked}
                          title={
                            isStuClassLocked
                              ? 'Locked: re-open class result before changing student mode'
                              : 'Toggle Active / Suspended'
                          }
                          onClick={() => toggleStudentMode(stu.id)}
                          className={`font-semibold underline decoration-dashed underline-offset-4 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                            stu.mode === 'Active' ? 'text-teal-600' : 'text-rose-500'
                          }`}
                        >
                          {stu.mode}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap relative">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenRowMenuId(openRowMenuId === stu.id ? null : stu.id)
                            }
                            className="inline-flex items-center gap-1 rounded bg-[#52C4A9] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#40b398] cursor-pointer"
                          >
                            Action
                            <ChevronDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={isStuClassLocked}
                            title={
                              isStuClassLocked
                                ? 'Locked: re-open class result before deleting student'
                                : 'Delete Student'
                            }
                            onClick={() => setDeleteTargetStu(stu)}
                            className="inline-flex items-center justify-center rounded border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {openRowMenuId === stu.id && (
                          <>
                            <div
                              className="fixed inset-0 z-20"
                              onClick={() => setOpenRowMenuId(null)}
                            />
                            <div
                              className={`absolute right-3 z-30 w-40 rounded-lg border border-slate-200 bg-white py-1 text-left text-xs shadow-lg ${
                                isNearBottom ? 'bottom-full mb-1' : 'mt-1'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenRowMenuId(null);
                                  setEditingStudent(stu);
                                  setAdmitOpen(true);
                                }}
                                className="w-full px-3 py-1.5 hover:bg-slate-50 text-slate-700 cursor-pointer"
                              >
                                Edit Student
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenRowMenuId(null);
                                  toggleSpecialStudent(stu.id);
                                }}
                                className="w-full px-3 py-1.5 hover:bg-indigo-50 text-indigo-700 font-semibold cursor-pointer"
                              >
                                {stu.isSpecialStudent
                                  ? 'Remove Special Highlight'
                                  : 'Highlight as Special Student'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenRowMenuId(null);
                                  setActivePage('check-result');
                                }}
                                className="w-full px-3 py-1.5 hover:bg-slate-50 text-slate-700 cursor-pointer"
                              >
                                View Report Card
                              </button>
                              <button
                                type="button"
                                disabled={isStuClassLocked}
                                onClick={() => {
                                  setOpenRowMenuId(null);
                                  setDeleteTargetStu(stu);
                                }}
                                className="w-full px-3 py-1.5 hover:bg-rose-50 text-rose-600 font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                {isStuClassLocked ? 'Delete (Locked)' : 'Delete Student'}
                              </button>
                            </div>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-slate-500 tabular-nums">
          <span>
            Showing {displayed.length} of {filteredStudents.length} entries
          </span>
        </div>
      </div>

      {/* Admit / Edit Student Modal */}
      <AdmitStudentModal
        open={admitOpen}
        editingStudent={editingStudent}
        onClose={() => setAdmitOpen(false)}
      />

      {/* Student Subjects Modal */}
      {subjectModalStu && (() => {
        const stuSubjectsLocked = isClassResultGenerated(
          db,
          activeSession,
          activeTerm,
          subjectModalStu.classId
        );
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-display text-base font-bold text-slate-800">
                  Assign Subjects — {getStudentFullName(subjectModalStu)}
                </h3>
                <button
                  type="button"
                  onClick={() => setSubjectModalStu(null)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {stuSubjectsLocked ? (
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                  <Lock className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                  <span>
                    This student&apos;s class result is generated and locked. Re-open (ungenerate) the class result before modifying subjects.
                  </span>
                </div>
              ) : (
                <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] text-sky-900">
                  Unchecking a subject removes it <strong>only from {getStudentFullName(subjectModalStu)}</strong> and will not affect any other students in the same class.
                </div>
              )}
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Selected: <strong className="text-slate-800">{tempSubjects.length}</strong> subjects
                </span>
                <div className="flex gap-3">
                  <button
                    type="button"
                    disabled={stuSubjectsLocked}
                    onClick={() => {
                      const cls = db.classes.find((c) => c.id === subjectModalStu.classId);
                      if (cls) setTempSubjects(cls.subjectIds);
                    }}
                    className="font-semibold text-teal-600 hover:underline disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Sync with Class Subjects
                  </button>
                  <button
                    type="button"
                    disabled={stuSubjectsLocked}
                    onClick={() => setTempSubjects([])}
                    className="font-semibold text-rose-500 hover:underline disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto">
                {[...db.subjects]
                  .sort((a, b) => {
                    const cls = db.classes.find((c) => c.id === subjectModalStu.classId);
                    const aInCls = cls?.subjectIds.includes(a.id) ? 0 : 1;
                    const bInCls = cls?.subjectIds.includes(b.id) ? 0 : 1;
                    if (aInCls !== bInCls) return aInCls - bInCls;
                    return a.name.localeCompare(b.name);
                  })
                  .map((sub) => {
                  const checked = tempSubjects.includes(sub.id);
                  const cls = db.classes.find((c) => c.id === subjectModalStu.classId);
                  const inClass = cls?.subjectIds.includes(sub.id);
                  return (
                    <label
                      key={sub.id}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                        stuSubjectsLocked ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'
                      } ${
                        checked
                          ? 'border-teal-400 bg-teal-50 font-semibold text-teal-900'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={stuSubjectsLocked}
                        checked={checked}
                        onChange={() =>
                          setTempSubjects((prev) =>
                            checked ? prev.filter((id) => id !== sub.id) : [...prev, sub.id]
                          )
                        }
                        className="h-3.5 w-3.5 text-teal-600"
                      />
                      <span className="truncate flex-1">{sub.name}</span>
                      {inClass && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500 shrink-0">
                          CLASS
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSubjectModalStu(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  {stuSubjectsLocked ? 'Close' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={stuSubjectsLocked}
                  onClick={() => {
                    updateStudentSubjects(subjectModalStu.id, tempSubjects);
                    setSubjectModalStu(null);
                  }}
                  className="rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Save Subjects
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Result Setting Modal */}
      {settingModalStu && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-800">
                Result Settings — {getStudentFullName(settingModalStu)}
              </h3>
              <button
                type="button"
                onClick={() => setSettingModalStu(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <label className="flex items-start justify-between gap-3 rounded-lg border border-indigo-200 bg-indigo-50/60 p-3 cursor-pointer">
                <div>
                  <span className="font-semibold text-indigo-900">
                    Highlight as Special Student (Special Needs / Speech Support)
                  </span>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Uses the Special Grading scale and omits class &amp; sub-class position from results.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={isSpecialSetting}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIsSpecialSetting(checked);
                    setExemptPos(checked);
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                />
              </label>
              <label
                className={`flex items-center justify-between rounded-lg border border-slate-200 p-3 ${
                  isSpecialSetting ? 'opacity-70 cursor-not-allowed bg-slate-50' : 'cursor-pointer'
                }`}
              >
                <span className="font-medium text-slate-700">
                  Exempt Student from Class Position Ranking
                </span>
                <input
                  type="checkbox"
                  disabled={isSpecialSetting}
                  checked={isSpecialSetting ? true : exemptPos}
                  onChange={(e) => setExemptPos(e.target.checked)}
                  className="h-4 w-4 text-teal-600"
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3 cursor-pointer">
                <span className="font-medium text-slate-700">
                  Withhold Result from Parent Checker
                </span>
                <input
                  type="checkbox"
                  checked={holdRes}
                  onChange={(e) => setHoldRes(e.target.checked)}
                  className="h-4 w-4 text-teal-600"
                />
              </label>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Special Result Note
                </label>
                <input
                  value={specialNote}
                  onChange={(e) => setSpecialNote(e.target.value)}
                  placeholder="Optional administrative note..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSettingModalStu(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  updateStudent(settingModalStu.id, {
                    isSpecialStudent: isSpecialSetting,
                    resultSetting: {
                      exemptFromPosition: isSpecialSetting ? true : exemptPos,
                      holdResult: holdRes,
                      specialNote,
                    },
                  });
                  setSettingModalStu(null);
                }}
                className="rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Save Settings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Link Parent Modal */}
      {parentModalStu && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-800">
                Link Parent — {getStudentFullName(parentModalStu)}
              </h3>
              <button
                type="button"
                onClick={() => setParentModalStu(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Select Registered Parent / Guardian
              </label>
              <select
                value={selectedParentId}
                onChange={(e) => setSelectedParentId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              >
                <option value="">None (Unlink)</option>
                {db.parents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} {p.fullName} ({p.phone})
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setParentModalStu(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  linkStudentParent(parentModalStu.id, selectedParentId || null);
                  setParentModalStu(null);
                }}
                className="rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Save Link
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Promote Modal */}
      {promoteModalOpen && (() => {
        const fromLocked = fromCls
          ? isClassResultGenerated(db, activeSession, activeTerm, fromCls)
          : false;
        const toLocked = toCls
          ? isClassResultGenerated(db, activeSession, activeTerm, toCls)
          : false;
        const promoteBlocked = fromLocked || toLocked;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-display text-base font-bold text-slate-800">
                  Bulk Promote Students
                </h3>
                <button
                  type="button"
                  onClick={() => setPromoteModalOpen(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    From Current Class
                  </label>
                  <select
                    value={fromCls}
                    onChange={(e) => setFromCls(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">Choose source class</option>
                    {db.classes.map((c) => {
                      const locked = isClassResultGenerated(db, activeSession, activeTerm, c.id);
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {locked ? ' (Generated · Locked)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Promote To Class
                  </label>
                  <select
                    value={toCls}
                    onChange={(e) => setToCls(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">Choose destination class</option>
                    {db.classes.map((c) => {
                      const locked = isClassResultGenerated(db, activeSession, activeTerm, c.id);
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {locked ? ' (Generated · Locked)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
                {promoteBlocked && (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                    <Lock className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                    <span>
                      Selected class result is generated and locked. Re-open it on Generate Result before promoting students.
                    </span>
                  </div>
                )}
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPromoteModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={promoteBlocked || !fromCls || !toCls || fromCls === toCls}
                  onClick={() => {
                    bulkPromoteStudents(fromCls, toCls);
                    setPromoteModalOpen(false);
                  }}
                  className="rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Promote Students
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Single Student Delete Confirmation Modal */}
      {deleteTargetStu && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-800">
                Delete Student
              </h3>
              <button
                type="button"
                onClick={() => setDeleteTargetStu(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-slate-600">
              Are you sure you want to permanently delete{' '}
              <strong className="text-slate-900">{getStudentFullName(deleteTargetStu)}</strong>{' '}
              ({deleteTargetStu.serialNumber})? All recorded scores, behaviour ratings, and remarks for this student will also be removed.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetStu(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = deleteTargetStu.id;
                  deleteStudent(id);
                  setSelectedIds((prev) => prev.filter((item) => item !== id));
                  setDeleteTargetStu(null);
                }}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                Delete Student
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Confirmation Modal */}
      {bulkDeleteConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-800">
                Delete {selectedIds.length} Selected Student(s)
              </h3>
              <button
                type="button"
                onClick={() => setBulkDeleteConfirmOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-slate-600">
              Are you sure you want to permanently delete{' '}
              <strong className="text-slate-900">{selectedIds.length} selected student(s)</strong>?
              All associated scores, behaviour records, and remarks for these students will be removed.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkDeleteConfirmOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteStudents(selectedIds);
                  setSelectedIds([]);
                  setBulkDeleteConfirmOpen(false);
                }}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                Delete Selected
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
