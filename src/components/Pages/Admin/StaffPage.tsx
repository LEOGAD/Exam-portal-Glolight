import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { Staff } from '../../../types/portal';
import { calculateAge } from '../../../utils/examEngine';
import { buildStaffInviteUrl } from '../../../utils/portalSync';
import { EmployStaffModal } from './EmployStaffModal';

export const StaffPage: React.FC = () => {
  const {
    db,
    deleteStaff,
    deleteStaffMembers,
    toggleStaffMode,
    updateStaffPassword,
    assignSubjectTeacher,
    removeSubjectAllocation,
    assignClassTeacher,
    removeClassTeacherAllocation,
    switchToStaffView,
    showToast,
  } = usePortal();

  const [tab, setTab] = useState<'manage' | 'subject-teachers' | 'class-teachers'>('manage');
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(50);

  const [employOpen, setEmployOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<Staff | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteTargetStaff, setDeleteTargetStaff] = useState<Staff | null>(null);
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);

  // View/Reset Custom Password Modal
  const [credModalStaff, setCredModalStaff] = useState<Staff | null>(null);
  const [newCustomPwd, setNewCustomPwd] = useState('');
  const [showCredPwd, setShowCredPwd] = useState(true);

  // Staff Subjects View Modal
  const [viewSubsStaff, setViewSubsStaff] = useState<Staff | null>(null);

  // Assign Subject Teacher State
  const [selClassId, setSelClassId] = useState(db.classes[0]?.id || '');
  const [selSubjectId, setSelSubjectId] = useState('');
  const [selStaffId, setSelStaffId] = useState(db.staff[0]?.id || '');

  // Assign Class Teacher State
  const [ctClassId, setCtClassId] = useState(db.classes[0]?.id || '');
  const [ctSubclass, setCtSubclass] = useState('NONE');
  const [ctStaffId, setCtStaffId] = useState(db.staff[0]?.id || '');

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.staff.filter((s) => {
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.staffCode.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        s.group.toLowerCase().includes(q)
      );
    });
  }, [db.staff, search]);

  const displayedStaff = filteredStaff.slice(0, pageSize);

  const effectiveSelClassId = db.classes.some((c) => c.id === selClassId)
    ? selClassId
    : db.classes[0]?.id || '';
  const effectiveSelStaffId = db.staff.some((s) => s.id === selStaffId)
    ? selStaffId
    : db.staff[0]?.id || '';
  const effectiveCtClassId = db.classes.some((c) => c.id === ctClassId)
    ? ctClassId
    : db.classes[0]?.id || '';
  const effectiveCtStaffId = db.staff.some((s) => s.id === ctStaffId)
    ? ctStaffId
    : db.staff[0]?.id || '';

  const selectedClassObj = db.classes.find((c) => c.id === effectiveSelClassId);
  const classAllocatedSubjects = useMemo(() => {
    if (!selectedClassObj) return db.subjects;
    return db.subjects.filter((s) => selectedClassObj.subjectIds.includes(s.id));
  }, [selectedClassObj, db.subjects]);

  const ctClassObj = db.classes.find((c) => c.id === effectiveCtClassId);

  return (
    <div className="space-y-5">
      {/* Breadcrumb matching Screenshot 4 */}
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">Admin Panel</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          <span className="text-blue-600">Admin Panel</span> / Staff
        </p>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs">
        {/* Top Tabs matching Screenshot 4 */}
        <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setTab('manage')}
            className={`py-4 px-4 text-xs font-bold tracking-wider uppercase transition-colors border-b-2 cursor-pointer ${
              tab === 'manage'
                ? 'border-[#52C4A9] text-[#0D9488]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            MANAGE STAFF
          </button>
          <button
            type="button"
            onClick={() => setTab('subject-teachers')}
            className={`py-4 px-4 text-xs font-bold tracking-wider uppercase transition-colors border-b-2 cursor-pointer ${
              tab === 'subject-teachers'
                ? 'border-[#52C4A9] text-[#0D9488]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            ASSIGN SUBJECT TEACHERS
          </button>
          <button
            type="button"
            onClick={() => setTab('class-teachers')}
            className={`py-4 px-4 text-xs font-bold tracking-wider uppercase transition-colors border-b-2 cursor-pointer ${
              tab === 'class-teachers'
                ? 'border-[#52C4A9] text-[#0D9488]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            ASSIGN CLASS TEACHERS
          </button>
        </div>

        <div className="p-5 space-y-4">
          {tab === 'manage' && (
            <>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setEditingStaff(null);
                    setEmployOpen(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#7BC143] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#6cb035] transition-colors cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                  Employ Staff
                </button>
              </div>

              {/* Info banner matching Screenshot 4 */}
              <div className="rounded-lg border border-sky-200 bg-[#EBF7FD] px-4 py-3 text-xs text-slate-600">
                After Employing a staff, Assign the staff to a subject(s) for a class by clicking on{' '}
                <button
                  type="button"
                  onClick={() => setTab('subject-teachers')}
                  className="font-bold text-slate-800 underline cursor-pointer"
                >
                  &quot;Assign Subject Teacher&quot;
                </button>{' '}
                or Assign the staff as Class Teacher by clicking on{' '}
                <button
                  type="button"
                  onClick={() => setTab('class-teachers')}
                  className="font-bold text-slate-800 underline cursor-pointer"
                >
                  &quot;Assign Class Teacher&quot;
                </button>
                . Admin can view or update each staff member&apos;s custom login password anytime under{' '}
                <strong className="text-slate-800">Action → Credentials & Password</strong>.
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <span>Show</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="rounded border border-slate-200 px-2 py-1 text-xs"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                  <span>entries</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBulkDeleteConfirmOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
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
                        placeholder="Name, code, username..."
                        className="rounded border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:border-teal-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto min-h-[300px]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                      <th className="py-3 px-3 w-8">
                        <input
                          type="checkbox"
                          aria-label="Select all displayed staff"
                          checked={
                            displayedStaff.length > 0 &&
                            displayedStaff.every((s) => selectedIds.includes(s.id))
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIds(displayedStaff.map((s) => s.id));
                            } else {
                              setSelectedIds([]);
                            }
                          }}
                          className="h-3.5 w-3.5 rounded text-teal-600 cursor-pointer"
                        />
                      </th>
                      <th className="py-3 px-3">Staff Name &amp; Login ID</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Group</th>
                      <th className="py-3 px-3">Age</th>
                      <th className="py-3 px-3">Gender</th>
                      <th className="py-3 px-3">Subjects</th>
                      <th className="py-3 px-3">Custom Password</th>
                      <th className="py-3 px-3">Mode</th>
                      <th className="py-3 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {displayedStaff.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-10 text-center text-slate-400">
                          No staff records found. Click Employ Staff to add a teacher or staff member.
                        </td>
                      </tr>
                    ) : (
                      displayedStaff.map((stf, idx, arr) => {
                        const allocCount = db.subjectAllocations.filter(
                          (a) => a.staffId === stf.id
                        ).length;
                        const isNearBottom = arr.length > 2 && idx >= arr.length - 2;

                        return (
                          <tr key={stf.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3">
                              <input
                                type="checkbox"
                                aria-label={`Select ${stf.fullName}`}
                                checked={selectedIds.includes(stf.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedIds((prev) =>
                                      prev.includes(stf.id) ? prev : [...prev, stf.id]
                                    );
                                  } else {
                                    setSelectedIds((prev) => prev.filter((id) => id !== stf.id));
                                  }
                                }}
                                className="h-3.5 w-3.5 rounded text-teal-600 cursor-pointer"
                              />
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-medium text-slate-700">{stf.fullName}</p>
                              <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10.5px] text-slate-500">
                                <span>{stf.staffCode}</span>
                                <span>·</span>
                                <button
                                  type="button"
                                  title="Copy Staff Login Username"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(stf.username);
                                    showToast(`Copied username: ${stf.username}`);
                                  }}
                                  className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-slate-700 hover:bg-teal-50 hover:text-teal-700 cursor-pointer"
                                >
                                  <span>{stf.username}</span>
                                  <Copy className="h-2.5 w-2.5" />
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-blue-600 underline decoration-dashed underline-offset-4">
                              {stf.status}
                            </td>
                            <td className="py-3 px-3 text-blue-600 underline decoration-dashed underline-offset-4">
                              {stf.group}
                            </td>
                            <td className="py-3 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                              {calculateAge(stf.dateOfBirth)} yrs
                            </td>
                            <td className="py-3 px-3 text-slate-600">{stf.gender}</td>
                            <td className="py-3 px-3">
                              <button
                                type="button"
                                onClick={() => setViewSubsStaff(stf)}
                                className="rounded-full border border-emerald-500 bg-white px-3.5 py-1 text-[11px] font-semibold text-emerald-700 shadow-xs hover:bg-emerald-50 cursor-pointer tabular-nums"
                              >
                                Subjects ({allocCount})
                              </button>
                            </td>
                            <td className="py-3 px-3">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  title="View or Edit Custom Password"
                                  onClick={() => {
                                    setCredModalStaff(stf);
                                    setNewCustomPwd(stf.password);
                                    setShowCredPwd(true);
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700 hover:bg-teal-50 hover:text-teal-700 cursor-pointer"
                                >
                                  <KeyRound className="h-3 w-3 text-teal-600" />
                                  {stf.password}
                                </button>
                                <button
                                  type="button"
                                  title="Copy Password Only"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(stf.password);
                                    showToast(`Copied password for ${stf.fullName}`);
                                  }}
                                  className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-50 hover:text-teal-700 cursor-pointer"
                                >
                                  <Copy className="h-3 w-3" />
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <button
                                type="button"
                                onClick={() => toggleStaffMode(stf.id)}
                                className={`font-semibold underline decoration-dashed underline-offset-4 cursor-pointer ${
                                  stf.mode === 'Active' ? 'text-teal-600' : 'text-rose-500'
                                }`}
                              >
                                {stf.mode}
                              </button>
                            </td>
                            <td className="py-3 px-3 text-right relative whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenMenuId(openMenuId === stf.id ? null : stf.id)
                                  }
                                  className="inline-flex items-center gap-1 rounded bg-[#52C4A9] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#40b398] cursor-pointer"
                                >
                                  Action
                                  <ChevronDown className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  title={`Delete ${stf.fullName}`}
                                  aria-label={`Delete ${stf.fullName}`}
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setDeleteTargetStaff(stf);
                                  }}
                                  className="inline-flex items-center justify-center rounded border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              {openMenuId === stf.id && (
                                <>
                                  <div
                                    className="fixed inset-0 z-20"
                                    onClick={() => setOpenMenuId(null)}
                                  />
                                  <div
                                    className={`absolute right-3 z-30 w-52 rounded-lg border border-slate-200 bg-white py-1 text-left text-xs shadow-lg ${
                                      isNearBottom ? 'bottom-full mb-1' : 'mt-1'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        setEditingStaff(stf);
                                        setEmployOpen(true);
                                      }}
                                      className="w-full px-3 py-1.5 hover:bg-slate-50 text-slate-700 cursor-pointer"
                                    >
                                      Edit Staff Profile
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        setCredModalStaff(stf);
                                        setNewCustomPwd(stf.password);
                                        setShowCredPwd(true);
                                      }}
                                      className="w-full px-3 py-1.5 hover:bg-slate-50 text-slate-700 cursor-pointer"
                                    >
                                      Credentials &amp; Password
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        navigator.clipboard?.writeText(
                                          `Username: ${stf.username}\nPassword: ${stf.password}`
                                        );
                                        showToast(`Copied login summary for ${stf.fullName}`);
                                      }}
                                      className="w-full px-3 py-1.5 hover:bg-slate-50 text-slate-700 cursor-pointer"
                                    >
                                      Copy Username &amp; Password
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        setOpenMenuId(null);
                                        const url = await buildStaffInviteUrl(db, stf);
                                        await navigator.clipboard?.writeText(url);
                                        showToast(`Copied cross-browser Staff Portal Link for ${stf.fullName}`);
                                      }}
                                      className="w-full px-3 py-1.5 hover:bg-teal-50 text-teal-700 font-medium cursor-pointer flex items-center gap-1.5"
                                    >
                                      <Link2 className="h-3.5 w-3.5 shrink-0" />
                                      Copy Staff Portal Link
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        switchToStaffView(stf.id);
                                      }}
                                      className="w-full px-3 py-1.5 hover:bg-teal-50 text-teal-700 font-medium cursor-pointer"
                                    >
                                      Switch to Staff View
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        setDeleteTargetStaff(stf);
                                      }}
                                      className="w-full px-3 py-1.5 hover:bg-rose-50 text-rose-600 font-semibold cursor-pointer"
                                    >
                                      Delete Staff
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

              <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                <span>
                  Showing {displayedStaff.length} of {filteredStaff.length} entries
                </span>
              </div>
            </>
          )}

          {tab === 'subject-teachers' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Select Class</label>
                  <select
                    value={effectiveSelClassId}
                    onChange={(e) => {
                      setSelClassId(e.target.value);
                      setSelSubjectId('');
                    }}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-2"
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
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Select Subject</label>
                  <select
                    value={selSubjectId}
                    onChange={(e) => setSelSubjectId(e.target.value)}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-2"
                  >
                    <option value="">Choose Subject...</option>
                    {classAllocatedSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Assign Staff</label>
                  <select
                    value={effectiveSelStaffId}
                    onChange={(e) => setSelStaffId(e.target.value)}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-2"
                  >
                    {db.staff.length === 0 ? (
                      <option value="">No staff available</option>
                    ) : (
                      db.staff.map((stf) => (
                        <option key={stf.id} value={stf.id}>
                          {stf.fullName}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    disabled={!effectiveSelClassId || !selSubjectId || !effectiveSelStaffId}
                    onClick={() =>
                      assignSubjectTeacher(effectiveSelClassId, selSubjectId, effectiveSelStaffId)
                    }
                    className="w-full rounded-lg bg-[#20C997] py-2 font-semibold text-white hover:bg-[#17b083] disabled:opacity-40 cursor-pointer"
                  >
                    Assign Subject Teacher
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                      <th className="py-3 px-3">Class</th>
                      <th className="py-3 px-3">Subject</th>
                      <th className="py-3 px-3">Assigned Subject Teacher</th>
                      <th className="py-3 px-3">Staff Username</th>
                      <th className="py-3 px-3 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {db.subjectAllocations.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-400">
                          No subject teacher allocations yet.
                        </td>
                      </tr>
                    ) : (
                      db.subjectAllocations.map((alloc) => {
                        const cls = db.classes.find((c) => c.id === alloc.classId);
                        const sub = db.subjects.find((s) => s.id === alloc.subjectId);
                        const stf = db.staff.find((st) => st.id === alloc.staffId);
                        return (
                          <tr key={alloc.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3 font-semibold text-slate-700">{cls?.name}</td>
                            <td className="py-3 px-3 text-slate-700">{sub?.name}</td>
                            <td className="py-3 px-3 font-medium text-teal-700">{stf?.fullName}</td>
                            <td className="py-3 px-3 font-mono text-slate-500">{stf?.username}</td>
                            <td className="py-3 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => removeSubjectAllocation(alloc.id)}
                                className="inline-flex items-center justify-center rounded bg-rose-500 p-1.5 text-white hover:bg-rose-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'class-teachers' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Class</label>
                  <select
                    value={effectiveCtClassId}
                    onChange={(e) => {
                      setCtClassId(e.target.value);
                      setCtSubclass('NONE');
                    }}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-2"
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
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Subclass</label>
                  <select
                    value={ctSubclass}
                    onChange={(e) => setCtSubclass(e.target.value)}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-2"
                  >
                    <option value="NONE">NONE</option>
                    {(ctClassObj?.subclasses || []).map((sc) => (
                      <option key={sc} value={sc}>
                        {sc}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Class Teacher</label>
                  <select
                    value={effectiveCtStaffId}
                    onChange={(e) => setCtStaffId(e.target.value)}
                    className="w-full rounded border border-slate-200 bg-white px-3 py-2"
                  >
                    {db.staff.length === 0 ? (
                      <option value="">No staff available</option>
                    ) : (
                      db.staff.map((stf) => (
                        <option key={stf.id} value={stf.id}>
                          {stf.fullName}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    disabled={!effectiveCtClassId || !effectiveCtStaffId}
                    onClick={() =>
                      assignClassTeacher(effectiveCtClassId, ctSubclass, effectiveCtStaffId)
                    }
                    className="w-full rounded-lg bg-[#20C997] py-2 font-semibold text-white hover:bg-[#17b083] disabled:opacity-40 cursor-pointer"
                  >
                    Assign Class Teacher
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                      <th className="py-3 px-3">Class</th>
                      <th className="py-3 px-3">Subclass</th>
                      <th className="py-3 px-3">Class Teacher</th>
                      <th className="py-3 px-3 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {db.classTeacherAllocations.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-10 text-center text-slate-400">
                          No class teacher allocations yet.
                        </td>
                      </tr>
                    ) : (
                      db.classTeacherAllocations.map((alloc) => {
                        const cls = db.classes.find((c) => c.id === alloc.classId);
                        const stf = db.staff.find((st) => st.id === alloc.staffId);
                        return (
                          <tr key={alloc.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3 font-semibold text-slate-700">{cls?.name}</td>
                            <td className="py-3 px-3 text-slate-600">{alloc.subclass}</td>
                            <td className="py-3 px-3 font-medium text-teal-700">{stf?.fullName}</td>
                            <td className="py-3 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => removeClassTeacherAllocation(alloc.id)}
                                className="inline-flex items-center justify-center rounded bg-rose-500 p-1.5 text-white hover:bg-rose-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Employ / Edit Staff Modal */}
      <EmployStaffModal
        open={employOpen}
        editingStaff={editingStaff}
        onClose={() => setEmployOpen(false)}
      />

      {/* Custom Staff Password & Credentials Modal */}
      {credModalStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-800">
                Staff Credentials — {credModalStaff.fullName}
              </h3>
              <button
                type="button"
                onClick={() => setCredModalStaff(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-lg bg-slate-50 p-3 space-y-1">
                <p>
                  <span className="text-slate-500">Staff Code:</span>{' '}
                  <strong className="font-mono text-slate-800">{credModalStaff.staffCode}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Login Username:</span>{' '}
                  <strong className="font-mono text-slate-800">{credModalStaff.username}</strong>
                </p>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Custom Staff Password (Admin Editable)
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showCredPwd ? 'text' : 'password'}
                      value={newCustomPwd}
                      onChange={(e) => setNewCustomPwd(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 pl-3 pr-9 py-2 font-mono text-sm font-semibold text-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCredPwd((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
                    >
                      {showCredPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(
                        `Username: ${credModalStaff.username}\nPassword: ${newCustomPwd}`
                      );
                      showToast('Staff credentials copied to clipboard');
                    }}
                    title="Copy credentials"
                    className="rounded-lg border border-slate-200 px-3 text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-between items-center gap-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const s = credModalStaff;
                    setCredModalStaff(null);
                    switchToStaffView(s.id);
                  }}
                  className="text-xs font-semibold text-teal-600 hover:underline cursor-pointer"
                >
                  Open Staff Portal →
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const url = await buildStaffInviteUrl(db, credModalStaff);
                    await navigator.clipboard?.writeText(url);
                    showToast(`Copied Staff Portal Link for ${credModalStaff.fullName}`);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-100 cursor-pointer"
                >
                  <Link2 className="h-3 w-3" />
                  Copy Login Link
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCredModalStaff(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (newCustomPwd.trim().length >= 4) {
                      updateStaffPassword(credModalStaff.id, newCustomPwd.trim());
                      setCredModalStaff(null);
                    }
                  }}
                  className="rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
                >
                  Save Password
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* View Assigned Subjects Modal */}
      {viewSubsStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-800">
                Assigned Subjects — {viewSubsStaff.fullName}
              </h3>
              <button
                type="button"
                onClick={() => setViewSubsStaff(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2 max-h-64 overflow-y-auto text-xs">
              {db.subjectAllocations.filter((a) => a.staffId === viewSubsStaff.id).length === 0 ? (
                <p className="text-slate-400 py-4 text-center">
                  No subject allocations yet. Use &quot;Assign Subject Teachers&quot; tab.
                </p>
              ) : (
                db.subjectAllocations
                  .filter((a) => a.staffId === viewSubsStaff.id)
                  .map((a) => {
                    const cls = db.classes.find((c) => c.id === a.classId);
                    const sub = db.subjects.find((s) => s.id === a.subjectId);
                    return (
                      <div
                        key={a.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2"
                      >
                        <span className="font-semibold text-slate-800">{sub?.name}</span>
                        <span className="text-teal-700 font-medium">{cls?.name}</span>
                      </div>
                    );
                  })
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setViewSubsStaff(null);
                  setTab('subject-teachers');
                }}
                className="rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Assign More
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Staff Confirmation Modal */}
      {deleteTargetStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-rose-600 flex items-center gap-2">
                <Trash2 className="h-5 w-5" />
                Delete Staff Record
              </h3>
              <button
                type="button"
                onClick={() => setDeleteTargetStaff(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete staff member{' '}
              <strong className="text-slate-900">{deleteTargetStaff.fullName}</strong> ({deleteTargetStaff.staffCode})? All associated subject and class teacher allocations will also be removed.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTargetStaff(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const deletedId = deleteTargetStaff.id;
                  deleteStaff(deletedId);
                  setSelectedIds((prev) => prev.filter((id) => id !== deletedId));
                  if (credModalStaff?.id === deletedId) setCredModalStaff(null);
                  if (viewSubsStaff?.id === deletedId) setViewSubsStaff(null);
                  if (editingStaff?.id === deletedId) {
                    setEditingStaff(null);
                    setEmployOpen(false);
                  }
                  setDeleteTargetStaff(null);
                }}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                Delete Staff
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Staff Confirmation Modal */}
      {bulkDeleteConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-rose-600 flex items-center gap-2">
                <Trash2 className="h-5 w-5" />
                Delete {selectedIds.length} Selected Staff
              </h3>
              <button
                type="button"
                onClick={() => setBulkDeleteConfirmOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete{' '}
              <strong className="text-slate-900">{selectedIds.length} selected staff member(s)</strong>?
              All associated subject and class teacher allocations will also be removed.
            </p>
            <div className="flex justify-end gap-2 pt-2">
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
                  const idSet = new Set(selectedIds);
                  deleteStaffMembers(selectedIds);
                  if (credModalStaff && idSet.has(credModalStaff.id)) setCredModalStaff(null);
                  if (viewSubsStaff && idSet.has(viewSubsStaff.id)) setViewSubsStaff(null);
                  if (editingStaff && idSet.has(editingStaff.id)) {
                    setEditingStaff(null);
                    setEmployOpen(false);
                  }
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
