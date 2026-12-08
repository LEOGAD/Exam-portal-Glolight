import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { Parent } from '../../../types/portal';
import { getStudentFullName } from '../../../utils/examEngine';

export const ParentsPage: React.FC = () => {
  const { db, admitParent, updateParent, deleteParent, linkStudentParent } = usePortal();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Parent | null>(null);

  const [title, setTitle] = useState('Mr.');
  const [fullName, setFullName] = useState('');
  const [relationship, setRelationship] = useState<'Father' | 'Mother' | 'Guardian'>('Father');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [occupation, setOccupation] = useState('');
  const [address, setAddress] = useState('');
  const [portalPin, setPortalPin] = useState('');

  const [linkModalParent, setLinkModalParent] = useState<Parent | null>(null);
  const [linkStudentId, setLinkStudentId] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.parents.filter((p) => {
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q)
      );
    });
  }, [db.parents, search]);

  const openAdd = () => {
    setEditing(null);
    setTitle('Mr.');
    setFullName('');
    setRelationship('Father');
    setPhone('');
    setEmail('');
    setOccupation('');
    setAddress('');
    setPortalPin(String(Math.floor(100000 + Math.random() * 899999)));
    setModalOpen(true);
  };

  const openEdit = (p: Parent) => {
    setEditing(p);
    setTitle(p.title);
    setFullName(p.fullName);
    setRelationship(p.relationship);
    setPhone(p.phone);
    setEmail(p.email);
    setOccupation(p.occupation);
    setAddress(p.address);
    setPortalPin(p.portalPin);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title,
      fullName: fullName.toUpperCase().trim(),
      relationship,
      phone: phone.trim(),
      email: email.trim(),
      occupation: occupation.trim(),
      address: address.trim(),
      portalPin: portalPin.trim() || '123456',
      mode: editing?.mode || ('Active' as const),
    };
    if (editing) {
      updateParent(editing.id, payload);
    } else {
      admitParent(payload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">Admin Panel</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          <span className="text-blue-600">Admin Panel</span> / Parent
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border border-slate-200/80 bg-white px-6 py-4 shadow-xs">
        <div>
          <h2 className="font-display text-base font-bold text-slate-800">
            PARENTS & GUARDIANS
          </h2>
          <p className="text-xs text-slate-500">
            Admit parents, manage contact details, and link wards to family accounts.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 rounded-lg bg-[#7BC143] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6cb035] transition-colors shrink-0 cursor-pointer"
        >
          <UserPlus className="h-4 w-4" />
          Admit Parent
        </button>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-4 mb-4">
          <span className="text-xs font-semibold text-slate-600 tabular-nums">
            Total Parents: {filtered.length}
          </span>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search parent name or phone..."
              className="rounded border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:border-teal-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50/70 text-[11.5px] font-semibold text-slate-600">
                <th className="py-3 px-3">Parent Name</th>
                <th className="py-3 px-3">Relationship</th>
                <th className="py-3 px-3">Phone</th>
                <th className="py-3 px-3">Email</th>
                <th className="py-3 px-3">Portal PIN</th>
                <th className="py-3 px-3">Linked Wards</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No parents or guardians registered yet. Click Admit Parent to add one.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const wards = db.students.filter((s) => s.parentId === p.id);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 font-semibold text-slate-800">
                        {p.title} {p.fullName}
                      </td>
                      <td className="py-3 px-3 text-slate-600">{p.relationship}</td>
                      <td className="py-3 px-3 font-mono text-slate-600 tabular-nums">{p.phone}</td>
                      <td className="py-3 px-3 text-slate-600">{p.email || '—'}</td>
                      <td className="py-3 px-3 font-mono font-semibold text-teal-700 tabular-nums">
                        {p.portalPin}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {wards.map((w) => (
                            <span
                              key={w.id}
                              className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                            >
                              {getStudentFullName(w)}
                              <button
                                type="button"
                                onClick={() => linkStudentParent(w.id, null)}
                                title="Unlink"
                                className="text-rose-500 hover:text-rose-700 cursor-pointer"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              setLinkModalParent(p);
                              setLinkStudentId('');
                            }}
                            className="inline-flex items-center gap-1 rounded border border-teal-500 px-2 py-0.5 text-[11px] font-semibold text-teal-700 hover:bg-teal-50 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" /> Link Ward
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="rounded bg-[#52C4A9] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#40b398] cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteParent(p.id)}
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

      {/* Admit/Edit Parent Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-800">
                {editing ? 'Edit Parent' : 'Admit New Parent'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Title</label>
                  <select
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded border border-slate-200 px-2.5 py-2"
                  >
                    <option>Mr.</option>
                    <option>Mrs.</option>
                    <option>Dr.</option>
                    <option>Chief</option>
                    <option>Pastor</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Relationship</label>
                  <select
                    value={relationship}
                    onChange={(e) =>
                      setRelationship(e.target.value as 'Father' | 'Mother' | 'Guardian')
                    }
                    className="w-full rounded border border-slate-200 px-2.5 py-2"
                  >
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Guardian">Guardian</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone *</label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Occupation</label>
                  <input
                    value={occupation}
                    onChange={(e) => setOccupation(e.target.value)}
                    className="w-full rounded border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Address</label>
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full rounded border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Portal PIN</label>
                  <input
                    value={portalPin}
                    onChange={(e) => setPortalPin(e.target.value)}
                    className="w-full rounded border border-slate-200 px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#7BC143] px-4 py-2 font-semibold text-white hover:bg-[#6cb035] cursor-pointer"
                >
                  {editing ? 'Update Parent' : 'Admit Parent'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Link Ward Modal */}
      {linkModalParent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-800">
                Link Student to {linkModalParent.fullName}
              </h3>
              <button
                type="button"
                onClick={() => setLinkModalParent(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Choose Student
              </label>
              <select
                value={linkStudentId}
                onChange={(e) => setLinkStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Select a student...</option>
                {db.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {getStudentFullName(s)} ({s.serialNumber})
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLinkModalParent(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!linkStudentId}
                onClick={() => {
                  linkStudentParent(linkStudentId, linkModalParent.id);
                  setLinkModalParent(null);
                }}
                className="rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
              >
                Link Ward
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
