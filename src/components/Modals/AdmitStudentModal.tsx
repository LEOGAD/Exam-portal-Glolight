import React, { useEffect, useState } from 'react';
import { FolderOpen, Lock, X } from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { Student } from '../../types/portal';
import { getStudentOfferedSubjectIds, isClassResultGenerated } from '../../utils/examEngine';
import { readResizedImageDataUrl } from '../../utils/portalSync';

interface AdmitStudentModalProps {
  open: boolean;
  editingStudent?: Student | null;
  onClose: () => void;
}

export const AdmitStudentModal: React.FC<AdmitStudentModalProps> = ({
  open,
  editingStudent,
  onClose,
}) => {
  const { db, admitStudent, updateStudent } = usePortal();

  const [step, setStep] = useState<1 | 2>(1);
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [otherName, setOtherName] = useState('');
  const [classId, setClassId] = useState('');
  const [subclass, setSubclass] = useState('NONE');
  const [email, setEmail] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [gender, setGender] = useState<'MALE' | 'FEMALE' | ''>('');
  const [religion, setReligion] = useState<'CHRISTIANITY' | 'ISLAM' | 'OTHER' | ''>('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [isNewStudent, setIsNewStudent] = useState(true);
  const [isSpecialStudent, setIsSpecialStudent] = useState(false);
  const [passportUrl, setPassportUrl] = useState('');
  const [medicalInfo, setMedicalInfo] = useState('');
  const [parentId, setParentId] = useState<string>('');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setError('');
    if (editingStudent) {
      setLastName(editingStudent.lastName);
      setFirstName(editingStudent.firstName);
      setOtherName(editingStudent.otherName);
      setClassId(editingStudent.classId);
      setSubclass(editingStudent.subclass || 'NONE');
      setEmail(editingStudent.email);
      setSerialNumber(editingStudent.serialNumber);
      setGender(editingStudent.gender);
      setReligion(editingStudent.religion);
      setDateOfBirth(editingStudent.dateOfBirth);
      setIsNewStudent(editingStudent.type === 'NEW');
      setIsSpecialStudent(Boolean(editingStudent.isSpecialStudent));
      setPassportUrl(editingStudent.passportUrl);
      setMedicalInfo(editingStudent.medicalInfo);
      setParentId(editingStudent.parentId || '');
      const stuCls = db.classes.find((c) => c.id === editingStudent.classId);
      setSelectedSubjects(getStudentOfferedSubjectIds(editingStudent, stuCls));
    } else {
      setLastName('');
      setFirstName('');
      setOtherName('');
      setClassId('');
      setSubclass('NONE');
      setEmail('');
      setSerialNumber('');
      setGender('');
      setReligion('');
      setDateOfBirth('');
      setIsNewStudent(true);
      setIsSpecialStudent(false);
      setPassportUrl('');
      setMedicalInfo('');
      setParentId('');
      setSelectedSubjects([]);
    }
  }, [open, editingStudent]);

  const selectedClass = db.classes.find((c) => c.id === classId);
  const activeSession = db.schoolInfo.activeSession;
  const activeTerm = db.schoolInfo.activeTerm;
  const originClassLocked = editingStudent
    ? isClassResultGenerated(db, activeSession, activeTerm, editingStudent.classId)
    : false;
  const selectedClassLocked = classId
    ? isClassResultGenerated(db, activeSession, activeTerm, classId)
    : false;

  const handleClassChange = (newClassId: string) => {
    if (originClassLocked) return;
    setClassId(newClassId);
    setSubclass('NONE');
    const cls = db.classes.find((c) => c.id === newClassId);
    if (cls && !editingStudent) {
      setSelectedSubjects(cls.subjectIds);
    }
  };

  const handlePassportUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const resized = await readResizedImageDataUrl(file, 360, 'image/jpeg', 28_000, 'passport');
    if (resized) {
      setPassportUrl(resized);
    }
    e.target.value = '';
  };

  const handleNext = () => {
    setError('');
    if (!lastName.trim() || !firstName.trim() || !classId || !gender || !religion || !dateOfBirth) {
      setError('Please complete all required fields marked with *.');
      return;
    }
    if (!editingStudent && selectedClassLocked) {
      setError('Selected class result is already generated and locked. Re-open it on Generate Result before admitting new students.');
      return;
    }
    if (editingStudent && !originClassLocked && classId !== editingStudent.classId && selectedClassLocked) {
      setError('Destination class result is already generated and locked. Re-open it first.');
      return;
    }
    if (!editingStudent && selectedSubjects.length === 0 && selectedClass) {
      setSelectedSubjects(selectedClass.subjectIds);
    }
    setStep(2);
  };

  const handleSubmit = () => {
    const classSubIds = selectedClass?.subjectIds || [];
    const excludedSubjectIds = classSubIds.filter((id) => !selectedSubjects.includes(id));
    const payload = {
      lastName: lastName.toUpperCase().trim(),
      firstName: firstName.toUpperCase().trim(),
      otherName: otherName.toUpperCase().trim(),
      classId,
      subclass: subclass || 'NONE',
      email: email.trim(),
      serialNumber: serialNumber.trim(),
      gender: (gender || 'MALE') as 'MALE' | 'FEMALE',
      religion: (religion || 'CHRISTIANITY') as 'CHRISTIANITY' | 'ISLAM' | 'OTHER',
      dateOfBirth,
      type: (isNewStudent ? 'NEW' : 'OLD') as 'NEW' | 'OLD',
      passportUrl,
      medicalInfo: medicalInfo.slice(0, 300),
      parentId: parentId || null,
      subjectIds: selectedSubjects,
      excludedSubjectIds,
      mode: editingStudent?.mode || ('Active' as const),
      isSpecialStudent,
      resultSetting: {
        exemptFromPosition: isSpecialStudent
          ? true
          : Boolean(editingStudent?.resultSetting?.exemptFromPosition),
        holdResult: Boolean(editingStudent?.resultSetting?.holdResult),
        specialNote: editingStudent?.resultSetting?.specialNote || '',
      },
    };

    if (editingStudent) {
      updateStudent(editingStudent.id, payload);
    } else {
      admitStudent(payload);
    }
    onClose();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-6">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        {/* Top Header matching Screenshot 3 */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="font-display text-sm font-bold tracking-wider text-slate-700 uppercase">
            {editingStudent ? 'EDIT STUDENT' : 'ADMIT STUDENT'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded bg-slate-200 text-slate-700 hover:bg-slate-300 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 bg-[#FAFBFD]">
          <h3 className="text-center font-display text-lg font-medium text-slate-600 mb-5">
            {step === 1 ? 'Personal Information' : 'Parent Link & Subject Allocation'}
          </h3>

          {error && (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {step === 1 ? (
            <div className="space-y-3">
              {/* Row helper styled like Screenshot 3 */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-2.5">
                <label className="w-40 shrink-0 text-xs font-semibold text-slate-700">
                  Last Name: <span className="text-rose-500">*</span>
                </label>
                <input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="flex-1 rounded border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-2.5">
                <label className="w-40 shrink-0 text-xs font-semibold text-slate-700">
                  First Name: <span className="text-rose-500">*</span>
                </label>
                <input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="flex-1 rounded border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-2.5">
                <label className="w-40 shrink-0 text-xs font-semibold text-slate-700">
                  Other Name:
                </label>
                <input
                  value={otherName}
                  onChange={(e) => setOtherName(e.target.value)}
                  className="flex-1 rounded border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-2.5">
                <label className="w-40 shrink-0 text-xs font-semibold text-slate-700">
                  Select Class: <span className="text-rose-500">*</span>
                </label>
                <div className="flex-1">
                  <select
                    disabled={originClassLocked}
                    value={classId}
                    onChange={(e) => handleClassChange(e.target.value)}
                    className="w-full rounded border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm focus:border-teal-500 focus:outline-none disabled:opacity-65 disabled:cursor-not-allowed"
                  >
                    <option value="">
                      {db.classes.length === 0 ? 'No classes created yet' : 'Choose a Class'}
                    </option>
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
                  {(originClassLocked || (!editingStudent && selectedClassLocked)) && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
                      <Lock className="h-3 w-3 shrink-0" />
                      {originClassLocked
                        ? 'Class & subjects are locked while this class result is generated. Profile details can still be updated.'
                        : 'This class result is generated. Re-open it on Generate Result before admitting students into it.'}
                    </p>
                  )}
                  {db.classes.length === 0 && (
                    <p className="mt-1 text-[11px] text-amber-700">
                      Create at least one class under Admin Panel → Class before admitting students.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-2.5">
                <label className="w-40 shrink-0 text-xs font-semibold text-slate-700">
                  Select Subclass:
                </label>
                <select
                  disabled={originClassLocked}
                  value={subclass}
                  onChange={(e) => setSubclass(e.target.value)}
                  className="flex-1 rounded border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm focus:border-teal-500 focus:outline-none disabled:opacity-65 disabled:cursor-not-allowed"
                >
                  <option value="NONE">NONE</option>
                  {(selectedClass?.subclasses || []).map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-2.5">
                <label className="w-40 shrink-0 text-xs font-semibold text-slate-700">
                  Email:
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="flex-1 rounded border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-2.5">
                <label className="w-40 shrink-0 text-xs font-semibold text-slate-700">
                  Reg No:
                </label>
                <input
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  placeholder="Leave blank to auto-generate (e.g. S/26/0015)"
                  className="flex-1 rounded border border-slate-200 bg-white px-3 py-1.5 font-mono text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-2.5">
                <label className="w-40 shrink-0 text-xs font-semibold text-slate-700">
                  Gender: <span className="text-rose-500">*</span>
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as 'MALE' | 'FEMALE')}
                  className="flex-1 rounded border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                >
                  <option value="">Choose a Gender</option>
                  <option value="MALE">MALE</option>
                  <option value="FEMALE">FEMALE</option>
                </select>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-2.5">
                <label className="w-40 shrink-0 text-xs font-semibold text-slate-700">
                  Religion: <span className="text-rose-500">*</span>
                </label>
                <select
                  value={religion}
                  onChange={(e) =>
                    setReligion(e.target.value as 'CHRISTIANITY' | 'ISLAM' | 'OTHER')
                  }
                  className="flex-1 rounded border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                >
                  <option value="">Choose a Religion</option>
                  <option value="CHRISTIANITY">CHRISTIANITY</option>
                  <option value="ISLAM">ISLAM</option>
                  <option value="OTHER">OTHER</option>
                </select>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-2.5">
                <label className="w-40 shrink-0 text-xs font-semibold text-slate-700">
                  Date of birth: <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="flex-1 rounded border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-2.5">
                <label className="w-40 shrink-0 text-xs font-semibold text-slate-700">
                  Select Type:
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isNewStudent}
                    onChange={(e) => setIsNewStudent(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  NEW STUDENT
                </label>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-indigo-200/80 bg-indigo-50/50 px-4 py-2.5">
                <label className="w-40 shrink-0 text-xs font-semibold text-slate-700">
                  Special Student:
                </label>
                <label className="inline-flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSpecialStudent}
                    onChange={(e) => setIsSpecialStudent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  <span>
                    <span className="font-semibold text-indigo-900">
                      Highlight as Special Student (Special Needs / Speech Support)
                    </span>
                    <span className="block text-[11px] text-slate-500 mt-0.5">
                      Applies the Special Grading scale and omits class &amp; sub-class position from results.
                    </span>
                  </span>
                </label>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-2.5">
                <label className="w-40 shrink-0 text-xs font-semibold text-slate-700">
                  Student Passport:
                </label>
                <div className="flex items-center gap-3 flex-wrap">
                  <label className="inline-flex items-center gap-1.5 rounded bg-[#56C2A7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#44ad93] cursor-pointer">
                    <FolderOpen className="h-3.5 w-3.5" />
                    Choose file
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePassportUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setPassportUrl('')}
                    className="rounded bg-[#EF4444] px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-600 cursor-pointer"
                  >
                    Clear
                  </button>
                  {passportUrl && (
                    <img
                      src={passportUrl}
                      alt="Passport preview"
                      className="h-16 w-16 rounded-full object-cover object-[50%_18%] border-2 border-slate-300 shadow-xs contrast-[1.04]"
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-start gap-2 rounded-lg border border-sky-200/80 bg-[#F3F8FE] px-4 py-2.5">
                <label className="w-40 shrink-0 pt-1 text-xs font-semibold text-slate-700">
                  Medical Information:
                </label>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={medicalInfo}
                  onChange={(e) => setMedicalInfo(e.target.value)}
                  placeholder="THIS TEXTAREA HAS A LIMIT OF 300 CHARS."
                  className="flex-1 rounded border border-slate-200 bg-white px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg border border-sky-200/80 bg-[#F3F8FE] p-4">
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Link Parent / Guardian (Optional)
                </label>
                <select
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                  className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                >
                  <option value="">No Parent Linked Yet</option>
                  {db.parents.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} {p.fullName} ({p.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-lg border border-sky-200/80 bg-[#F3F8FE] p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-slate-700">
                    Enrolled Subjects for {selectedClass?.name || 'Class'} ({selectedSubjects.length})
                  </span>
                  {selectedClass && !originClassLocked && (
                    <button
                      type="button"
                      onClick={() => setSelectedSubjects(selectedClass.subjectIds)}
                      className="text-xs font-semibold text-teal-600 hover:underline cursor-pointer"
                    >
                      Select All Class Subjects
                    </button>
                  )}
                </div>
                {originClassLocked && (
                  <div className="mb-3 flex items-center gap-2 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                    <Lock className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                    <span>
                      Subject enrollment is locked because this student&apos;s class result is generated.
                    </span>
                  </div>
                )}
                {db.subjects.length === 0 ? (
                  <p className="rounded border border-slate-200 bg-white p-3 text-center text-xs text-slate-400">
                    No subjects registered yet. You can admit the student now and allocate subjects later under Admin Panel → Subject.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                    {db.subjects.map((sub) => {
                      const checked = selectedSubjects.includes(sub.id);
                      return (
                        <label
                          key={sub.id}
                          className={`flex items-center gap-2 rounded border px-3 py-2 text-xs ${
                            originClassLocked ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
                          } ${
                            checked
                              ? 'border-teal-400 bg-teal-50 text-teal-900 font-semibold'
                              : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={originClassLocked}
                            checked={checked}
                            onChange={() =>
                              setSelectedSubjects((prev) =>
                                checked ? prev.filter((id) => id !== sub.id) : [...prev, sub.id]
                              )
                            }
                            className="h-3.5 w-3.5 rounded text-teal-600"
                          />
                          <span className="truncate">{sub.name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-white px-6 py-3.5">
          <span className="text-xs text-slate-500">
            <span className="text-rose-500">*</span> =&gt; Must have a value
          </span>
          <div className="flex items-center gap-2">
            {step === 2 && (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded bg-[#8BC34A] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#7cb342] cursor-pointer"
              >
                Back
              </button>
            )}
            {step === 1 ? (
              <button
                type="button"
                onClick={handleNext}
                className="rounded bg-[#4ECDC4] px-5 py-1.5 text-xs font-semibold text-white hover:bg-[#3cbdb4] cursor-pointer"
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                className="rounded bg-[#20C997] px-5 py-1.5 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
              >
                {editingStudent ? 'Save Changes' : 'Admit Student'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded bg-blue-500 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-600 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
