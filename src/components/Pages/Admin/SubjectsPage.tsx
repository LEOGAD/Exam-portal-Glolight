import React, { useMemo, useState } from 'react';
import { ChevronDown, Edit3, Plus, Search, X } from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { Subject, SubjectGroup, doesSubjectMatchClassGroup } from '../../../types/portal';
import { isClassResultGenerated } from '../../../utils/examEngine';

export const SubjectsPage: React.FC = () => {
  const { db, addSubject, updateSubject, deleteSubject, setActivePage } = usePortal();

  const [groupFilter, setGroupFilter] = useState<'ALL' | SubjectGroup>('ALL');
  const [groupMenuOpen, setGroupMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [pageIndex, setPageIndex] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [subName, setSubName] = useState('');
  const [shortForm, setShortForm] = useState('');
  const [group, setGroup] = useState<SubjectGroup>('BOTH');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.subjects.filter((s) => {
      if (groupFilter !== 'ALL') {
        if (groupFilter === 'JUNIOR & SENIOR') {
          if (s.group !== 'JUNIOR & SENIOR' && s.group !== 'SECONDARY') {
            return false;
          }
        } else if (
          s.group !== groupFilter &&
          !doesSubjectMatchClassGroup(s.group, groupFilter as any)
        ) {
          return false;
        }
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.shortForm.toLowerCase().includes(q) ||
        s.group.toLowerCase().includes(q)
      );
    });
  }, [db.subjects, groupFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(pageIndex, totalPages - 1);
  const paginated = filtered.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const openAdd = () => {
    setEditing(null);
    setSubName('');
    setShortForm('');
    setGroup('BOTH');
    setModalOpen(true);
  };

  const openEdit = (sub: Subject) => {
    setEditing(sub);
    setSubName(sub.name);
    setShortForm(sub.shortForm);
    setGroup(sub.group === 'SECONDARY' ? 'JUNIOR & SENIOR' : sub.group);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim()) return;
    if (editing) {
      updateSubject(editing.id, {
        name: subName.toUpperCase().trim(),
        shortForm: shortForm.toUpperCase().trim(),
        group,
      });
    } else {
      addSubject(subName, shortForm, group);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">Admin Panel</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          <span className="text-blue-600">Admin Panel</span> / Subjects
        </p>
      </div>

      {/* Header Card matching Screenshot 6 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-6 py-4 shadow-xs">
        <h2 className="font-display text-base font-bold tracking-wide text-slate-800">
          SUBJECTS
        </h2>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#7BC143] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6cb035] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            ADD SUBJECT
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setGroupMenuOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#52C4A9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#40b398] cursor-pointer"
            >
              SUBJECT GROUPING {groupFilter !== 'ALL' ? `(${groupFilter})` : ''}
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {groupMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setGroupMenuOpen(false)}
                />
                <div className="absolute right-0 z-30 mt-1 w-56 rounded-lg border border-slate-200 bg-white py-1 text-xs shadow-lg">
                  {(['ALL', 'BOTH', 'NURSERY', 'PRIMARY', 'JUNIOR', 'SENIOR', 'NURSERY & PRIMARY', 'PRIMARY & SECONDARY', 'JUNIOR & SENIOR', 'PRIMARY, JUNIOR & SENIOR', 'NURSERY, PRIMARY, JUNIOR & SENIOR'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        setGroupFilter(g);
                        setPageIndex(0);
                        setGroupMenuOpen(false);
                      }}
                      className={`w-full px-3.5 py-2 text-left hover:bg-slate-50 cursor-pointer ${
                        groupFilter === g ? 'font-bold text-teal-600' : 'text-slate-700'
                      }`}
                    >
                      {g === 'ALL' ? 'All Groups' : g}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
        {/* Info banner matching Screenshot 6 */}
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-sky-200 bg-[#EBF7FD] px-4 py-3 text-xs text-slate-600">
          <span>
            After you have created a subject, you should ensure that it is properly assigned or allocated to a specific class.
          </span>
          <button
            type="button"
            onClick={() => setActivePage('classes')}
            className="rounded-full border border-blue-500 bg-white px-4 py-0.5 text-xs font-semibold text-blue-600 shadow-xs hover:bg-blue-50 cursor-pointer"
          >
            CLASS
          </button>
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
                className="rounded border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                <th className="py-3 px-3">Subject Name</th>
                <th className="py-3 px-3 text-center">Subject Short-Form</th>
                <th className="py-3 px-3 text-center">Group</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-400">
                    No subjects found. Click ADD SUBJECT to create one.
                  </td>
                </tr>
              ) : (
                paginated.map((sub) => {
                  const usedInGeneratedCls = db.classes.find(
                    (c) =>
                      c.subjectIds.includes(sub.id) &&
                      isClassResultGenerated(
                        db,
                        db.schoolInfo.activeSession,
                        db.schoolInfo.activeTerm,
                        c.id
                      )
                  );
                  return (
                    <tr key={sub.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-3">
                        <button
                          type="button"
                          onClick={() => openEdit(sub)}
                          className="text-blue-600 underline decoration-dashed underline-offset-4 hover:text-blue-800 cursor-pointer"
                        >
                          {sub.name}
                        </button>
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        <span className="text-blue-600 underline decoration-dashed underline-offset-4 font-mono">
                          {sub.shortForm}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        <span className="text-blue-600 underline decoration-dashed underline-offset-4">
                          {sub.group}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEdit(sub)}
                          title="Edit Subject"
                          className="inline-flex h-6 w-6 items-center justify-center rounded bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(usedInGeneratedCls)}
                          onClick={() => deleteSubject(sub.id)}
                          title={
                            usedInGeneratedCls
                              ? `Locked: offered by generated class ${usedInGeneratedCls.name}`
                              : 'Delete Subject'
                          }
                          className="inline-flex h-6 w-6 items-center justify-center rounded bg-[#EF4444] text-white hover:bg-rose-600 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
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
            Showing {filtered.length === 0 ? 0 : safePage * pageSize + 1} to{' '}
            {Math.min((safePage + 1) * pageSize, filtered.length)} of {filtered.length} entries
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPageIndex(0)}
              className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-40 cursor-pointer"
            >
              First
            </button>
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
              className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            {Array.from({ length: totalPages }).map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPageIndex(i)}
                className={`rounded border px-2.5 py-1 cursor-pointer ${
                  i === safePage
                    ? 'border-[#52C4A9] bg-[#52C4A9] font-semibold text-white'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {i + 1}
              </button>
            ))}
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
              className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPageIndex(totalPages - 1)}
              className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-40 cursor-pointer"
            >
              Last
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Subject Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-800">
                {editing ? 'Edit Subject' : 'Add Subject'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Subject Name *</label>
                <input
                  required
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="e.g. DATA PROCESSING"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Subject Short-Form *
                </label>
                <input
                  required
                  value={shortForm}
                  onChange={(e) => setShortForm(e.target.value)}
                  placeholder="e.g. DATA PRO"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Group</label>
                <select
                  value={group}
                  onChange={(e) => setGroup(e.target.value as SubjectGroup)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="BOTH">BOTH (All Sections)</option>
                  <option value="NURSERY">NURSERY</option>
                  <option value="PRIMARY">PRIMARY (Basic)</option>
                  <option value="JUNIOR">JUNIOR SECONDARY</option>
                  <option value="SENIOR">SENIOR SECONDARY</option>
                  <option value="NURSERY & PRIMARY">NURSERY & PRIMARY</option>
                  <option value="PRIMARY & SECONDARY">PRIMARY & SECONDARY</option>
                  <option value="JUNIOR & SENIOR">JUNIOR & SENIOR</option>
                  <option value="PRIMARY, JUNIOR & SENIOR">PRIMARY, JUNIOR & SENIOR</option>
                  <option value="NURSERY, PRIMARY, JUNIOR & SENIOR">NURSERY, PRIMARY, JUNIOR & SENIOR</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#7BC143] px-4 py-2 font-semibold text-white cursor-pointer"
                >
                  {editing ? 'Update Subject' : 'Add Subject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
