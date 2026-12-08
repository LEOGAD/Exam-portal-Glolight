import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, RefreshCw, X } from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { Staff } from '../../../types/portal';

interface EmployStaffModalProps {
  open: boolean;
  editingStaff?: Staff | null;
  onClose: () => void;
}

export const EmployStaffModal: React.FC<EmployStaffModalProps> = ({
  open,
  editingStaff,
  onClose,
}) => {
  const { employStaff, updateStaff } = usePortal();

  const [fullName, setFullName] = useState('');
  const [staffCode, setStaffCode] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(true);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<'ACADEMIC STAFF' | 'NON-ACADEMIC STAFF'>('ACADEMIC STAFF');
  const [group, setGroup] = useState<'NURSERY' | 'PRIMARY' | 'SECONDARY' | 'BOTH'>('BOTH');
  const [gender, setGender] = useState<'MALE' | 'FEMALE'>('FEMALE');
  const [dateOfBirth, setDateOfBirth] = useState('1992-01-01');
  const [qualification, setQualification] = useState('B.Ed');

  const createUnambiguousStaffPassword = () => {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let token = '';
    for (let i = 0; i < 6; i++) {
      token += chars[Math.floor(Math.random() * chars.length)];
    }
    return `glo-${token}`;
  };

  useEffect(() => {
    if (!open) return;
    if (editingStaff) {
      setFullName(editingStaff.fullName);
      setStaffCode(editingStaff.staffCode);
      setUsername(editingStaff.username);
      setPassword(editingStaff.password);
      setEmail(editingStaff.email);
      setPhone(editingStaff.phone);
      setStatus(editingStaff.status);
      setGroup(editingStaff.group);
      setGender(editingStaff.gender);
      setDateOfBirth(editingStaff.dateOfBirth);
      setQualification(editingStaff.qualification);
    } else {
      setFullName('');
      setStaffCode('');
      setUsername('');
      setPassword(createUnambiguousStaffPassword());
      setEmail('');
      setPhone('');
      setStatus('ACADEMIC STAFF');
      setGroup('BOTH');
      setGender('FEMALE');
      setDateOfBirth('1992-05-15');
      setQualification('B.Ed');
    }
  }, [open, editingStaff]);

  const handleNameChange = (val: string) => {
    setFullName(val);
    if (!editingStaff) {
      const slug = val
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .split(/\s+/)
        .slice(0, 2)
        .join('.');
      setUsername(slug);
    }
  };

  const generatePassword = () => {
    setPassword(createUnambiguousStaffPassword());
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      fullName: fullName.toUpperCase().trim(),
      staffCode: staffCode.trim(),
      username: username.trim().toLowerCase() || fullName.trim().toLowerCase().replace(/\s+/g, '.'),
      password: password.trim() || 'glo-staff26',
      email: email.trim(),
      phone: phone.trim(),
      status,
      group,
      gender,
      dateOfBirth,
      qualification: qualification.trim(),
      mode: editingStaff?.mode || ('Active' as const),
    };
    if (editingStaff) {
      updateStaff(editingStaff.id, payload);
    } else {
      employStaff(payload);
    }
    onClose();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h3 className="font-display text-base font-bold text-slate-800">
            {editingStaff ? 'EDIT STAFF & CREDENTIALS' : 'EMPLOY NEW STAFF'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">
                Staff Full Name *
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. OKECHUKWU GOODLUCK"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Staff Username (for Login) *
              </label>
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. goodluck.okechukwu"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Staff Code (auto if blank)
              </label>
              <input
                value={staffCode}
                onChange={(e) => setStaffCode(e.target.value)}
                placeholder="e.g. STF/010"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs focus:border-teal-500 focus:outline-none"
              />
            </div>

            {/* Custom Password Box — Admin sets and has access to it */}
            <div className="sm:col-span-2 rounded-lg border border-teal-200 bg-teal-50/50 p-3.5">
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-bold text-teal-900">
                  Custom Staff Login Password *
                </label>
                <button
                  type="button"
                  onClick={generatePassword}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Generate Password
                </button>
              </div>
              <div className="relative">
                <input
                  required
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-teal-300 bg-white pl-3 pr-10 py-2 font-mono text-sm font-semibold text-slate-800 focus:border-teal-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-teal-800">
                Both the Administrator and this Staff member can use this custom password to access the Staff Exam Input workspace.
              </p>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status *</label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as 'ACADEMIC STAFF' | 'NON-ACADEMIC STAFF')
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="ACADEMIC STAFF">ACADEMIC STAFF</option>
                <option value="NON-ACADEMIC STAFF">NON-ACADEMIC STAFF</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Group *</label>
              <select
                value={group}
                onChange={(e) => setGroup(e.target.value as 'NURSERY' | 'PRIMARY' | 'SECONDARY' | 'BOTH')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="NURSERY">NURSERY</option>
                <option value="PRIMARY">PRIMARY</option>
                <option value="SECONDARY">SECONDARY</option>
                <option value="BOTH">BOTH</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Gender *</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'MALE' | 'FEMALE')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="FEMALE">FEMALE</option>
                <option value="MALE">MALE</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Date of Birth</label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Qualification</label>
              <input
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 font-semibold text-slate-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#7BC143] px-5 py-2 font-semibold text-white hover:bg-[#6cb035] cursor-pointer"
            >
              {editingStaff ? 'Save Staff Details' : 'Employ Staff'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
