import React, { useEffect, useMemo, useState } from 'react';
import {
  Cloud,
  Download,
  Heart,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { usePortal } from '../../../context/PortalContext';
import { CbtAssessment, TermName } from '../../../types/portal';
import { getStudentFullName } from '../../../utils/examEngine';
import { readResizedImageDataUrl } from '../../../utils/portalSync';
import {
  addAuthorizedAdmin,
  AdminUserRecord,
  listAuthorizedAdmins,
  removeAuthorizedAdmin,
} from '../../../utils/firestorePortalSync';

/* 1. NEXT TERM PAGE */
export const NextTermPage: React.FC = () => {
  const { db, updateSchoolInfo, bulkPromoteStudents } = usePortal();
  const [nextTermBegins, setNextTermBegins] = useState(db.schoolInfo.nextTermBegins);
  const [publishDeadline, setPublishDeadline] = useState(db.schoolInfo.publishDeadline);
  const [resumptionNote, setResumptionNote] = useState(db.schoolInfo.resumptionNote);

  const [fromCls, setFromCls] = useState(db.classes[0]?.id || '');
  const [toCls, setToCls] = useState(db.classes[1]?.id || '');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">Next Term & Promotion</h1>
        <p className="mt-0.5 text-xs text-slate-500">Admin Control / Next Term</p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 text-xs">
          <h2 className="font-display text-base font-bold text-slate-800">
            Resumption & Result Publication Dates
          </h2>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Next Term Resumption Date
            </label>
            <input
              type="date"
              value={nextTermBegins}
              onChange={(e) => setNextTermBegins(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Result Publishing Deadline
            </label>
            <input
              type="date"
              value={publishDeadline}
              onChange={(e) => setPublishDeadline(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Resumption Note (Printed on Report Cards)
            </label>
            <textarea
              rows={3}
              value={resumptionNote}
              onChange={(e) => setResumptionNote(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() =>
              updateSchoolInfo({ nextTermBegins, publishDeadline, resumptionNote })
            }
            className="rounded-lg bg-[#20C997] px-5 py-2 font-semibold text-white hover:bg-[#17b083] cursor-pointer"
          >
            Save Resumption Schedule
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 text-xs">
          <h2 className="font-display text-base font-bold text-slate-800">
            End-of-Session Class Promotion
          </h2>
          <p className="text-slate-500">
            Promote all active students from a graduating class to the next class level and automatically assign the target class&apos;s subjects.
          </p>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Source Class</label>
            <select
              value={fromCls}
              onChange={(e) => setFromCls(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {db.classes.length === 0 ? (
                <option value="">No classes available</option>
              ) : (
                db.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({db.students.filter((s) => s.classId === c.id).length} students)
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Destination Class</label>
            <select
              value={toCls}
              onChange={(e) => setToCls(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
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
          <button
            type="button"
            disabled={!fromCls || !toCls || fromCls === toCls}
            onClick={() => bulkPromoteStudents(fromCls, toCls)}
            className="rounded-lg bg-slate-900 px-5 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            Promote Students to Selected Class
          </button>
        </div>
      </div>
    </div>
  );
};

/* 3. ADMISSION INQUIRIES PAGE */
export const AdmissionPage: React.FC = () => {
  const { db, addAdmissionInquiry, approveAdmissionInquiry, declineAdmissionInquiry } =
    usePortal();
  const [applicantName, setApplicantName] = useState('');
  const [desiredClassId, setDesiredClassId] = useState(db.classes[0]?.id || '');
  const [gender, setGender] = useState<'MALE' | 'FEMALE'>('FEMALE');
  const [dateOfBirth, setDateOfBirth] = useState('2019-01-01');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentEmail, setParentEmail] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!applicantName.trim() || !parentName.trim() || !desiredClassId) return;
    addAdmissionInquiry({
      applicantName: applicantName.toUpperCase().trim(),
      desiredClassId,
      gender,
      dateOfBirth,
      parentName,
      parentPhone,
      parentEmail,
    });
    setApplicantName('');
    setParentName('');
    setParentPhone('');
    setParentEmail('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">Admission Queue</h1>
        <p className="mt-0.5 text-xs text-slate-500">Admin Control / Admission</p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs"
        >
          <h2 className="font-display text-sm font-bold text-slate-800">
            Log New Admission Application
          </h2>
          <input
            required
            placeholder="Applicant Full Name *"
            value={applicantName}
            onChange={(e) => setApplicantName(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
          <select
            value={desiredClassId}
            onChange={(e) => setDesiredClassId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          >
            {db.classes.length === 0 ? (
              <option value="">No classes available — add a class first</option>
            ) : (
              db.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))
            )}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as 'MALE' | 'FEMALE')}
              className="rounded-lg border border-slate-200 px-3 py-2"
            >
              <option value="FEMALE">FEMALE</option>
              <option value="MALE">MALE</option>
            </select>
            <input
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <input
            required
            placeholder="Parent / Guardian Name *"
            value={parentName}
            onChange={(e) => setParentName(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
          <input
            placeholder="Parent Phone"
            value={parentPhone}
            onChange={(e) => setParentPhone(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
          <input
            type="email"
            placeholder="Parent Email"
            value={parentEmail}
            onChange={(e) => setParentEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
          <button
            type="submit"
            disabled={!desiredClassId}
            className="w-full rounded-lg bg-[#20C997] py-2 font-semibold text-white hover:bg-[#17b083] disabled:opacity-40 cursor-pointer"
          >
            Submit Inquiry
          </button>
        </form>

        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-xs overflow-x-auto">
          <h2 className="font-display text-sm font-bold text-slate-800 mb-3">
            Pending & Processed Applications ({db.admissionInquiries.length})
          </h2>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50/70 text-slate-600">
                <th className="py-2.5 px-3">Applicant</th>
                <th className="py-2.5 px-3">Class</th>
                <th className="py-2.5 px-3">Parent Contact</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {db.admissionInquiries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    No admission inquiries logged yet.
                  </td>
                </tr>
              ) : (
                db.admissionInquiries.map((inq) => {
                  const cls = db.classes.find((c) => c.id === inq.desiredClassId);
                  return (
                    <tr key={inq.id}>
                      <td className="py-3 px-3 font-semibold text-slate-800">
                        {inq.applicantName}
                      </td>
                      <td className="py-3 px-3">{cls?.name}</td>
                      <td className="py-3 px-3 text-slate-600">
                        {inq.parentName} · {inq.parentPhone}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`font-semibold ${
                            inq.status === 'Approved'
                              ? 'text-emerald-600'
                              : inq.status === 'Declined'
                                ? 'text-rose-500'
                                : 'text-amber-600'
                          }`}
                        >
                          {inq.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right space-x-1.5 whitespace-nowrap">
                        {inq.status === 'Pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => approveAdmissionInquiry(inq.id)}
                              className="rounded bg-[#7BC143] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              Approve & Admit
                            </button>
                            <button
                              type="button"
                              onClick={() => declineAdmissionInquiry(inq.id)}
                              className="rounded bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              Decline
                            </button>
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
      </div>
    </div>
  );
};

/* 4. CUSTOM PRINT CENTER */
export const CustomPrintPage: React.FC = () => {
  const { db } = usePortal();
  const [classId, setClassId] = useState(db.classes[8]?.id || db.classes[0]?.id || '');
  const [mode, setMode] = useState<'id-cards' | 'class-list' | 'exam-docket'>('id-cards');

  const students = db.students.filter((s) => s.classId === classId && s.mode === 'Active');
  const cls = db.classes.find((c) => c.id === classId);

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-800">Custom Print Center</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Print Student ID Cards, Exam Dockets, and Attendance Class Lists.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
        >
          <Printer className="h-4 w-4" />
          Print Document
        </button>
      </div>

      <div className="no-print flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs">
        <select
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2"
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
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {[
            { id: 'id-cards', label: 'Student ID Cards' },
            { id: 'class-list', label: 'Attendance Class List' },
            { id: 'exam-docket', label: 'Exam Clearance Dockets' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMode(t.id as typeof mode)}
              className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                mode === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="print-container rounded-xl border border-slate-200 bg-white p-6">
        {students.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-400">
            No active students found in the selected class. Add classes and admit students first.
          </p>
        ) : mode === 'id-cards' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {students.map((stu) => (
              <div
                key={stu.id}
                className="rounded-xl border border-slate-300 overflow-hidden bg-white"
              >
                <div className="bg-[#0B0F17] px-4 py-2.5 text-white">
                  <p className="font-display text-[11px] font-bold tracking-wider text-[#2DD4BF]">
                    {db.schoolInfo.name}
                  </p>
                  <p className="text-[10px] text-slate-300">STUDENT IDENTITY CARD</p>
                </div>
                <div className="p-4 flex items-center gap-3">
                  <div className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center overflow-hidden text-xs font-bold text-slate-500">
                    {stu.passportUrl ? (
                      <img
                        src={stu.passportUrl}
                        alt={getStudentFullName(stu)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      stu.lastName.slice(0, 2)
                    )}
                  </div>
                  <div className="min-w-0 text-xs space-y-0.5">
                    <p className="font-bold text-slate-900 truncate">
                      {getStudentFullName(stu)}
                    </p>
                    <p className="font-mono text-[11px] text-teal-700">{stu.serialNumber}</p>
                    <p className="text-slate-600">Class: {cls?.name}</p>
                    <p className="text-[10px] text-slate-400">
                      {db.schoolInfo.activeSession} · {stu.gender}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {students.length > 0 && mode === 'class-list' && (
          <div>
            <div className="text-center mb-5">
              <h2 className="font-display text-lg font-bold">{db.schoolInfo.name}</h2>
              <p className="text-xs text-slate-600">
                OFFICIAL CLASS LIST — {cls?.name} ({db.schoolInfo.activeSession} {db.schoolInfo.activeTerm})
              </p>
            </div>
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 p-2 text-left">S/N</th>
                  <th className="border border-slate-300 p-2 text-left">Reg No</th>
                  <th className="border border-slate-300 p-2 text-left">Student Name</th>
                  <th className="border border-slate-300 p-2 text-left">Gender</th>
                  <th className="border border-slate-300 p-2 text-left">Signature</th>
                </tr>
              </thead>
              <tbody>
                {students.map((stu, idx) => (
                  <tr key={stu.id}>
                    <td className="border border-slate-300 p-2 tabular-nums">{idx + 1}</td>
                    <td className="border border-slate-300 p-2 font-mono">{stu.serialNumber}</td>
                    <td className="border border-slate-300 p-2 font-medium">
                      {getStudentFullName(stu)}
                    </td>
                    <td className="border border-slate-300 p-2">{stu.gender}</td>
                    <td className="border border-slate-300 p-2 w-36" />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {students.length > 0 && mode === 'exam-docket' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {students.map((stu) => (
              <div key={stu.id} className="rounded-lg border border-slate-300 p-4 text-xs space-y-2">
                <div className="flex justify-between items-center border-b border-slate-200 pb-2">
                  <strong className="font-display text-slate-900">{db.schoolInfo.name}</strong>
                  <span className="font-mono text-teal-700 font-bold">{stu.serialNumber}</span>
                </div>
                <p>
                  <strong>EXAMINATION CLEARANCE DOCKET</strong> — {db.schoolInfo.activeSession}{' '}
                  {db.schoolInfo.activeTerm}
                </p>
                <p>
                  Candidate: <strong>{getStudentFullName(stu)}</strong> · Class:{' '}
                  <strong>{cls?.name}</strong>
                </p>
                <p className="text-slate-500">
                  Subjects Enrolled: {stu.subjectIds.length} · Invigilator Sign: ____________
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* 5. SCHOOL & PORTAL SETTINGS */
export const SettingsPage: React.FC = () => {
  const {
    db,
    firebaseUser,
    cloudAuthorized,
    cloudSyncing,
    cloudError,
    lastCloudSyncAt,
    connectCloudDatabase,
    disconnectCloudDatabase,
    refreshFromServer,
    updateSchoolInfo,
    switchSessionTerm,
    addAcademicSession,
    importDatabase,
    resetDemoData,
    showToast,
  } = usePortal();

  const [name, setName] = useState(db.schoolInfo.name);
  const [address, setAddress] = useState(db.schoolInfo.address);
  const [motto, setMotto] = useState(db.schoolInfo.motto);
  const [phone, setPhone] = useState(db.schoolInfo.phone);
  const [email, setEmail] = useState(db.schoolInfo.email);
  const [branchName, setBranchName] = useState(db.schoolInfo.branchName);
  const [logoUrl, setLogoUrl] = useState(db.schoolInfo.logoUrl || '');
  const [stampUrl, setStampUrl] = useState(db.schoolInfo.stampUrl || '');
  const [newSess, setNewSess] = useState('');
  const [admins, setAdmins] = useState<AdminUserRecord[]>([]);
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminLabel, setNewAdminLabel] = useState('');
  const [busyCloud, setBusyCloud] = useState(false);

  useEffect(() => {
    setName(db.schoolInfo.name);
    setAddress(db.schoolInfo.address);
    setMotto(db.schoolInfo.motto);
    setPhone(db.schoolInfo.phone);
    setEmail(db.schoolInfo.email);
    setBranchName(db.schoolInfo.branchName);
    setLogoUrl(db.schoolInfo.logoUrl || '');
    setStampUrl(db.schoolInfo.stampUrl || '');
  }, [db.schoolInfo]);

  useEffect(() => {
    if (!cloudAuthorized) {
      setAdmins([]);
      return;
    }
    void listAuthorizedAdmins()
      .then(setAdmins)
      .catch(() => {});
  }, [cloudAuthorized]);

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logoUrl' | 'stampUrl',
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readResizedImageDataUrl(file, field === 'logoUrl' ? 420 : 480);
    if (!dataUrl) return;
    setter(dataUrl);
    updateSchoolInfo({ [field]: dataUrl });
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `glolight-portal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Database backup exported');
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && parsed.schoolInfo && Array.isArray(parsed.classes)) {
          importDatabase(parsed);
        } else {
          showToast('Invalid portal backup file', 'error');
        }
      } catch {
        showToast('Could not parse JSON file', 'error');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">School & Portal Settings</h1>
        <p className="mt-0.5 text-xs text-slate-500">Admin Control / Settings</p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-3 text-xs">
          <h2 className="font-display text-base font-bold text-slate-800">
            School Identity & Branch Details
          </h2>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">School Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Address</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">School Motto</label>
              <input
                value={motto}
                onChange={(e) => setMotto(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Branch Name</label>
              <input
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Email</label>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="rounded-lg border border-slate-200 p-3 space-y-2.5">
              <p className="font-semibold text-slate-700">School Crest Logo (Report Sheet)</p>
              {logoUrl && (
                <div className="flex items-center justify-center rounded border border-slate-100 bg-slate-50 p-2">
                  <img
                    src={logoUrl}
                    alt="School Crest Preview"
                    className="h-16 w-16 object-contain"
                  />
                </div>
              )}
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1 rounded bg-slate-100 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer">
                  <Upload className="h-3 w-3" />
                  {logoUrl ? 'Change Logo' : 'Upload Logo'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, 'logoUrl', setLogoUrl)}
                    className="hidden"
                  />
                </label>
                {logoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoUrl('');
                      updateSchoolInfo({ logoUrl: '' });
                    }}
                    className="text-rose-600 hover:underline cursor-pointer"
                  >
                    Use Default
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-teal-200 bg-teal-50/30 p-3 space-y-2.5">
              <p className="font-semibold text-slate-800">
                School Stamp with Signature (Report Sheet)
              </p>
              {stampUrl && (
                <div className="flex items-center justify-center rounded border border-slate-200 bg-white p-2">
                  <img
                    src={stampUrl}
                    alt="School Stamp with Signature Preview"
                    className="h-16 max-w-[140px] object-contain"
                  />
                </div>
              )}
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1 rounded bg-teal-600 px-2.5 py-1.5 font-semibold text-white hover:bg-teal-700 cursor-pointer">
                  <Upload className="h-3 w-3" />
                  {stampUrl ? 'Change Stamp' : 'Upload Stamp + Sign'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, 'stampUrl', setStampUrl)}
                    className="hidden"
                  />
                </label>
                {stampUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setStampUrl('');
                      updateSchoolInfo({ stampUrl: '' });
                    }}
                    className="text-rose-600 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              updateSchoolInfo({ name, address, motto, phone, email, branchName, logoUrl, stampUrl })
            }
            className="rounded-lg bg-[#20C997] px-5 py-2 font-semibold text-white hover:bg-[#17b083] cursor-pointer"
          >
            Save School Profile
          </button>
        </div>

        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-3 text-xs">
            <h2 className="font-display text-base font-bold text-slate-800">
              Academic Session & Term Control
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Active Session</label>
                <select
                  value={db.schoolInfo.activeSession}
                  onChange={(e) =>
                    switchSessionTerm(e.target.value, db.schoolInfo.activeTerm)
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                >
                  {db.schoolInfo.availableSessions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Active Term</label>
                <select
                  value={db.schoolInfo.activeTerm}
                  onChange={(e) =>
                    switchSessionTerm(
                      db.schoolInfo.activeSession,
                      e.target.value as TermName
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                >
                  <option value="1st Term">1st Term</option>
                  <option value="2nd Term">2nd Term</option>
                  <option value="3rd Term">3rd Term</option>
                </select>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <input
                value={newSess}
                onChange={(e) => setNewSess(e.target.value)}
                placeholder="Add new session (e.g. 2027/2028)"
                className="flex-1 rounded-lg border border-slate-200 px-3 py-2"
              />
              <button
                type="button"
                onClick={() => {
                  addAcademicSession(newSess);
                  setNewSess('');
                }}
                className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white cursor-pointer"
              >
                Add Session
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-teal-200 bg-white p-6 shadow-xs space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cloud className="h-4 w-4 text-teal-600" />
                <h2 className="font-display text-base font-bold text-slate-800">
                  Cloud Database (Firestore)
                </h2>
              </div>
              {cloudAuthorized && (
                <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  Connected
                </span>
              )}
            </div>

            {cloudAuthorized ? (
              <div className="space-y-3">
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 space-y-1">
                  <p className="text-slate-700">
                    Signed in as <strong>{firebaseUser?.email}</strong>
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">
                    UID: {firebaseUser?.uid}
                  </p>
                  {lastCloudSyncAt && (
                    <p className="text-[11px] text-slate-400">
                      Last synced: {new Date(lastCloudSyncAt).toLocaleTimeString()}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyCloud || cloudSyncing}
                    onClick={async () => {
                      setBusyCloud(true);
                      await refreshFromServer();
                      setBusyCloud(false);
                      showToast('Cloud Database refreshed');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#20C997] px-3.5 py-2 font-semibold text-white hover:bg-[#17b083] disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${busyCloud || cloudSyncing ? 'animate-spin' : ''}`} />
                    {cloudSyncing ? 'Syncing...' : 'Sync from Cloud'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void disconnectCloudDatabase()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Disconnect Google
                  </button>
                </div>

                <div className="border-t border-slate-100 pt-3 space-y-2">
                  <p className="flex items-center gap-1.5 font-semibold text-slate-700">
                    <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
                    Authorized Co-Administrators ({admins.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={newAdminUid}
                      onChange={(e) => setNewAdminUid(e.target.value)}
                      placeholder="Google Firebase UID"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-[11px]"
                    />
                    <input
                      type="email"
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      placeholder="Google Email"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5"
                    />
                    <div className="flex gap-1.5">
                      <input
                        value={newAdminLabel}
                        onChange={(e) => setNewAdminLabel(e.target.value)}
                        placeholder="Label (e.g. VP)"
                        className="flex-1 min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!newAdminUid.trim() || !newAdminEmail.trim()) return;
                          await addAuthorizedAdmin(
                            newAdminUid.trim(),
                            newAdminEmail.trim(),
                            newAdminLabel.trim() || 'Co-Admin'
                          );
                          setNewAdminUid('');
                          setNewAdminEmail('');
                          setNewAdminLabel('');
                          setAdmins(await listAuthorizedAdmins());
                          showToast('Co-administrator added to Cloud Database');
                        }}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                  {admins.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {admins.map((adm) => (
                        <div
                          key={adm.uid}
                          className="flex items-center justify-between gap-2 rounded border border-slate-100 bg-slate-50 px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-800">{adm.label}</span> ·{' '}
                            <span className="text-slate-600">{adm.email}</span>
                            <p className="font-mono text-[10px] text-slate-400 truncate">
                              {adm.uid}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await removeAuthorizedAdmin(adm.uid);
                              setAdmins(await listAuthorizedAdmins());
                              showToast('Co-administrator removed', 'info');
                            }}
                            className="text-rose-500 hover:underline cursor-pointer shrink-0"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-slate-500">
                  Connect your Google account to automatically save all students, staff, classes, scores, and generated results in Cloud Firestore without manual JSON exports.
                </p>
                {cloudError && (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                    {cloudError}
                  </p>
                )}
                <button
                  type="button"
                  disabled={busyCloud}
                  onClick={async () => {
                    setBusyCloud(true);
                    await connectCloudDatabase();
                    setBusyCloud(false);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <Cloud className="h-4 w-4 text-[#2DD4BF]" />
                  {busyCloud ? 'Connecting...' : 'Connect Cloud Database (Google Sign-In)'}
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-3 text-xs">
            <h2 className="font-display text-base font-bold text-slate-800">
              Optional Offline Backup &amp; Recovery
            </h2>
            <p className="text-slate-500">
              Optionally download an offline JSON archive or restore a previously saved backup file into the database.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#52C4A9] px-4 py-2 font-semibold text-white cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON Backup
              </button>
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                Import JSON Backup
                <input
                  type="file"
                  accept="application/json"
                  onChange={handleImportBackup}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={resetDemoData}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear All Data
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* 6. POSTS, SMS & CBT FEATURE PAGES */
export const PostsPage: React.FC = () => {
  const { db, session, addPost, likePost, deletePost } = usePortal();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<'All' | 'Parents' | 'Staff'>('All');

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    addPost({
      title: title.trim(),
      body: body.trim(),
      audience,
      author: session?.displayName || 'Administrator',
    });
    setTitle('');
    setBody('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">School Posts & Notices</h1>
        <p className="mt-0.5 text-xs text-slate-500">Engage and inform parents, staff, and the school community.</p>
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <form
          onSubmit={handlePublish}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs"
        >
          <h2 className="font-display text-sm font-bold text-slate-800">Create New Post</h2>
          <input
            required
            placeholder="Announcement Headline"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as 'All' | 'Parents' | 'Staff')}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          >
            <option value="All">Audience: All</option>
            <option value="Parents">Audience: Parents</option>
            <option value="Staff">Audience: Staff</option>
          </select>
          <textarea
            required
            rows={4}
            placeholder="Write message..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-[#20C997] py-2 font-semibold text-white cursor-pointer"
          >
            Publish Post
          </button>
        </form>

        <div className="lg:col-span-2 space-y-3">
          {db.posts.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
              No school posts or notices published yet.
            </div>
          ) : (
            db.posts.map((post) => (
              <div key={post.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-800">{post.title}</h3>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {post.author} · {post.audience} · {new Date(post.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deletePost(post.id)}
                    className="text-xs text-rose-500 hover:underline cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{post.body}</p>
                <button
                  type="button"
                  onClick={() => likePost(post.id)}
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 cursor-pointer"
                >
                  <Heart className="h-3.5 w-3.5" />
                  {post.likes}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export const SmsPage: React.FC = () => {
  const { db, session, sendSms, addSmsUnits, showToast } = usePortal();
  const isAdmin = session?.role === 'admin';
  const [group, setGroup] = useState('All Parents');
  const [message, setMessage] = useState('');
  const [topUpAmount, setTopUpAmount] = useState(250);

  const recipientPhones = (() => {
    if (group === 'All Parents') {
      return db.parents.map((p) => p.phone).filter(Boolean);
    }
    if (group === 'All Staff') {
      return db.staff.map((s) => s.phone).filter(Boolean);
    }
    const parentIds = new Set(
      db.students
        .filter((s) => s.classId === group && s.parentId)
        .map((s) => s.parentId as string)
    );
    return db.parents
      .filter((p) => parentIds.has(p.id))
      .map((p) => p.phone)
      .filter(Boolean);
  })();

  const targetCount =
    group === 'All Parents'
      ? Math.max(1, db.parents.length)
      : group === 'All Staff'
        ? Math.max(1, db.staff.length)
        : Math.max(1, db.students.filter((s) => s.classId === group).length);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    const label =
      group === 'All Parents' || group === 'All Staff'
        ? group
        : `${db.classes.find((c) => c.id === group)?.name || 'Class'} Parents`;
    if (sendSms(label, targetCount, message.trim())) {
      setMessage('');
    }
  };

  const handleCopyNumbers = () => {
    if (recipientPhones.length === 0) {
      showToast('No phone numbers found in this recipient group', 'error');
      return;
    }
    navigator.clipboard?.writeText(recipientPhones.join(', '));
    showToast(`Copied ${recipientPhones.length} recipient phone number(s)`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-800">SMS Broadcast</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Compose broadcasts, copy recipient phone lists, and track delivery logs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 tabular-nums">
            Available Balance: <strong className="text-teal-600">{db.smsUnits} Units</strong>
          </div>
          {isAdmin && (
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs">
              <input
                type="number"
                min={10}
                max={10000}
                value={topUpAmount}
                onChange={(e) => setTopUpAmount(Number(e.target.value) || 0)}
                className="w-20 rounded border border-slate-200 px-2 py-1 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => addSmsUnits(topUpAmount)}
                className="rounded bg-slate-900 px-3 py-1 font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                + Add Units
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <form
          onSubmit={handleSend}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4 text-xs"
        >
          <h2 className="font-display text-sm font-bold text-slate-800">Compose SMS</h2>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Recipient Group</label>
            <select
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            >
              <option value="All Parents">All Parents ({db.parents.length})</option>
              <option value="All Staff">All Staff ({db.staff.length})</option>
              {db.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} Parents ({db.students.filter((s) => s.classId === c.id).length})
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-500">
              {recipientPhones.length} phone number(s) available in selected group.
            </p>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Message</label>
            <textarea
              rows={4}
              required
              maxLength={320}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Dear Parent, results for this term are now ready..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
            <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
              {message.length}/320 characters · Est. cost: {targetCount} unit(s)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#20C997] px-5 py-2 font-semibold text-white hover:bg-[#17b083] cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              Log & Send SMS
            </button>
            <button
              type="button"
              onClick={handleCopyNumbers}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Copy Recipient Numbers
            </button>
          </div>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
          <h2 className="font-display text-sm font-bold text-slate-800">Delivery Log</h2>
          <div className="space-y-2.5 max-h-80 overflow-y-auto text-xs">
            {db.smsLogs.length === 0 ? (
              <p className="py-10 text-center text-slate-400">No SMS broadcasts sent yet.</p>
            ) : (
              db.smsLogs.map((log) => (
                <div key={log.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <div className="flex justify-between font-semibold text-slate-800">
                    <span>{log.recipientGroup}</span>
                    <span className="font-mono text-teal-700 tabular-nums">
                      -{log.unitsUsed} units
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{log.message}</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {new Date(log.sentAt).toLocaleString()}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface DraftQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
}

const makeBlankQuestion = (): DraftQuestion => ({
  id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  prompt: '',
  options: ['', '', '', ''],
  correctIndex: 0,
});

export const CbtPage: React.FC = () => {
  const { db, session, currentStaff, saveCbtAssessment, deleteCbtAssessment, showToast } = usePortal();
  const isAdmin = session?.role === 'admin';

  const availableClasses = useMemo(() => {
    if (isAdmin) return db.classes;
    if (!currentStaff) return [];
    return db.classes.filter(
      (c) =>
        db.classTeacherAllocations.some((ct) => ct.classId === c.id && ct.staffId === currentStaff.id) ||
        db.subjectAllocations.some((sa) => sa.classId === c.id && sa.staffId === currentStaff.id)
    );
  }, [db.classes, db.classTeacherAllocations, db.subjectAllocations, isAdmin, currentStaff]);

  const [title, setTitle] = useState('');
  const [classId, setClassId] = useState(availableClasses[0]?.id || db.classes[0]?.id || '');

  const cls = db.classes.find((c) => c.id === classId);

  const availableSubjects = useMemo(() => {
    if (!cls) return [];
    const classSubs = cls.subjectIds
      .map((id) => db.subjects.find((s) => s.id === id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
    if (isAdmin) return classSubs;
    if (!currentStaff) return [];
    const isClassTeacher = db.classTeacherAllocations.some(
      (ct) => ct.classId === classId && ct.staffId === currentStaff.id
    );
    if (isClassTeacher) return classSubs;
    return classSubs.filter((s) =>
      db.subjectAllocations.some(
        (sa) => sa.classId === classId && sa.subjectId === s.id && sa.staffId === currentStaff.id
      )
    );
  }, [cls, classId, db.subjects, db.classTeacherAllocations, db.subjectAllocations, isAdmin, currentStaff]);

  const [subjectId, setSubjectId] = useState(availableSubjects[0]?.id || '');
  const [duration, setDuration] = useState(30);
  const [questions, setQuestions] = useState<DraftQuestion[]>([makeBlankQuestion()]);
  const [previewTest, setPreviewTest] = useState<CbtAssessment | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submittedScore, setSubmittedScore] = useState<number | null>(null);

  const selectedClassId = availableClasses.some((c) => c.id === classId)
    ? classId
    : availableClasses[0]?.id || '';
  const selectedSubjectId = availableSubjects.some((s) => s.id === subjectId)
    ? subjectId
    : availableSubjects[0]?.id || '';

  const visibleCbtAssessments = useMemo(() => {
    if (isAdmin) return db.cbtAssessments;
    return db.cbtAssessments.filter((cbt) =>
      availableClasses.some((c) => c.id === cbt.classId)
    );
  }, [db.cbtAssessments, availableClasses, isAdmin]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !selectedClassId || !selectedSubjectId) return;
    const validQuestions = questions
      .map((q) => ({
        ...q,
        prompt: q.prompt.trim(),
        options: q.options.map((o) => o.trim()),
      }))
      .filter((q) => q.prompt.length > 0 && q.options.every((o) => o.length > 0));

    if (validQuestions.length === 0) {
      showToast('Please enter at least one complete question with 4 options.', 'error');
      return;
    }

    saveCbtAssessment({
      id: `cbt-${Date.now()}`,
      title: title.trim(),
      classId: selectedClassId,
      subjectId: selectedSubjectId,
      durationMinutes: duration,
      status: 'Published',
      questions: validQuestions,
    });
    setTitle('');
    setQuestions([makeBlankQuestion()]);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">Online CBT Assessments</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Author multi-question Computer-Based Tests and run live exam previews.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs"
        >
          <h2 className="font-display text-sm font-bold text-slate-800">Create CBT Assessment</h2>
          <input
            required
            placeholder="Assessment Title (e.g. 1st Term Mathematics CBT)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={selectedClassId}
              onChange={(e) => {
                setClassId(e.target.value);
                const newCls = db.classes.find((c) => c.id === e.target.value);
                const firstSub = newCls?.subjectIds[0] || '';
                setSubjectId(firstSub);
              }}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            >
              {availableClasses.length === 0 ? (
                <option value="">No classes available</option>
              ) : (
                availableClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))
              )}
            </select>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            >
              {availableSubjects.length === 0 ? (
                <option value="">No subjects available</option>
              ) : (
                availableSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Duration (Minutes)</label>
            <input
              type="number"
              min={5}
              max={180}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value) || 30)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-700">
                Questions ({questions.length})
              </span>
              <button
                type="button"
                onClick={() => setQuestions((prev) => [...prev, makeBlankQuestion()])}
                className="inline-flex items-center gap-1 rounded border border-teal-500 px-2.5 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-50 cursor-pointer"
              >
                <Plus className="h-3 w-3" /> Add Question
              </button>
            </div>

            <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
              {questions.map((q, qIdx) => (
                <div
                  key={q.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700">Question {qIdx + 1}</span>
                    {questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setQuestions((prev) => prev.filter((item) => item.id !== q.id))
                        }
                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <input
                    required
                    placeholder="Enter question prompt..."
                    value={q.prompt}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item) =>
                          item.id === q.id ? { ...item, prompt: e.target.value } : item
                        )
                      )
                    }
                    className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['A', 'B', 'C', 'D'] as const).map((letter, optIdx) => (
                      <input
                        key={letter}
                        required
                        placeholder={`Option ${letter}`}
                        value={q.options[optIdx]}
                        onChange={(e) =>
                          setQuestions((prev) =>
                            prev.map((item) => {
                              if (item.id !== q.id) return item;
                              const nextOpts = [...item.options] as [
                                string,
                                string,
                                string,
                                string,
                              ];
                              nextOpts[optIdx] = e.target.value;
                              return { ...item, options: nextOpts };
                            })
                          )
                        }
                        className="rounded border border-slate-200 bg-white px-2 py-1"
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-600">Correct Answer:</span>
                    <select
                      value={q.correctIndex}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((item) =>
                            item.id === q.id
                              ? { ...item, correctIndex: Number(e.target.value) }
                              : item
                          )
                        )
                      }
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold"
                    >
                      <option value={0}>Option A</option>
                      <option value={1}>Option B</option>
                      <option value={2}>Option C</option>
                      <option value={3}>Option D</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={!selectedClassId || !selectedSubjectId}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#20C997] py-2 font-semibold text-white disabled:opacity-40 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Save & Publish CBT Exam
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          {visibleCbtAssessments.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
              No CBT assessments created yet. Add classes and subjects first, then build an exam on the left.
            </div>
          ) : (
            visibleCbtAssessments.map((cbt) => {
              const cls = db.classes.find((c) => c.id === cbt.classId);
              const sub = db.subjects.find((s) => s.id === cbt.subjectId);
              return (
                <div
                  key={cbt.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-800">{cbt.title}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {cls?.name} · {sub?.name} · {cbt.durationMinutes} mins ·{' '}
                      {cbt.questions.length} question(s)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewTest(cbt);
                        setAnswers({});
                        setSubmittedScore(null);
                      }}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      Take / Preview Exam
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (previewTest?.id === cbt.id) setPreviewTest(null);
                        deleteCbtAssessment(cbt.id);
                      }}
                      title="Delete CBT exam"
                      className="rounded-lg bg-rose-50 p-2 text-rose-600 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}

          {previewTest && (
            <div className="rounded-xl border border-teal-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-display text-base font-bold text-slate-800">
                  CBT Session: {previewTest.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setPreviewTest(null)}
                  className="text-xs text-slate-500 hover:underline cursor-pointer"
                >
                  Close
                </button>
              </div>
              {previewTest.questions.map((q, idx) => (
                <div key={q.id} className="space-y-2 text-xs">
                  <p className="font-semibold text-slate-800">
                    {idx + 1}. {q.prompt}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, oi) => (
                      <label
                        key={oi}
                        className={`flex items-center gap-2 rounded-lg border p-2.5 cursor-pointer ${
                          answers[q.id] === oi
                            ? 'border-teal-500 bg-teal-50 font-semibold'
                            : 'border-slate-200'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={answers[q.id] === oi}
                          onChange={() => setAnswers((p) => ({ ...p, [q.id]: oi }))}
                        />
                        {opt}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between pt-2">
                {submittedScore !== null ? (
                  <p className="font-display text-sm font-bold text-emerald-600 tabular-nums">
                    Score: {submittedScore} / {previewTest.questions.length} (
                    {Math.round((submittedScore / previewTest.questions.length) * 100)}%)
                  </p>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => {
                    let score = 0;
                    previewTest.questions.forEach((q) => {
                      if (answers[q.id] === q.correctIndex) score++;
                    });
                    setSubmittedScore(score);
                  }}
                  className="rounded-lg bg-[#20C997] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Submit CBT Test
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
