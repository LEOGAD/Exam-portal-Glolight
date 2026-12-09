import React, { useMemo, useState } from 'react';
import { Lock, Plus, Search, X } from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { ClassGroup, SchoolClass, TermName, doesSubjectMatchClassGroup } from '../../../types/portal';
import { isClassResultGenerated } from '../../../utils/examEngine';

export const ClassesPage: React.FC = () => {
  const {
    db,
    addClass,
    updateClass,
    deleteClass,
    addSubclassToClass,
    removeSubclassFromClass,
    toggleClassTerm,
    updateClassSubjects,
    setActivePage,
  } = usePortal();

  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(50);

  // Modals
  const [addClassOpen, setAddClassOpen] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newClassGroup, setNewClassGroup] = useState<ClassGroup>('PRIMARY');
  const [newClassAvg, setNewClassAvg] = useState(50);

  const [createSubOpen, setCreateSubOpen] = useState(false);
  const [subTargetClassId, setSubTargetClassId] = useState(db.classes[0]?.id || '');
  const [subName, setSubName] = useState('');

  const [termsModalCls, setTermsModalCls] = useState<SchoolClass | null>(null);
  const [subclassModalCls, setSubclassModalCls] = useState<SchoolClass | null>(null);
  const [allocateModalCls, setAllocateModalCls] = useState<SchoolClass | null>(null);
  const [tempSubjectIds, setTempSubjectIds] = useState<string[]>([]);
  const [editingAvgId, setEditingAvgId] = useState<string | null>(null);
  const [editingAvgVal, setEditingAvgVal] = useState(50);
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [editingNameVal, setEditingNameVal] = useState('');
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupVal, setEditingGroupVal] = useState<ClassGroup>('PRIMARY');

  const activeSession = db.schoolInfo.activeSession;
  const activeTerm = db.schoolInfo.activeTerm;

  const generatedClassNames = useMemo(
    () =>
      db.classes
        .filter((c) => isClassResultGenerated(db, activeSession, activeTerm, c.id))
        .map((c) => c.name),
    [db, activeSession, activeTerm]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.classes.filter((c) => {
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.group.toLowerCase().includes(q);
    });
  }, [db.classes, search]);

  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    addClass(newClassName, newClassGroup, newClassAvg);
    setNewClassName('');
    setAddClassOpen(false);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">Admin Panel</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          <span className="text-blue-600">Admin Panel</span> / Class
        </p>
      </div>

      {/* Header Card matching Screenshot 5 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-6 py-4 shadow-xs">
        <h2 className="font-display text-base font-bold tracking-wide text-slate-800">
          CLASS
        </h2>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setAddClassOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            ADD CLASS
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTargetClassId(db.classes[0]?.id || '');
              setSubName('');
              setCreateSubOpen(true);
            }}
            className="rounded-lg bg-[#7BC143] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6cb035] cursor-pointer"
          >
            CREATE SUBCLASS
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
        {/* Info banner matching Screenshot 5 */}
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-sky-200 bg-[#EBF7FD] px-4 py-3 text-xs text-slate-600">
          <span>
            After allocating a subject to a class, Assign the Subject to staff for the class.
          </span>
          <button
            type="button"
            onClick={() => setActivePage('staff')}
            className="rounded-full border border-blue-500 bg-white px-4 py-0.5 text-xs font-semibold text-blue-600 shadow-xs hover:bg-blue-50 cursor-pointer"
          >
            STAFF
          </button>
        </div>

        {generatedClassNames.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <div className="flex items-start gap-2">
              <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                <strong>Generated classes are locked ({activeSession} {activeTerm}):</strong>{' '}
                {generatedClassNames.join(', ')}. Re-open (ungenerate) a class result on Generate Result before editing its settings, subjects, or subclasses.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('generate-result')}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 cursor-pointer shrink-0"
            >
              Manage on Generate Result
            </button>
          </div>
        )}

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
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span>Search:</span>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                <th className="py-3 px-3">Class Name</th>
                <th className="py-3 px-3">Class Group</th>
                <th className="py-3 px-3">Promotional Average</th>
                <th className="py-3 px-3">Do Result</th>
                <th className="py-3 px-3">Assign Subclass</th>
                <th className="py-3 px-3">Allocate Subjects</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No classes added yet. Click ADD CLASS to create one.
                  </td>
                </tr>
              ) : (
                filtered.slice(0, pageSize).map((cls) => {
                  // Keep live reference from db
                  const liveCls = db.classes.find((c) => c.id === cls.id) || cls;
                  const isGenerated = isClassResultGenerated(
                    db,
                    activeSession,
                    activeTerm,
                    liveCls.id
                  );
                  return (
                    <tr key={liveCls.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-3 font-medium">
                        {editingNameId === liveCls.id && !isGenerated ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="text"
                              autoFocus
                              value={editingNameVal}
                              onChange={(e) => setEditingNameVal(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && editingNameVal.trim()) {
                                  updateClass(liveCls.id, {
                                    name: editingNameVal.toUpperCase().trim(),
                                  });
                                  setEditingNameId(null);
                                } else if (e.key === 'Escape') {
                                  setEditingNameId(null);
                                }
                              }}
                              className="w-36 rounded border border-teal-500 px-2 py-0.5 text-xs uppercase text-slate-800"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!editingNameVal.trim()) return;
                                updateClass(liveCls.id, {
                                  name: editingNameVal.toUpperCase().trim(),
                                });
                                setEditingNameId(null);
                              }}
                              className="rounded bg-teal-600 px-2 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNameId(null)}
                              className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        ) : isGenerated ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="font-semibold text-slate-700">{liveCls.name}</span>
                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              <Lock className="h-2.5 w-2.5" />
                              Generated
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNameId(liveCls.id);
                              setEditingNameVal(liveCls.name);
                            }}
                            title="Click to edit class name"
                            className="text-blue-600 underline decoration-dashed underline-offset-4 cursor-pointer text-left"
                          >
                            {liveCls.name}
                          </button>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        {editingGroupId === liveCls.id && !isGenerated ? (
                          <div className="inline-flex items-center gap-1">
                            <select
                              autoFocus
                              value={editingGroupVal}
                              onChange={(e) => setEditingGroupVal(e.target.value as ClassGroup)}
                              className="rounded border border-teal-500 px-2 py-0.5 text-xs text-slate-800"
                            >
                              <option value="NURSERY">NURSERY</option>
                              <option value="PRIMARY">PRIMARY</option>
                              <option value="JUNIOR">JUNIOR</option>
                              <option value="SENIOR">SENIOR</option>
                              <option value="SECONDARY">SECONDARY</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                updateClass(liveCls.id, { group: editingGroupVal });
                                setEditingGroupId(null);
                              }}
                              className="rounded bg-teal-600 px-2 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingGroupId(null)}
                              className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        ) : isGenerated ? (
                          <span className="text-slate-500 font-medium">{liveCls.group}</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGroupId(liveCls.id);
                              setEditingGroupVal(liveCls.group);
                            }}
                            title="Click to edit class group"
                            className="text-blue-600 underline decoration-dashed underline-offset-4 cursor-pointer"
                          >
                            {liveCls.group}
                          </button>
                        )}
                      </td>
                      <td className="py-3.5 px-3 tabular-nums">
                        {editingAvgId === liveCls.id && !isGenerated ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={editingAvgVal}
                              onChange={(e) => setEditingAvgVal(Number(e.target.value))}
                              className="w-16 rounded border border-teal-500 px-2 py-0.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                updateClass(liveCls.id, { promotionalAverage: editingAvgVal });
                                setEditingAvgId(null);
                              }}
                              className="rounded bg-teal-600 px-2 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        ) : isGenerated ? (
                          <span className="text-slate-500 font-medium">{liveCls.promotionalAverage}</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAvgId(liveCls.id);
                              setEditingAvgVal(liveCls.promotionalAverage);
                            }}
                            title="Click to edit promotional average"
                            className="text-blue-600 underline decoration-dashed underline-offset-4 cursor-pointer"
                          >
                            {liveCls.promotionalAverage}
                          </button>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <button
                          type="button"
                          onClick={() => setTermsModalCls(liveCls)}
                          className={`rounded-full border px-4 py-1 text-[11px] font-semibold shadow-xs cursor-pointer ${
                            isGenerated
                              ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              : 'border-emerald-500 bg-white text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {isGenerated ? 'Terms (Locked)' : 'Select Terms'}
                        </button>
                      </td>
                      <td className="py-3.5 px-3">
                        <button
                          type="button"
                          onClick={() => setSubclassModalCls(liveCls)}
                          className={`rounded-full border px-4 py-1 text-[11px] font-semibold shadow-xs cursor-pointer tabular-nums ${
                            isGenerated
                              ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              : 'border-emerald-500 bg-white text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {isGenerated
                            ? `Subclass (${liveCls.subclasses.length}) · Locked`
                            : `Assign Subclass (${liveCls.subclasses.length})`}
                        </button>
                      </td>
                      <td className="py-3.5 px-3">
                        <button
                          type="button"
                          onClick={() => {
                            setAllocateModalCls(liveCls);
                            setTempSubjectIds(liveCls.subjectIds);
                          }}
                          className={`rounded-full border px-4 py-1 text-[11px] font-semibold shadow-xs cursor-pointer tabular-nums ${
                            isGenerated
                              ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              : 'border-blue-500 bg-white text-blue-600 hover:bg-blue-50'
                          }`}
                        >
                          {isGenerated
                            ? `Subjects (${liveCls.subjectIds.length}) · Locked`
                            : `Allocate Subjects (${liveCls.subjectIds.length})`}
                        </button>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <button
                          type="button"
                          disabled={isGenerated}
                          onClick={() => deleteClass(liveCls.id)}
                          title={
                            isGenerated
                              ? 'Locked: re-open (ungenerate) class result before deleting'
                              : 'Delete Class'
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

        <div className="text-xs text-slate-500 tabular-nums">
          Showing {filtered.length === 0 ? 0 : 1} to {Math.min(pageSize, filtered.length)} of{' '}
          {filtered.length} entries
        </div>
      </div>

      {/* Add Class Modal */}
      {addClassOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-800">Add New Class</h3>
              <button
                type="button"
                onClick={() => setAddClassOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddClass} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Class Name *</label>
                <input
                  required
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  placeholder="e.g. BASIC SIX or JSS ONE"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Class Group *</label>
                <select
                  value={newClassGroup}
                  onChange={(e) => setNewClassGroup(e.target.value as ClassGroup)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="NURSERY">NURSERY</option>
                  <option value="PRIMARY">PRIMARY</option>
                  <option value="JUNIOR">JUNIOR</option>
                  <option value="SENIOR">SENIOR</option>
                  <option value="SECONDARY">SECONDARY</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Promotional Average (%)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={newClassAvg}
                  onChange={(e) => setNewClassAvg(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddClassOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#20C997] px-4 py-2 font-semibold text-white cursor-pointer"
                >
                  Create Class
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Subclass Modal */}
      {createSubOpen && (() => {
        const subTargetLocked = subTargetClassId
          ? isClassResultGenerated(db, activeSession, activeTerm, subTargetClassId)
          : false;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-display text-base font-bold text-slate-800">Create Subclass</h3>
                <button
                  type="button"
                  onClick={() => setCreateSubOpen(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Select Class</label>
                  <select
                    value={subTargetClassId}
                    onChange={(e) => setSubTargetClassId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    {db.classes.length === 0 ? (
                      <option value="">No classes available — add a class first</option>
                    ) : (
                      db.classes.map((c) => {
                        const locked = isClassResultGenerated(db, activeSession, activeTerm, c.id);
                        return (
                          <option key={c.id} value={c.id}>
                            {c.name}
                            {locked ? ' (Generated · Locked)' : ''}
                          </option>
                        );
                      })
                    )}
                  </select>
                </div>
                {subTargetLocked && (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                    <Lock className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                    <span>
                      This class result is generated. Re-open it on Generate Result before adding subclasses.
                    </span>
                  </div>
                )}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Subclass Arm (e.g. A, B, GOLD, SILVER)
                  </label>
                  <input
                    disabled={subTargetLocked}
                    value={subName}
                    onChange={(e) => setSubName(e.target.value)}
                    placeholder="e.g. A"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateSubOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={subTargetLocked || !subTargetClassId || !subName.trim()}
                  onClick={() => {
                    addSubclassToClass(subTargetClassId, subName);
                    setCreateSubOpen(false);
                  }}
                  className="rounded-lg bg-[#7BC143] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Add Subclass
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Select Terms Modal */}
      {termsModalCls && (() => {
        const termsLocked = isClassResultGenerated(db, activeSession, activeTerm, termsModalCls.id);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-display text-base font-bold text-slate-800">
                  Enabled Result Terms — {termsModalCls.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setTermsModalCls(null)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {termsLocked && (
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                  <Lock className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                  <span>Generated &amp; locked. Re-open class result before changing enabled terms.</span>
                </div>
              )}
              <div className="mt-4 space-y-2 text-xs">
                {(['1st Term', '2nd Term', '3rd Term'] as TermName[]).map((term) => {
                  const live = db.classes.find((c) => c.id === termsModalCls.id) || termsModalCls;
                  const enabled = live.enabledTerms.includes(term);
                  return (
                    <label
                      key={term}
                      className={`flex items-center justify-between rounded-lg border border-slate-200 p-3 ${
                        termsLocked ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                      }`}
                    >
                      <span className="font-semibold text-slate-700">{term}</span>
                      <input
                        type="checkbox"
                        disabled={termsLocked}
                        checked={enabled}
                        onChange={() => toggleClassTerm(live.id, term)}
                        className="h-4 w-4 text-teal-600"
                      />
                    </label>
                  );
                })}
              </div>
              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setTermsModalCls(null)}
                  className="rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Manage Subclasses Modal */}
      {subclassModalCls && (() => {
        const subModalLocked = isClassResultGenerated(db, activeSession, activeTerm, subclassModalCls.id);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-display text-base font-bold text-slate-800">
                  Subclasses — {subclassModalCls.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setSubclassModalCls(null)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {subModalLocked && (
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                  <Lock className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                  <span>Generated &amp; locked. Re-open class result before modifying subclasses.</span>
                </div>
              )}
              <div className="mt-4 space-y-3 text-xs">
                <div className="flex gap-2">
                  <input
                    disabled={subModalLocked}
                    value={subName}
                    onChange={(e) => setSubName(e.target.value)}
                    placeholder="New subclass arm (e.g. A)"
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 disabled:bg-slate-100 disabled:text-slate-500"
                  />
                  <button
                    type="button"
                    disabled={subModalLocked || !subName.trim()}
                    onClick={() => {
                      if (subName.trim()) {
                        addSubclassToClass(subclassModalCls.id, subName);
                        setSubName('');
                      }
                    }}
                    className="rounded-lg bg-[#7BC143] px-4 py-2 font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(db.classes.find((c) => c.id === subclassModalCls.id)?.subclasses || []).map(
                    (sc) => (
                      <span
                        key={sc}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700"
                      >
                        {sc}
                        {!subModalLocked && (
                          <button
                            type="button"
                            onClick={() => removeSubclassFromClass(subclassModalCls.id, sc)}
                            className="text-rose-500 hover:text-rose-700 cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    )
                  )}
                </div>
              </div>
              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSubclassModalCls(null)}
                  className="rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Allocate Subjects Modal */}
      {allocateModalCls && (() => {
        const allocLocked = isClassResultGenerated(db, activeSession, activeTerm, allocateModalCls.id);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-display text-base font-bold text-slate-800">
                  Allocate Subjects — {allocateModalCls.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setAllocateModalCls(null)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {allocLocked && (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                  <span className="flex items-center gap-2">
                    <Lock className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                    <span>
                      This class result is generated and locked. Re-open it before changing allocated subjects.
                    </span>
                  </span>
                </div>
              )}
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-slate-600 tabular-nums">
                  Selected: <strong>{tempSubjectIds.length}</strong> subjects
                </span>
                <div className="flex gap-3">
                  <button
                    type="button"
                    disabled={allocLocked}
                    onClick={() =>
                      setTempSubjectIds(
                        db.subjects
                          .filter(
                            (s) =>
                              doesSubjectMatchClassGroup(s.group, allocateModalCls.group)
                          )
                          .map((s) => s.id)
                      )
                    }
                    className="font-semibold text-teal-600 hover:underline disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Select Group Subjects ({allocateModalCls.group})
                  </button>
                  <button
                    type="button"
                    disabled={allocLocked}
                    onClick={() => setTempSubjectIds([])}
                    className="font-semibold text-rose-500 hover:underline disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto">
                {db.subjects.length === 0 ? (
                  <p className="col-span-full py-6 text-center text-xs text-slate-400">
                    No subjects created yet. Add subjects under Admin Panel → Subject first.
                  </p>
                ) : (
                  db.subjects.map((sub) => {
                    const checked = tempSubjectIds.includes(sub.id);
                    return (
                      <label
                        key={sub.id}
                        className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                          allocLocked ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'
                        } ${
                          checked
                            ? 'border-blue-400 bg-blue-50/70 font-semibold text-blue-900'
                            : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <input
                            type="checkbox"
                            disabled={allocLocked}
                            checked={checked}
                            onChange={() =>
                              setTempSubjectIds((prev) =>
                                checked ? prev.filter((id) => id !== sub.id) : [...prev, sub.id]
                              )
                            }
                            className="h-3.5 w-3.5 text-blue-600"
                          />
                          <span className="truncate">{sub.name}</span>
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0 ml-2">{sub.group}</span>
                      </label>
                    );
                  })
                )}
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAllocateModalCls(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  {allocLocked ? 'Close' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={allocLocked}
                  onClick={() => {
                    updateClassSubjects(allocateModalCls.id, tempSubjectIds);
                    setAllocateModalCls(null);
                  }}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Save Class Subjects
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
