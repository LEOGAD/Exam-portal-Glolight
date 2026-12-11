import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  User,
  Users,
} from 'lucide-react';
import { DEFAULT_SPECIAL_GRADE_RULES } from '../../../data/seedData';
import { usePortal } from '../../../context/PortalContext';
import {
  ClassGroup,
  GradeRule,
  OfficialBehaviourTraits,
  ScoreComponentConfig,
  SchoolClass,
} from '../../../types/portal';
import {
  computeClassResults,
  DEFAULT_CLASS_TEACHER_REMARK_BRACKETS,
  getSpecialGradeRules,
  getStudentFullName,
  isClassResultGenerated,
  makeSheetKey,
  makeStudentTermKey,
  resolveClassTeacherRemark,
  resolveHeadTeacherRemark,
} from '../../../utils/examEngine';
import { readResizedImageDataUrl } from '../../../utils/portalSync';

type GradeTab = ClassGroup | 'SPECIAL';

/* 1. GRADE SETTING PAGE */
export const GradeSettingPage: React.FC = () => {
  const { db, updateGradeSettings, updateSpecialGradeSettings, setActivePage } = usePortal();
  const [group, setGroup] = useState<GradeTab>('PRIMARY');
  const [rules, setRules] = useState<GradeRule[]>(db.gradeSettings.PRIMARY);

  const generatedClassesInGroup = useMemo(
    () =>
      group === 'SPECIAL'
        ? db.classes.filter(
            (c) =>
              isClassResultGenerated(
                db,
                db.schoolInfo.activeSession,
                db.schoolInfo.activeTerm,
                c.id
              ) &&
              db.students.some(
                (s) => s.classId === c.id && s.mode === 'Active' && Boolean(s.isSpecialStudent)
              )
          )
        : db.classes.filter(
            (c) =>
              c.group === group &&
              isClassResultGenerated(
                db,
                db.schoolInfo.activeSession,
                db.schoolInfo.activeTerm,
                c.id
              )
          ),
    [db, group]
  );
  const isGroupLocked = generatedClassesInGroup.length > 0;

  const handleGroupChange = (g: GradeTab) => {
    setGroup(g);
    setRules(g === 'SPECIAL' ? getSpecialGradeRules(db) : db.gradeSettings[g]);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">Grade Setting</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Configure grading scales, remarks, and GPA points per class group and for Special Students.
        </p>
      </div>

      {isGroupLocked && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Grading Scale Locked for {group === 'SPECIAL' ? 'SPECIAL STUDENTS' : group} (
                {db.schoolInfo.activeSession} {db.schoolInfo.activeTerm})
              </p>
              <p className="text-amber-800 mt-0.5">
                Generated class(es): {generatedClassesInGroup.map((c) => c.name).join(', ')}. Re-open (ungenerate) those results first to modify this grade scale.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('generate-result')}
            className="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 cursor-pointer shrink-0"
          >
            Re-Open on Generate Result
          </button>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 text-xs">
            {(['NURSERY', 'PRIMARY', 'JUNIOR', 'SENIOR', 'SECONDARY', 'SPECIAL'] as GradeTab[]).map(
              (g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => handleGroupChange(g)}
                  className={`rounded-md px-4 py-1.5 font-semibold cursor-pointer ${
                    group === g
                      ? g === 'SPECIAL'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-white text-slate-900 shadow-xs'
                      : g === 'SPECIAL'
                        ? 'text-indigo-700 hover:bg-indigo-50'
                        : 'text-slate-600'
                  }`}
                >
                  {g === 'SPECIAL' ? 'SPECIAL STUDENTS' : g}
                </button>
              )
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {group === 'SPECIAL' && (
              <button
                type="button"
                disabled={isGroupLocked}
                onClick={() => setRules(DEFAULT_SPECIAL_GRADE_RULES.map((r) => ({ ...r })))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Defaults
              </button>
            )}
            <button
              type="button"
              disabled={isGroupLocked}
              onClick={() =>
                setRules((prev) => [
                  ...prev,
                  {
                    id: `g-${Date.now()}`,
                    min: 0,
                    max: 0,
                    grade: group === 'SPECIAL' ? 'S' : 'P',
                    remark: 'PASS',
                    point: 1.0,
                  },
                ])
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Grade Row
            </button>
            <button
              type="button"
              disabled={isGroupLocked}
              onClick={() =>
                group === 'SPECIAL'
                  ? updateSpecialGradeSettings(rules)
                  : updateGradeSettings(group, rules)
              }
              className="rounded-lg bg-[#20C997] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#17b083] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              Save Grade Scale
            </button>
          </div>
        </div>

        {group === 'SPECIAL' && (
          <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-950">
            <strong>Special Grading Scale:</strong> Automatically applies to every student highlighted as a Special Student across all classes. Special Students also have class and sub-class positioning omitted from their results.
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs tabular-nums">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-2.5 px-3">Min Score</th>
                <th className="py-2.5 px-3">Max Score</th>
                <th className="py-2.5 px-3">Grade</th>
                <th className="py-2.5 px-3">Remark</th>
                <th className="py-2.5 px-3">Point</th>
                <th className="py-2.5 px-3 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rules.map((r, idx) => (
                <tr key={r.id}>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      disabled={isGroupLocked}
                      value={r.min}
                      onChange={(e) => {
                        const next = [...rules];
                        next[idx] = { ...r, min: Number(e.target.value) };
                        setRules(next);
                      }}
                      className="w-20 rounded border border-slate-200 px-2 py-1 disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      disabled={isGroupLocked}
                      value={r.max}
                      onChange={(e) => {
                        const next = [...rules];
                        next[idx] = { ...r, max: Number(e.target.value) };
                        setRules(next);
                      }}
                      className="w-20 rounded border border-slate-200 px-2 py-1 disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      disabled={isGroupLocked}
                      value={r.grade}
                      onChange={(e) => {
                        const next = [...rules];
                        next[idx] = { ...r, grade: e.target.value.toUpperCase() };
                        setRules(next);
                      }}
                      className="w-20 rounded border border-slate-200 px-2 py-1 font-bold disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      disabled={isGroupLocked}
                      value={r.remark}
                      onChange={(e) => {
                        const next = [...rules];
                        next[idx] = { ...r, remark: e.target.value };
                        setRules(next);
                      }}
                      className="w-44 rounded border border-slate-200 px-2 py-1 disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      step="0.5"
                      disabled={isGroupLocked}
                      value={r.point}
                      onChange={(e) => {
                        const next = [...rules];
                        next[idx] = { ...r, point: Number(e.target.value) };
                        setRules(next);
                      }}
                      className="w-20 rounded border border-slate-200 px-2 py-1 disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </td>
                  <td className="py-2 px-3 text-right">
                    <button
                      type="button"
                      disabled={isGroupLocked}
                      onClick={() => setRules(rules.filter((x) => x.id !== r.id))}
                      className="inline-flex rounded bg-rose-500 p-1.5 text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* 2. SCORE SETTING PAGE */
export const ScoreSettingPage: React.FC = () => {
  const { db, updateScoreSettings, showToast, setActivePage } = usePortal();
  const [group, setGroup] = useState<ClassGroup>('PRIMARY');
  const [components, setComponents] = useState<ScoreComponentConfig[]>(
    db.scoreSettings.PRIMARY
  );

  const generatedClassesInGroup = useMemo(
    () =>
      db.classes.filter(
        (c) =>
          c.group === group &&
          isClassResultGenerated(
            db,
            db.schoolInfo.activeSession,
            db.schoolInfo.activeTerm,
            c.id
          )
      ),
    [db, group]
  );
  const isGroupLocked = generatedClassesInGroup.length > 0;

  const handleGroupChange = (g: ClassGroup) => {
    setGroup(g);
    setComponents(db.scoreSettings[g]);
  };

  const totalMax = components.filter((c) => c.enabled).reduce((sum, c) => sum + c.max, 0);

  const handleSave = () => {
    if (isGroupLocked) return;
    if (totalMax !== 100) {
      showToast(`Enabled score components must sum to 100 (currently ${totalMax})`, 'error');
      return;
    }
    updateScoreSettings(group, components);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">Score Setting</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Configure CA and Examination maximum score weights (must equal 100%).
        </p>
      </div>

      {isGroupLocked && (
        <div className="flex flex-wrap items-center justify-between gap-3 max-w-2xl rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Score Components Locked for {group} ({db.schoolInfo.activeSession} {db.schoolInfo.activeTerm})
              </p>
              <p className="text-amber-800 mt-0.5">
                Generated class(es): {generatedClassesInGroup.map((c) => c.name).join(', ')}. Re-open (ungenerate) those results first to edit score weights.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('generate-result')}
            className="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 cursor-pointer shrink-0"
          >
            Re-Open on Generate Result
          </button>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-5 max-w-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 text-xs">
            {(['NURSERY', 'PRIMARY', 'JUNIOR', 'SENIOR', 'SECONDARY'] as ClassGroup[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => handleGroupChange(g)}
                className={`rounded-md px-4 py-1.5 font-semibold cursor-pointer ${
                  group === g ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
          <span
            className={`font-mono text-xs font-bold tabular-nums ${
              totalMax === 100 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            Total: {totalMax} / 100
          </span>
        </div>

        <div className="space-y-3 text-xs">
          {components.map((comp, idx) => (
            <div
              key={comp.key}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3.5"
            >
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isGroupLocked}
                  checked={comp.enabled}
                  onChange={(e) => {
                    const next = [...components];
                    next[idx] = { ...comp, enabled: e.target.checked };
                    setComponents(next);
                  }}
                  className="h-4 w-4 text-teal-600 disabled:opacity-50"
                />
                <input
                  disabled={isGroupLocked}
                  value={comp.label}
                  onChange={(e) => {
                    const next = [...components];
                    next[idx] = { ...comp, label: e.target.value };
                    setComponents(next);
                  }}
                  className="rounded border border-slate-200 px-2.5 py-1 text-xs font-semibold disabled:bg-slate-100 disabled:text-slate-500"
                />
              </label>

              <div className="flex items-center gap-2">
                <span className="text-slate-500">Max Mark:</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={isGroupLocked}
                  value={comp.max}
                  onChange={(e) => {
                    const next = [...components];
                    next[idx] = { ...comp, max: Number(e.target.value) || 0 };
                    setComponents(next);
                  }}
                  className="w-20 rounded border border-slate-200 px-2.5 py-1 text-center font-mono font-bold tabular-nums disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          disabled={isGroupLocked}
          onClick={handleSave}
          className="rounded-lg bg-[#20C997] px-5 py-2 text-xs font-semibold text-white hover:bg-[#17b083] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          Save Score Components
        </button>
      </div>
    </div>
  );
};

/* 3. STAFF SETTING PAGE */
export const StaffSettingPage: React.FC = () => {
  const { db, updateStaffSettings } = usePortal();
  const [settings, setSettings] = useState(db.staffSettings);

  const toggle = (key: keyof typeof settings) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const rows: { key: keyof typeof settings; label: string; desc: string }[] = [
    {
      key: 'allowStaffEditSubmittedScores',
      label: 'Allow Staff to Edit Already Submitted Scores',
      desc: 'When enabled, teachers can modify scores even after clicking Submit Scores.',
    },
    {
      key: 'allowStaffViewBroadsheet',
      label: 'Allow Staff to View Class Broadsheet',
      desc: 'Grants staff members read/print access to the Broadsheet module.',
    },
    {
      key: 'allowStaffGenerateClassPreview',
      label: 'Allow Staff to Preview Generate Result Table',
      desc: 'Lets staff see class completion readiness before Admin publishes.',
    },
    {
      key: 'allowStaffInputBehaviour',
      label: 'Allow Staff to Input Behaviour & Attendance',
      desc: 'Class teachers can score affective/psychomotor traits and attendance.',
    },
    {
      key: 'allowStaffInputRemarks',
      label: 'Allow Staff to Input Class Teacher Remarks',
      desc: 'Class teachers can compose termly comments for their students.',
    },
    {
      key: 'scoreEntryLocked',
      label: 'Lock All Staff Score Entry Globally',
      desc: 'Freezes all staff score entry across the portal during result auditing.',
    },
    {
      key: 'requireAdminApprovalToPublish',
      label: 'Require Admin Approval Before Publishing',
      desc: 'Ensures only Administrator can finalize and mark results Ready.',
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">Staff Setting</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Control staff permissions for score entry, editing, broadsheets, and remarks.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-3 max-w-3xl">
        {rows.map((r) => (
          <label
            key={r.key}
            className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 p-4 hover:bg-slate-50 cursor-pointer"
          >
            <div>
              <p className="text-xs font-bold text-slate-800">{r.label}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">{r.desc}</p>
            </div>
            <input
              type="checkbox"
              checked={settings[r.key]}
              onChange={() => toggle(r.key)}
              className="h-4 w-4 text-teal-600 shrink-0"
            />
          </label>
        ))}

        <div className="pt-2">
          <button
            type="button"
            onClick={() => updateStaffSettings(settings)}
            className="rounded-lg bg-[#20C997] px-5 py-2 text-xs font-semibold text-white hover:bg-[#17b083] cursor-pointer"
          >
            Save Staff Portal Permissions
          </button>
        </div>
      </div>
    </div>
  );
};

/* 4. SCHOOL HEAD SETTING PAGE */
export const SchoolHeadSettingPage: React.FC = () => {
  const { db, updateHeadSettings, updateSchoolInfo } = usePortal();
  const [form, setForm] = useState({
    ...db.headSettings,
    nurseryHead: db.headSettings.nurseryHead || { headName: '', headTitle: 'Head of Nursery', signatureText: '' },
    primaryHead: db.headSettings.primaryHead || { headName: '', headTitle: 'Head Teacher (Primary)', signatureText: '' },
    secondaryHead: db.headSettings.secondaryHead || { headName: '', headTitle: 'Principal (Secondary)', signatureText: '' },
    autoGenerateClassTeacherRemark: db.headSettings.autoGenerateClassTeacherRemark ?? true,
    classTeacherRemarkBrackets:
      db.headSettings.classTeacherRemarkBrackets &&
      db.headSettings.classTeacherRemarkBrackets.length > 0
        ? db.headSettings.classTeacherRemarkBrackets
        : DEFAULT_CLASS_TEACHER_REMARK_BRACKETS,
  });

  const handleStampUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readResizedImageDataUrl(file, 240, 'image/jpeg', 16_000);
    if (dataUrl) updateSchoolInfo({ stampUrl: dataUrl });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readResizedImageDataUrl(file, 220, 'image/png', 16_000);
    if (dataUrl) updateSchoolInfo({ logoUrl: dataUrl });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">School Head Setting</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Configure distinct Head Teachers / Principals for Nursery & Below, Basic 1 to Basic 5, and JSS1 to SS3, along with school logo, stamp, and remarks.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-6 max-w-3xl text-xs">
        {/* Nursery Head */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-3">
          <p className="font-bold text-slate-800 uppercase tracking-wide text-teal-700">1. Nursery &amp; Below Head Teacher</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Head Name</label>
              <input
                value={form.nurseryHead.headName}
                onChange={(e) => setForm({ ...form, nurseryHead: { ...form.nurseryHead, headName: e.target.value } })}
                placeholder="e.g. Mrs. Jane Doe"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Official Title</label>
              <input
                value={form.nurseryHead.headTitle}
                onChange={(e) => setForm({ ...form, nurseryHead: { ...form.nurseryHead, headTitle: e.target.value } })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Signature Text</label>
              <input
                value={form.nurseryHead.signatureText}
                onChange={(e) => setForm({ ...form, nurseryHead: { ...form.nurseryHead, signatureText: e.target.value } })}
                placeholder="e.g. J. Doe"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm italic"
              />
            </div>
          </div>
        </div>

        {/* Primary Head */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-3">
          <p className="font-bold text-slate-800 uppercase tracking-wide text-teal-700">2. Basic 1 to Basic 5 Head Teacher</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Head Name</label>
              <input
                value={form.primaryHead.headName}
                onChange={(e) => setForm({ ...form, primaryHead: { ...form.primaryHead, headName: e.target.value } })}
                placeholder="e.g. Mr. John Smith"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Official Title</label>
              <input
                value={form.primaryHead.headTitle}
                onChange={(e) => setForm({ ...form, primaryHead: { ...form.primaryHead, headTitle: e.target.value } })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Signature Text</label>
              <input
                value={form.primaryHead.signatureText}
                onChange={(e) => setForm({ ...form, primaryHead: { ...form.primaryHead, signatureText: e.target.value } })}
                placeholder="e.g. J. Smith"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm italic"
              />
            </div>
          </div>
        </div>

        {/* Secondary Head */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-3">
          <p className="font-bold text-slate-800 uppercase tracking-wide text-teal-700">3. JSS1 to SS3 Principal / Head Teacher</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Head Name</label>
              <input
                value={form.secondaryHead.headName}
                onChange={(e) => setForm({ ...form, secondaryHead: { ...form.secondaryHead, headName: e.target.value } })}
                placeholder="e.g. Dr. Robert Brown"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Official Title</label>
              <input
                value={form.secondaryHead.headTitle}
                onChange={(e) => setForm({ ...form, secondaryHead: { ...form.secondaryHead, headTitle: e.target.value } })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Signature Text</label>
              <input
                value={form.secondaryHead.signatureText}
                onChange={(e) => setForm({ ...form, secondaryHead: { ...form.secondaryHead, signatureText: e.target.value } })}
                placeholder="e.g. R. Brown"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm italic"
              />
            </div>
          </div>
        </div>

        <div className="pt-2">
          <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.autoGenerateHeadRemark}
              onChange={(e) =>
                setForm({ ...form, autoGenerateHeadRemark: e.target.checked })
              }
              className="h-4 w-4 text-teal-600"
            />
            Auto-assign Head Remark by Average Bracket
          </label>
        </div>

        {/* School Logo & School Stamp with Signature Uploads */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold text-slate-800">School Logo / Crest</p>
                <p className="text-[11px] text-slate-500">
                  Shown on Report Sheets, Login Page, and Dashboard.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 font-semibold text-white hover:bg-slate-900 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  {db.schoolInfo.logoUrl ? 'Change Logo' : 'Upload Logo'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
                {db.schoolInfo.logoUrl && (
                  <button
                    type="button"
                    onClick={() => updateSchoolInfo({ logoUrl: '' })}
                    className="rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
            {db.schoolInfo.logoUrl && (
              <div className="flex items-center justify-center rounded-lg border border-slate-200 bg-white p-3">
                <img
                  src={db.schoolInfo.logoUrl}
                  alt="School Logo Preview"
                  className="h-20 w-20 object-contain"
                />
              </div>
            )}
          </div>

          <div className="rounded-lg border border-teal-200 bg-teal-50/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold text-slate-800">
                  Official School Stamp with Signature
                </p>
                <p className="text-[11px] text-slate-500">
                  Appears at the bottom of every Result Sheet.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 font-semibold text-white hover:bg-teal-700 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  {db.schoolInfo.stampUrl ? 'Replace Stamp' : 'Upload Stamp + Sign'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleStampUpload}
                    className="hidden"
                  />
                </label>
                {db.schoolInfo.stampUrl && (
                  <button
                    type="button"
                    onClick={() => updateSchoolInfo({ stampUrl: '' })}
                    className="rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            {db.schoolInfo.stampUrl && (
              <div className="flex items-center justify-center rounded-lg border border-slate-200 bg-white p-3">
                <img
                  src={db.schoolInfo.stampUrl}
                  alt="School Stamp with Signature Preview"
                  className="h-20 max-w-[180px] object-contain"
                />
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <p className="font-bold text-slate-800">Head Teacher Automatic Remark Brackets</p>
          {form.remarkBrackets.map((b, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center tabular-nums">
              <input
                type="number"
                value={b.minAvg}
                onChange={(e) => {
                  const next = [...form.remarkBrackets];
                  next[idx] = { ...b, minAvg: Number(e.target.value) };
                  setForm({ ...form, remarkBrackets: next });
                }}
                className="col-span-2 rounded border border-slate-200 px-2 py-1.5 text-center"
              />
              <input
                type="number"
                value={b.maxAvg}
                onChange={(e) => {
                  const next = [...form.remarkBrackets];
                  next[idx] = { ...b, maxAvg: Number(e.target.value) };
                  setForm({ ...form, remarkBrackets: next });
                }}
                className="col-span-2 rounded border border-slate-200 px-2 py-1.5 text-center"
              />
              <input
                value={b.remark}
                onChange={(e) => {
                  const next = [...form.remarkBrackets];
                  next[idx] = { ...b, remark: e.target.value };
                  setForm({ ...form, remarkBrackets: next });
                }}
                className="col-span-8 rounded border border-slate-200 px-3 py-1.5"
              />
            </div>
          ))}
        </div>

        <div className="space-y-3 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoGenerateClassTeacherRemark}
                onChange={(e) =>
                  setForm({ ...form, autoGenerateClassTeacherRemark: e.target.checked })
                }
                className="h-4 w-4 text-teal-600"
              />
              Auto-assign Class Teacher Remark by Average Bracket
            </label>
            <button
              type="button"
              onClick={() =>
                setForm({
                  ...form,
                  classTeacherRemarkBrackets: DEFAULT_CLASS_TEACHER_REMARK_BRACKETS,
                })
              }
              className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Reset Class Teacher Defaults
            </button>
          </div>
          <p className="font-bold text-slate-800">Class Teacher Automatic Remark Brackets</p>
          {form.classTeacherRemarkBrackets.map((b, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center tabular-nums">
              <input
                type="number"
                value={b.minAvg}
                onChange={(e) => {
                  const next = [...form.classTeacherRemarkBrackets];
                  next[idx] = { ...b, minAvg: Number(e.target.value) };
                  setForm({ ...form, classTeacherRemarkBrackets: next });
                }}
                className="col-span-2 rounded border border-slate-200 px-2 py-1.5 text-center"
              />
              <input
                type="number"
                value={b.maxAvg}
                onChange={(e) => {
                  const next = [...form.classTeacherRemarkBrackets];
                  next[idx] = { ...b, maxAvg: Number(e.target.value) };
                  setForm({ ...form, classTeacherRemarkBrackets: next });
                }}
                className="col-span-2 rounded border border-slate-200 px-2 py-1.5 text-center"
              />
              <input
                value={b.remark}
                onChange={(e) => {
                  const next = [...form.classTeacherRemarkBrackets];
                  next[idx] = { ...b, remark: e.target.value };
                  setForm({ ...form, classTeacherRemarkBrackets: next });
                }}
                className="col-span-8 rounded border border-slate-200 px-3 py-1.5"
              />
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => updateHeadSettings(form)}
          className="rounded-lg bg-[#20C997] px-5 py-2 font-semibold text-white hover:bg-[#17b083] cursor-pointer"
        >
          Save School Head Settings
        </button>
      </div>
    </div>
  );
};

/* 5. BEHAVIOUR & ATTENDANCE PAGE */
const EMPTY_TRAITS: OfficialBehaviourTraits = {
  handwriting: 0,
  neatness: 0,
  punctuality: 0,
  attentiveness: 0,
  initiative: 0,
  respect: 0,
  obedience: 0,
  attitude: 0,
  honesty: 0,
  creativity: 0,
};

const TRAIT_ITEMS: { key: keyof OfficialBehaviourTraits; label: string; short: string }[] = [
  { key: 'handwriting', label: 'HANDWRITING', short: 'HW' },
  { key: 'neatness', label: 'NEATNESS', short: 'NEAT' },
  { key: 'punctuality', label: 'PUNCTUALITY', short: 'PUNC' },
  { key: 'attentiveness', label: 'ATTENTIVENESS', short: 'ATTN' },
  { key: 'initiative', label: 'INITIATIVE', short: 'INIT' },
  { key: 'respect', label: 'RESPECT', short: 'RESP' },
  { key: 'obedience', label: 'OBEDIENCE', short: 'OBED' },
  { key: 'attitude', label: 'ATTITUDE', short: 'ATTD' },
  { key: 'honesty', label: 'HONESTY', short: 'HON' },
  { key: 'creativity', label: 'CREATIVITY', short: 'CREA' },
];

const RATING_LABELS: Record<number, string> = {
  5: 'Excellent',
  4: 'Very Good',
  3: 'Satisfactory',
  2: 'Poor',
  1: 'Very Poor',
};

interface BehaviourDraft {
  daysOpened: number;
  daysPresent: number;
  traits: OfficialBehaviourTraits;
}

const buildAllTraits = (val: number): OfficialBehaviourTraits => ({
  handwriting: val,
  neatness: val,
  punctuality: val,
  attentiveness: val,
  initiative: val,
  respect: val,
  obedience: val,
  attitude: val,
  honesty: val,
  creativity: val,
});

const sanitizeTraitRating = (raw: unknown): number => {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(5, Math.max(1, Math.round(num)));
};

const extractBehaviourDraft = (
  rec:
    | {
        daysOpened?: number;
        daysPresent?: number;
        traits?: OfficialBehaviourTraits;
        affective?: {
          punctuality?: number;
          neatness?: number;
          politeness?: number;
          honesty?: number;
          cooperation?: number;
          attentiveness?: number;
        };
        psychomotor?: {
          handwriting?: number;
          verbalFluency?: number;
          sports?: number;
          crafts?: number;
        };
      }
    | undefined
): BehaviourDraft => {
  if (!rec) {
    return {
      daysOpened: 0,
      daysPresent: 0,
      traits: { ...EMPTY_TRAITS },
    };
  }
  const traits: OfficialBehaviourTraits = rec.traits
    ? {
        handwriting: sanitizeTraitRating(rec.traits.handwriting),
        neatness: sanitizeTraitRating(rec.traits.neatness),
        punctuality: sanitizeTraitRating(rec.traits.punctuality),
        attentiveness: sanitizeTraitRating(rec.traits.attentiveness),
        initiative: sanitizeTraitRating(rec.traits.initiative),
        respect: sanitizeTraitRating(rec.traits.respect),
        obedience: sanitizeTraitRating(rec.traits.obedience),
        attitude: sanitizeTraitRating(rec.traits.attitude),
        honesty: sanitizeTraitRating(rec.traits.honesty),
        creativity: sanitizeTraitRating(rec.traits.creativity),
      }
    : {
        handwriting: sanitizeTraitRating(rec.psychomotor?.handwriting),
        neatness: sanitizeTraitRating(rec.affective?.neatness),
        punctuality: sanitizeTraitRating(rec.affective?.punctuality),
        attentiveness: sanitizeTraitRating(rec.affective?.attentiveness),
        initiative: sanitizeTraitRating(rec.psychomotor?.verbalFluency),
        respect: sanitizeTraitRating(rec.affective?.politeness),
        obedience: sanitizeTraitRating(rec.affective?.cooperation),
        attitude: sanitizeTraitRating(rec.psychomotor?.sports),
        honesty: sanitizeTraitRating(rec.affective?.honesty),
        creativity: sanitizeTraitRating(rec.psychomotor?.crafts),
      };
  return {
    daysOpened: Number.isFinite(Number(rec.daysOpened)) ? Math.max(0, Number(rec.daysOpened)) : 0,
    daysPresent: Number.isFinite(Number(rec.daysPresent))
      ? Math.max(0, Number(rec.daysPresent))
      : 0,
    traits,
  };
};

const toBehaviourRecordPayload = (draft: BehaviourDraft) => ({
  daysOpened: draft.daysOpened,
  daysPresent: draft.daysPresent,
  traits: { ...draft.traits },
  affective: {
    punctuality: draft.traits.punctuality,
    neatness: draft.traits.neatness,
    politeness: draft.traits.respect,
    honesty: draft.traits.honesty,
    cooperation: draft.traits.obedience,
    attentiveness: draft.traits.attentiveness,
  },
  psychomotor: {
    handwriting: draft.traits.handwriting,
    verbalFluency: draft.traits.initiative,
    sports: draft.traits.attitude,
    crafts: draft.traits.creativity,
    musicalSkills: draft.traits.creativity,
  },
});

export const BehaviourPage: React.FC = () => {
  const {
    db,
    session,
    currentStaff,
    saveStudentBehaviour,
    saveBulkBehaviours,
    setActivePage,
  } = usePortal();
  const isAdmin = session?.role === 'admin';
  const activeSession = db.schoolInfo.activeSession;
  const activeTerm = db.schoolInfo.activeTerm;

  const availableClasses = useMemo(() => {
    if (isAdmin) return db.classes;
    if (!currentStaff) return [];
    const ctClasses = db.classes.filter((c) =>
      db.classTeacherAllocations.some((ct) => ct.classId === c.id && ct.staffId === currentStaff.id)
    );
    if (ctClasses.length > 0) return ctClasses;
    return db.classes.filter((c) =>
      db.subjectAllocations.some((sa) => sa.classId === c.id && sa.staffId === currentStaff.id)
    );
  }, [db.classes, db.classTeacherAllocations, db.subjectAllocations, isAdmin, currentStaff]);

  const [classId, setClassId] = useState(availableClasses[0]?.id || '');
  const [entryMode, setEntryMode] = useState<'student' | 'class'>('student');
  const [batchDaysOpened, setBatchDaysOpened] = useState('');

  useEffect(() => {
    if (availableClasses.length > 0) {
      if (!availableClasses.some((c) => c.id === classId)) {
        setClassId(availableClasses[0].id);
      }
    } else {
      setClassId('');
    }
  }, [availableClasses, classId]);

  const selectedClass = db.classes.find((c) => c.id === classId);
  const isClassGenerated = classId
    ? isClassResultGenerated(db, activeSession, activeTerm, classId)
    : false;

  const students = useMemo(() => {
    if (!classId || availableClasses.length === 0) return [];
    if (!isAdmin && !availableClasses.some((c) => c.id === classId)) return [];

    let list = db.students.filter(
      (s) =>
        (s.classId === classId ||
          (selectedClass &&
            (s.classId === selectedClass.name ||
              (s as unknown as { class?: string }).class === selectedClass.name))) &&
        s.mode === 'Active'
    );

    if (!isAdmin && currentStaff) {
      const ctAlloc = db.classTeacherAllocations.find(
        (ct) => ct.classId === classId && ct.staffId === currentStaff.id
      );
      if (ctAlloc && ctAlloc.subclass && ctAlloc.subclass !== 'NONE' && ctAlloc.subclass !== 'ALL') {
        list = list.filter((s) => s.subclass === ctAlloc.subclass);
      }
    }

    return list.sort((a, b) => getStudentFullName(a).localeCompare(getStudentFullName(b)));
  }, [
    db.students,
    classId,
    selectedClass,
    availableClasses,
    isAdmin,
    currentStaff,
    db.classTeacherAllocations,
  ]);

  const [studentId, setStudentId] = useState(students[0]?.id || '');

  const currentStudentId = students.some((s) => s.id === studentId)
    ? studentId
    : students[0]?.id || '';
  const currentStudentIdx = students.findIndex((s) => s.id === currentStudentId);

  const [draftsByStudent, setDraftsByStudent] = useState<Record<string, BehaviourDraft>>({});
  const [cellBuffers, setCellBuffers] = useState<Record<string, string>>({});
  const [behaviourDirty, setBehaviourDirty] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [savedTime, setSavedTime] = useState('');

  const loadedContextRef = useRef('');
  const dirtyStudentIdsRef = useRef<Set<string>>(new Set());
  const sessionEditedStudentIdsRef = useRef<Set<string>>(new Set());
  const draftsRef = useRef(draftsByStudent);
  draftsRef.current = draftsByStudent;
  const behaviourDirtyRef = useRef(behaviourDirty);
  behaviourDirtyRef.current = behaviourDirty;
  const saveBulkRef = useRef(saveBulkBehaviours);
  saveBulkRef.current = saveBulkBehaviours;
  const activeContextRef = useRef({ activeSession, activeTerm, classId, isClassGenerated });
  activeContextRef.current = { activeSession, activeTerm, classId, isClassGenerated };

  // Populate drafts for active class while NEVER overwriting students edited in this session
  useEffect(() => {
    const contextKey = classId ? `${activeSession}|${activeTerm}|${classId}` : '';
    const isNewContext = loadedContextRef.current !== contextKey;
    if (isNewContext) {
      loadedContextRef.current = contextKey;
      dirtyStudentIdsRef.current.clear();
      sessionEditedStudentIdsRef.current.clear();
      setCellBuffers({});
      setBehaviourDirty(false);
      setAutoSaveStatus('idle');
      setSavedTime('');
    }

    if (!classId || students.length === 0) {
      if (isNewContext) setDraftsByStudent({});
      return;
    }

    if (isNewContext) {
      const next: Record<string, BehaviourDraft> = {};
      for (const stu of students) {
        const rec = db.behaviours[makeStudentTermKey(activeSession, activeTerm, stu.id)];
        next[stu.id] = extractBehaviourDraft(rec);
      }
      setDraftsByStudent(next);
      return;
    }

    if (behaviourDirtyRef.current) return;

    setDraftsByStudent((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const stu of students) {
        if (
          dirtyStudentIdsRef.current.has(stu.id) ||
          sessionEditedStudentIdsRef.current.has(stu.id)
        ) {
          continue;
        }
        const rec = db.behaviours[makeStudentTermKey(activeSession, activeTerm, stu.id)];
        const hydrated = extractBehaviourDraft(rec);
        const cur = next[stu.id];
        if (
          !cur ||
          cur.daysOpened !== hydrated.daysOpened ||
          cur.daysPresent !== hydrated.daysPresent ||
          TRAIT_ITEMS.some(({ key }) => cur.traits[key] !== hydrated.traits[key])
        ) {
          next[stu.id] = hydrated;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [classId, activeSession, activeTerm, students, db.behaviours]);

  const flushAutoSave = useCallback((silent = true) => {
    const {
      activeSession: sess,
      activeTerm: term,
      classId: clsId,
      isClassGenerated: locked,
    } = activeContextRef.current;
    if (!clsId || locked) return;
    const dirtyIds = Array.from(dirtyStudentIdsRef.current);
    if (dirtyIds.length === 0) {
      setBehaviourDirty(false);
      return;
    }
    const payload: Record<string, ReturnType<typeof toBehaviourRecordPayload>> = {};
    for (const sid of dirtyIds) {
      const draft = draftsRef.current[sid];
      if (draft) {
        payload[sid] = toBehaviourRecordPayload(draft);
      }
    }
    if (Object.keys(payload).length === 0) {
      dirtyStudentIdsRef.current.clear();
      setBehaviourDirty(false);
      return;
    }
    saveBulkRef.current(sess, term, clsId, payload, { silent });
    dirtyStudentIdsRef.current.clear();
    setBehaviourDirty(false);
    setAutoSaveStatus('saved');
    setSavedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  }, []);

  // Debounced auto-save (600ms) so switching students or waiting never loses edits or resets to 5
  useEffect(() => {
    if (!behaviourDirty || isClassGenerated || !classId) return;
    const timer = window.setTimeout(() => {
      flushAutoSave(true);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [behaviourDirty, draftsByStudent, isClassGenerated, classId, flushAutoSave]);

  // Flush pending edits on hide / page exit / unmount
  useEffect(() => {
    const flushPending = () => {
      if (dirtyStudentIdsRef.current.size > 0) {
        flushAutoSave(true);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushPending();
      }
    };
    window.addEventListener('pagehide', flushPending);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushPending);
      document.removeEventListener('visibilitychange', onVisibility);
      flushPending();
    };
  }, [flushAutoSave]);

  const currentDraft: BehaviourDraft = currentStudentId
    ? draftsByStudent[currentStudentId] ||
      extractBehaviourDraft(
        db.behaviours[makeStudentTermKey(activeSession, activeTerm, currentStudentId)]
      )
    : { daysOpened: 0, daysPresent: 0, traits: { ...EMPTY_TRAITS } };

  const markStudentDirty = (sid: string) => {
    dirtyStudentIdsRef.current.add(sid);
    sessionEditedStudentIdsRef.current.add(sid);
    setBehaviourDirty(true);
    setAutoSaveStatus('saving');
  };

  const updateAttendanceInput = (
    sid: string,
    field: 'daysOpened' | 'daysPresent',
    rawVal: string
  ) => {
    if (!sid || isClassGenerated) return;
    const bufferKey = `${sid}::${field}`;
    const trimmed = rawVal.trim();
    const numeric =
      trimmed === ''
        ? 0
        : Math.min(365, Math.max(0, Math.round(Number(trimmed)) || 0));
    const displayBuf = trimmed !== '' && Number(trimmed) > 365 ? '365' : rawVal;

    markStudentDirty(sid);
    setCellBuffers((prev) => ({ ...prev, [bufferKey]: displayBuf }));
    setDraftsByStudent((prev) => {
      const base =
        prev[sid] ||
        extractBehaviourDraft(db.behaviours[makeStudentTermKey(activeSession, activeTerm, sid)]);
      return {
        ...prev,
        [sid]: {
          ...base,
          [field]: numeric,
        },
      };
    });
  };

  const clearCellBuffer = (bufferKey: string) => {
    setCellBuffers((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, bufferKey)) return prev;
      const next = { ...prev };
      delete next[bufferKey];
      return next;
    });
  };

  const updateTraitRating = (
    sid: string,
    key: keyof OfficialBehaviourTraits,
    rating: number
  ) => {
    if (!sid || isClassGenerated) return;
    const nextVal = rating <= 0 ? 0 : Math.min(5, Math.max(1, Math.round(rating)));
    markStudentDirty(sid);
    setDraftsByStudent((prev) => {
      const base =
        prev[sid] ||
        extractBehaviourDraft(db.behaviours[makeStudentTermKey(activeSession, activeTerm, sid)]);
      return {
        ...prev,
        [sid]: {
          ...base,
          traits: {
            ...base.traits,
            [key]: nextVal,
          },
        },
      };
    });
  };

  const updateTraitFromText = (
    sid: string,
    key: keyof OfficialBehaviourTraits,
    rawVal: string
  ) => {
    if (!sid || isClassGenerated) return;
    const bufferKey = `${sid}::trait::${key}`;
    const trimmed = rawVal.trim();
    if (trimmed === '') {
      setCellBuffers((prev) => ({ ...prev, [bufferKey]: '' }));
      updateTraitRating(sid, key, 0);
      return;
    }
    // Keep only last typed valid digit 1-5 if someone types quickly over an existing digit
    const digitMatch = /[1-5]/.exec(trimmed.slice(-1)) || /[1-5]/.exec(trimmed);
    if (!digitMatch) {
      setCellBuffers((prev) => ({ ...prev, [bufferKey]: '' }));
      updateTraitRating(sid, key, 0);
      return;
    }
    const clamped = Number(digitMatch[0]);
    setCellBuffers((prev) => ({ ...prev, [bufferKey]: String(clamped) }));
    updateTraitRating(sid, key, clamped);
  };

  const applyAllTraitsForStudent = (sid: string, val: number) => {
    if (!sid || isClassGenerated) return;
    markStudentDirty(sid);
    setDraftsByStudent((prev) => {
      const base =
        prev[sid] ||
        extractBehaviourDraft(db.behaviours[makeStudentTermKey(activeSession, activeTerm, sid)]);
      return {
        ...prev,
        [sid]: {
          ...base,
          traits: buildAllTraits(val),
        },
      };
    });
  };

  const applyDaysOpenedToClass = () => {
    if (isClassGenerated || students.length === 0) return;
    const parsed = Math.min(365, Math.max(0, Math.round(Number(batchDaysOpened)) || 0));
    setDraftsByStudent((prev) => {
      const next = { ...prev };
      for (const stu of students) {
        const base =
          next[stu.id] ||
          extractBehaviourDraft(db.behaviours[makeStudentTermKey(activeSession, activeTerm, stu.id)]);
        next[stu.id] = {
          ...base,
          daysOpened: parsed,
        };
        dirtyStudentIdsRef.current.add(stu.id);
        sessionEditedStudentIdsRef.current.add(stu.id);
      }
      return next;
    });
    setCellBuffers({});
    setBehaviourDirty(true);
    setAutoSaveStatus('saving');
  };

  const handleSaveCurrentStudent = () => {
    if (isClassGenerated || !currentStudentId) return;
    const payload = toBehaviourRecordPayload(currentDraft);
    dirtyStudentIdsRef.current.delete(currentStudentId);
    sessionEditedStudentIdsRef.current.add(currentStudentId);
    saveStudentBehaviour(activeSession, activeTerm, currentStudentId, payload);
    if (dirtyStudentIdsRef.current.size > 0) {
      flushAutoSave(true);
    } else {
      setBehaviourDirty(false);
      setAutoSaveStatus('saved');
      setSavedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }
  };

  const handleSaveAllClass = () => {
    if (isClassGenerated || students.length === 0) return;
    const payload: Record<string, ReturnType<typeof toBehaviourRecordPayload>> = {};
    for (const stu of students) {
      const draft =
        draftsByStudent[stu.id] ||
        extractBehaviourDraft(db.behaviours[makeStudentTermKey(activeSession, activeTerm, stu.id)]);
      const hasAnyTrait = TRAIT_ITEMS.some(({ key }) => draft.traits[key] > 0);
      if (
        dirtyStudentIdsRef.current.has(stu.id) ||
        draft.daysOpened > 0 ||
        draft.daysPresent > 0 ||
        hasAnyTrait
      ) {
        payload[stu.id] = toBehaviourRecordPayload(draft);
        sessionEditedStudentIdsRef.current.add(stu.id);
      }
    }
    dirtyStudentIdsRef.current.clear();
    setBehaviourDirty(false);
    if (Object.keys(payload).length > 0) {
      saveBulkBehaviours(activeSession, activeTerm, classId, payload);
      setAutoSaveStatus('saved');
      setSavedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }
  };

  const selectStudent = (sid: string) => {
    if (dirtyStudentIdsRef.current.size > 0) {
      flushAutoSave(true);
    }
    setStudentId(sid);
  };

  const getAttendanceInputDisplay = (sid: string, field: 'daysOpened' | 'daysPresent', val: number) => {
    const bufferKey = `${sid}::${field}`;
    if (Object.prototype.hasOwnProperty.call(cellBuffers, bufferKey)) {
      return cellBuffers[bufferKey];
    }
    return val > 0 ? val : '';
  };

  const getTraitInputDisplay = (
    sid: string,
    key: keyof OfficialBehaviourTraits,
    val: number
  ) => {
    const bufferKey = `${sid}::trait::${key}`;
    if (Object.prototype.hasOwnProperty.call(cellBuffers, bufferKey)) {
      return cellBuffers[bufferKey];
    }
    return val > 0 ? val : '';
  };

  const hasStudentBehaviourData = (stuId: string) => {
    const d = draftsByStudent[stuId];
    if (!d) return false;
    return d.daysOpened > 0 || d.daysPresent > 0 || TRAIT_ITEMS.some(({ key }) => d.traits[key] > 0);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-800">
            Behaviour & Attendance
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Record the 10 Report Sheet behaviour ratings (5 = Excellent, 4 = Very Good, 3 = Satisfactory, 2 = Poor, 1 = Very Poor) and attendance for {activeSession}{' '}
            {activeTerm}. Changes auto-save as you input.
          </p>
        </div>

        <div className="inline-flex w-full sm:w-auto rounded-lg border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => {
              if (dirtyStudentIdsRef.current.size > 0) flushAutoSave(true);
              setEntryMode('student');
            }}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              entryMode === 'student'
                ? 'bg-[#52C4A9] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            Per Student
          </button>
          <button
            type="button"
            onClick={() => {
              if (dirtyStudentIdsRef.current.size > 0) flushAutoSave(true);
              setEntryMode('class');
            }}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              entryMode === 'class'
                ? 'bg-[#52C4A9] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Whole Class Grid
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs text-xs">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Class</label>
          <select
            value={classId}
            onChange={(e) => {
              if (dirtyStudentIdsRef.current.size > 0) flushAutoSave(true);
              setClassId(e.target.value);
            }}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          >
            {availableClasses.length === 0 ? (
              <option value="">No classes assigned to you</option>
            ) : (
              availableClasses.map((c) => {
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

        {entryMode === 'student' ? (
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Student ({students.length} active)
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={students.length <= 1 || currentStudentIdx <= 0}
                onClick={() => {
                  if (currentStudentIdx > 0) selectStudent(students[currentStudentIdx - 1].id);
                }}
                title="Previous student"
                className="rounded-lg border border-slate-200 px-2.5 py-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <select
                value={currentStudentId}
                onChange={(e) => selectStudent(e.target.value)}
                disabled={students.length === 0}
                className="flex-1 rounded-lg border border-slate-200 px-3 py-2 disabled:opacity-50"
              >
                {students.length === 0 ? (
                  <option value="">No active students in assigned class</option>
                ) : (
                  students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {hasStudentBehaviourData(s.id) ? '✓ ' : ''}
                      {getStudentFullName(s)} ({s.serialNumber})
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                disabled={students.length <= 1 || currentStudentIdx >= students.length - 1}
                onClick={() => {
                  if (currentStudentIdx >= 0 && currentStudentIdx < students.length - 1) {
                    selectStudent(students[currentStudentIdx + 1].id);
                  }
                }}
                title="Next student"
                className="rounded-lg border border-slate-200 px-2.5 py-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Apply Total Days Opened to All Students
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={365}
                disabled={isClassGenerated || students.length === 0}
                placeholder="e.g. 64"
                value={batchDaysOpened}
                onChange={(e) => setBatchDaysOpened(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono tabular-nums disabled:bg-slate-100"
              />
              <button
                type="button"
                disabled={isClassGenerated || students.length === 0 || !batchDaysOpened.trim()}
                onClick={applyDaysOpenedToClass}
                className="shrink-0 rounded-lg bg-slate-800 px-3.5 py-2 font-semibold text-white hover:bg-slate-900 disabled:opacity-40 cursor-pointer"
              >
                Apply All
              </button>
            </div>
          </div>
        )}
      </div>

      {isClassGenerated && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Class Result Generated · Behaviour &amp; Attendance Locked
              </p>
              <p className="text-amber-800 mt-0.5">
                Results for this class ({activeSession} {activeTerm}) have already been generated. Re-open (ungenerate) the class result before editing attendance or behaviour ratings.
              </p>
            </div>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setActivePage('generate-result')}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 cursor-pointer shrink-0"
            >
              Re-Open on Generate Result
            </button>
          )}
        </div>
      )}

      {students.length === 0 || (entryMode === 'student' && !currentStudentId) ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
          {availableClasses.length === 0
            ? 'No classes have been assigned to your staff account yet. Please contact the administrator.'
            : 'No active students found in your assigned class.'}
        </div>
      ) : entryMode === 'student' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Total Days School Opened
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={365}
                placeholder="0"
                disabled={isClassGenerated}
                value={getAttendanceInputDisplay(
                  currentStudentId,
                  'daysOpened',
                  currentDraft.daysOpened
                )}
                onBlur={() => clearCellBuffer(`${currentStudentId}::daysOpened`)}
                onChange={(e) =>
                  updateAttendanceInput(currentStudentId, 'daysOpened', e.target.value)
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono tabular-nums disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Days Student Present
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={365}
                placeholder="0"
                disabled={isClassGenerated}
                value={getAttendanceInputDisplay(
                  currentStudentId,
                  'daysPresent',
                  currentDraft.daysPresent
                )}
                onBlur={() => clearCellBuffer(`${currentStudentId}::daysPresent`)}
                onChange={(e) =>
                  updateAttendanceInput(currentStudentId, 'daysPresent', e.target.value)
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono tabular-nums disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-slate-800">
                Report Sheet Behaviour Ratings (Tap 1–5 or Leave Unrated)
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {[5, 4, 3].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isClassGenerated}
                    onClick={() => applyAllTraitsForStudent(currentStudentId, preset)}
                    className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Set All {preset} ({RATING_LABELS[preset]})
                  </button>
                ))}
                <button
                  type="button"
                  disabled={isClassGenerated}
                  onClick={() => applyAllTraitsForStudent(currentStudentId, 0)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Clear All
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {TRAIT_ITEMS.map(({ key, label }) => {
                const currentVal = currentDraft.traits[key] || 0;
                return (
                  <div
                    key={key}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors ${
                      currentVal > 0
                        ? 'border-teal-200 bg-teal-50/30'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div>
                      <span className="font-semibold text-[11px] text-slate-800">{label}</span>
                      <span className="ml-2 text-[10.5px] font-medium text-slate-500">
                        {currentVal > 0 ? RATING_LABELS[currentVal] : 'Not rated'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => {
                        const active = currentVal === n;
                        return (
                          <button
                            key={n}
                            type="button"
                            disabled={isClassGenerated}
                            title={`${n} - ${RATING_LABELS[n]}`}
                            onClick={() =>
                              updateTraitRating(currentStudentId, key, active ? 0 : n)
                            }
                            className={`h-7 w-7 rounded font-mono text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                              active
                                ? n >= 4
                                  ? 'bg-[#20C997] text-white shadow-xs'
                                  : n === 3
                                    ? 'bg-amber-500 text-white shadow-xs'
                                    : 'bg-rose-500 text-white shadow-xs'
                                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {n}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div className="text-xs">
              {autoSaveStatus === 'saving' ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving changes...
                </span>
              ) : autoSaveStatus === 'saved' ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                  <Check className="h-3.5 w-3.5" />
                  Auto-saved at {savedTime}
                </span>
              ) : (
                <span className="text-[11px] text-slate-400">
                  Ratings auto-save automatically as you select them
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={isClassGenerated}
              onClick={handleSaveCurrentStudent}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#20C997] px-5 py-2 font-semibold text-white hover:bg-[#17b083] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              Save Student Behaviour & Attendance
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Type <strong className="text-slate-700">1–5</strong> per trait (or leave blank to clear). Key: 5=Excellent, 4=Very Good, 3=Satisfactory, 2=Poor, 1=Very Poor.
            </span>
            <div>
              {autoSaveStatus === 'saving' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-700">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Saving...
                </span>
              ) : autoSaveStatus === 'saved' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
                  <Check className="h-3 w-3" />
                  Auto-saved {savedTime}
                </span>
              ) : null}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50 text-slate-700">
                  <th className="py-2.5 px-2.5 whitespace-nowrap">Student</th>
                  <th className="py-2.5 px-1.5 text-center whitespace-nowrap" title="Total Days School Opened">
                    Opened
                  </th>
                  <th className="py-2.5 px-1.5 text-center whitespace-nowrap" title="Days Student Present">
                    Present
                  </th>
                  {TRAIT_ITEMS.map(({ key, label, short }) => (
                    <th
                      key={key}
                      title={label}
                      className="py-2.5 px-1 text-center font-bold whitespace-nowrap"
                    >
                      {short}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((stu) => {
                  const draft =
                    draftsByStudent[stu.id] ||
                    extractBehaviourDraft(
                      db.behaviours[makeStudentTermKey(activeSession, activeTerm, stu.id)]
                    );
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-2.5 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{getStudentFullName(stu)}</div>
                        <div className="font-mono text-[10px] text-slate-400">{stu.serialNumber}</div>
                      </td>
                      <td className="py-2 px-1 text-center">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={365}
                          disabled={isClassGenerated}
                          placeholder="0"
                          value={getAttendanceInputDisplay(stu.id, 'daysOpened', draft.daysOpened)}
                          onBlur={() => clearCellBuffer(`${stu.id}::daysOpened`)}
                          onChange={(e) =>
                            updateAttendanceInput(stu.id, 'daysOpened', e.target.value)
                          }
                          className="w-12 rounded border border-slate-300 px-1 py-1 text-center font-mono font-semibold focus:border-teal-500 focus:outline-none disabled:bg-slate-100"
                        />
                      </td>
                      <td className="py-2 px-1 text-center">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={365}
                          disabled={isClassGenerated}
                          placeholder="0"
                          value={getAttendanceInputDisplay(stu.id, 'daysPresent', draft.daysPresent)}
                          onBlur={() => clearCellBuffer(`${stu.id}::daysPresent`)}
                          onChange={(e) =>
                            updateAttendanceInput(stu.id, 'daysPresent', e.target.value)
                          }
                          className="w-12 rounded border border-slate-300 px-1 py-1 text-center font-mono font-semibold focus:border-teal-500 focus:outline-none disabled:bg-slate-100"
                        />
                      </td>
                      {TRAIT_ITEMS.map(({ key, label }) => (
                        <td key={key} className="py-2 px-1 text-center">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={2}
                            disabled={isClassGenerated}
                            placeholder="-"
                            title={`${getStudentFullName(stu)} · ${label} (1–5)`}
                            value={getTraitInputDisplay(stu.id, key, draft.traits[key])}
                            onFocus={(e) => e.target.select()}
                            onBlur={() => clearCellBuffer(`${stu.id}::trait::${key}`)}
                            onChange={(e) => updateTraitFromText(stu.id, key, e.target.value)}
                            className="w-9 rounded border border-slate-300 px-1 py-1 text-center font-mono font-bold focus:border-teal-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-3">
            <button
              type="button"
              disabled={isClassGenerated}
              onClick={handleSaveAllClass}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#20C997] px-5 py-2 font-semibold text-white hover:bg-[#17b083] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              Save All Class Behaviour & Attendance
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* 6. A-EXTRA RESULT PAGE */
export const ExtraResultPage: React.FC = () => {
  const { db, session, currentStaff, saveExtraScores, setActivePage } = usePortal();
  const isAdmin = session?.role === 'admin';
  const activeSession = db.schoolInfo.activeSession;
  const activeTerm = db.schoolInfo.activeTerm;

  const availableClasses = useMemo(() => {
    if (isAdmin) return db.classes;
    if (!currentStaff) return [];
    return db.classes.filter(
      (c) =>
        db.classTeacherAllocations.some((ct) => ct.classId === c.id && ct.staffId === currentStaff.id) ||
        db.subjectAllocations.some((sa) => sa.classId === c.id && sa.staffId === currentStaff.id)
    );
  }, [db.classes, db.classTeacherAllocations, db.subjectAllocations, isAdmin, currentStaff]);

  const [classId, setClassId] = useState(availableClasses[0]?.id || db.classes[0]?.id || '');
  const cls = db.classes.find((c) => c.id === classId);
  const isClassGenerated = classId
    ? isClassResultGenerated(db, activeSession, activeTerm, classId)
    : false;

  const availableSubjectIds = useMemo(() => {
    if (!cls) return [];
    if (isAdmin) return cls.subjectIds;
    if (!currentStaff) return [];
    const isClassTeacher = db.classTeacherAllocations.some(
      (ct) => ct.classId === classId && ct.staffId === currentStaff.id
    );
    if (isClassTeacher) return cls.subjectIds;
    return cls.subjectIds.filter((sid) =>
      db.subjectAllocations.some(
        (sa) => sa.classId === classId && sa.subjectId === sid && sa.staffId === currentStaff.id
      )
    );
  }, [cls, classId, db.classTeacherAllocations, db.subjectAllocations, isAdmin, currentStaff]);

  const [subjectId, setSubjectId] = useState(availableSubjectIds[0] || '');
  const [title, setTitle] = useState('Mid-Term Test');
  const [maxScore, setMaxScore] = useState(30);

  useEffect(() => {
    if (availableClasses.length > 0 && !availableClasses.some((c) => c.id === classId)) {
      setClassId(availableClasses[0].id);
    }
  }, [availableClasses, classId]);

  useEffect(() => {
    if (availableSubjectIds.length > 0 && !availableSubjectIds.includes(subjectId)) {
      setSubjectId(availableSubjectIds[0]);
    }
  }, [availableSubjectIds, subjectId]);

  const key = makeSheetKey(activeSession, activeTerm, classId, subjectId);
  const existing = db.extraSheets[key];
  const [scores, setScores] = useState<Record<string, number>>(existing?.scores || {});
  const [extraDirty, setExtraDirty] = useState(false);

  const students = db.students.filter((s) => s.classId === classId && s.mode === 'Active');

  useEffect(() => {
    if (!extraDirty) {
      setScores(existing?.scores || {});
      if (existing) {
        setTitle(existing.title);
        setMaxScore(existing.maxScore);
      }
    }
  }, [existing, extraDirty]);

  const handleLoad = (cId: string, sId: string) => {
    setExtraDirty(false);
    const k = makeSheetKey(activeSession, activeTerm, cId, sId);
    const rec = db.extraSheets[k];
    setScores(rec?.scores || {});
    if (rec) {
      setTitle(rec.title);
      setMaxScore(rec.maxScore);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">
          A-Extra Result (Mid-Term / Extra Assessment)
        </h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Record supplementary or Mid-Term scores for {activeSession} {activeTerm}.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs text-xs">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Class</label>
          <select
            value={classId}
            onChange={(e) => {
              const newCls = db.classes.find((c) => c.id === e.target.value);
              const firstSub = newCls?.subjectIds[0] || '';
              setClassId(e.target.value);
              setSubjectId(firstSub);
              handleLoad(e.target.value, firstSub);
            }}
            className="w-full rounded border border-slate-200 px-3 py-2"
          >
            {availableClasses.length === 0 ? (
              <option value="">No classes available</option>
            ) : (
              availableClasses.map((c) => {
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
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Subject</label>
          <select
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              handleLoad(classId, e.target.value);
            }}
            className="w-full rounded border border-slate-200 px-3 py-2"
          >
            {availableSubjectIds.length === 0 ? (
              <option value="">No subjects allocated</option>
            ) : (
              availableSubjectIds.map((sid) => {
                const sub = db.subjects.find((s) => s.id === sid);
                return (
                  <option key={sid} value={sid}>
                    {sub?.name || sid}
                  </option>
                );
              })
            )}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Assessment Title</label>
          <input
            disabled={isClassGenerated}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded border border-slate-200 px-3 py-2 disabled:bg-slate-100 disabled:text-slate-500"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Max Score</label>
          <input
            type="number"
            min={5}
            max={100}
            disabled={isClassGenerated}
            value={maxScore}
            onChange={(e) => setMaxScore(Number(e.target.value) || 30)}
            className="w-full rounded border border-slate-200 px-3 py-2 font-mono tabular-nums disabled:bg-slate-100 disabled:text-slate-500"
          />
        </div>
      </div>

      {isClassGenerated && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Class Result Generated · Extra Scores Locked
              </p>
              <p className="text-amber-800 mt-0.5">
                Results for {cls?.name || 'this class'} ({activeSession} {activeTerm}) have already been generated. Re-open (ungenerate) the class result first to edit extra assessment scores.
              </p>
            </div>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setActivePage('generate-result')}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 cursor-pointer shrink-0"
            >
              Re-Open on Generate Result
            </button>
          )}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        {students.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            No active students in this class yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2.5 px-3">Reg No</th>
                  <th className="py-2.5 px-3">Student Name</th>
                  <th className="py-2.5 px-3 text-center">Score (/ {maxScore})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((stu) => (
                  <tr key={stu.id}>
                    <td className="py-2.5 px-3 font-mono text-slate-500">{stu.serialNumber}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">
                      {getStudentFullName(stu)}
                    </td>
                    <td className="py-2 px-3 text-center">
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={maxScore}
                        disabled={isClassGenerated}
                        value={scores[stu.id] ?? 0}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          setExtraDirty(true);
                          setScores((prev) => ({
                            ...prev,
                            [stu.id]: Math.min(maxScore, Math.max(0, Number(e.target.value) || 0)),
                          }));
                        }}
                        className="w-24 rounded border border-slate-300 px-2.5 py-1.5 text-center font-mono font-bold disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <button
          type="button"
          disabled={isClassGenerated || !classId || !subjectId || students.length === 0}
          onClick={() => {
            setExtraDirty(false);
            saveExtraScores(activeSession, activeTerm, classId, subjectId, title, maxScore, scores);
          }}
          className="rounded-lg bg-[#20C997] px-5 py-2 text-xs font-semibold text-white hover:bg-[#17b083] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          Save Extra Assessment Scores
        </button>
      </div>
    </div>
  );
};

/* 7. A-REMARK RESULT PAGE */
export const RemarkResultPage: React.FC = () => {
  const { db, session, currentStaff, saveStudentRemark, setActivePage } = usePortal();
  const isAdmin = session?.role === 'admin';
  const activeSession = db.schoolInfo.activeSession;
  const activeTerm = db.schoolInfo.activeTerm;

  const availableClasses = useMemo(() => {
    if (isAdmin) return db.classes;
    if (!currentStaff) return [];
    const ctClasses = db.classes.filter((c) =>
      db.classTeacherAllocations.some((ct) => ct.classId === c.id && ct.staffId === currentStaff.id)
    );
    if (ctClasses.length > 0) return ctClasses;
    return db.classes.filter((c) =>
      db.subjectAllocations.some((sa) => sa.classId === c.id && sa.staffId === currentStaff.id)
    );
  }, [db.classes, db.classTeacherAllocations, db.subjectAllocations, isAdmin, currentStaff]);

  const [classId, setClassId] = useState(availableClasses[0]?.id || '');

  useEffect(() => {
    if (availableClasses.length > 0) {
      if (!availableClasses.some((c) => c.id === classId)) {
        setClassId(availableClasses[0].id);
      }
    } else {
      setClassId('');
    }
  }, [availableClasses, classId]);

  const isClassGenerated = classId
    ? isClassResultGenerated(db, activeSession, activeTerm, classId)
    : false;

  const students = useMemo(() => {
    if (!classId || availableClasses.length === 0) return [];
    if (!isAdmin && !availableClasses.some((c) => c.id === classId)) return [];

    let list = db.students.filter((s) => s.classId === classId && s.mode === 'Active');

    if (!isAdmin && currentStaff) {
      const ctAlloc = db.classTeacherAllocations.find(
        (ct) => ct.classId === classId && ct.staffId === currentStaff.id
      );
      if (ctAlloc && ctAlloc.subclass && ctAlloc.subclass !== 'NONE' && ctAlloc.subclass !== 'ALL') {
        list = list.filter((s) => s.subclass === ctAlloc.subclass);
      }
    }

    return list.sort((a, b) => getStudentFullName(a).localeCompare(getStudentFullName(b)));
  }, [db.students, classId, availableClasses, isAdmin, currentStaff, db.classTeacherAllocations]);

  const [drafts, setDrafts] = useState<
    Record<string, { classTeacherRemark: string; headTeacherRemark: string }>
  >({});

  const classSummary = useMemo(
    () => (classId ? computeClassResults(db, activeSession, activeTerm, classId) : null),
    [db, activeSession, activeTerm, classId]
  );

  const studentResultMap = useMemo(() => {
    const map = new Map<string, { average: number; subjectsWithScores: number }>();
    if (classSummary) {
      for (const r of classSummary.studentResults) {
        map.set(r.student.id, {
          average: r.average,
          subjectsWithScores: r.subjectsWithScores,
        });
      }
    }
    return map;
  }, [classSummary]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-800">A-Remark Result</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Class Teacher and Head Teacher remarks are auto-generated from student averages. Leave a box blank to use the automated remark, or enter a custom remark to manually edit it.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs text-xs">
        <label className="block font-semibold text-slate-700 mb-1">Select Class</label>
        <select
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
          className="w-full max-w-sm rounded-lg border border-slate-200 px-3 py-2"
        >
          {availableClasses.length === 0 ? (
            <option value="">No classes assigned to you</option>
          ) : (
            availableClasses.map((c) => {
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

      {isClassGenerated && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Class Result Generated · Remarks Locked
              </p>
              <p className="text-amber-800 mt-0.5">
                Results for this class ({activeSession} {activeTerm}) have already been generated. Re-open (ungenerate) the class result before modifying remarks.
              </p>
            </div>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setActivePage('generate-result')}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 cursor-pointer shrink-0"
            >
              Re-Open on Generate Result
            </button>
          )}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        {students.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            {availableClasses.length === 0
              ? 'No classes have been assigned to your staff account yet. Please contact the administrator.'
              : 'No active students found in your assigned class.'}
          </p>
        ) : (
          students.map((stu) => {
            const saved = db.remarks[makeStudentTermKey(activeSession, activeTerm, stu.id)];
            const current = drafts[stu.id] || {
              classTeacherRemark: saved?.classTeacherRemark || '',
              headTeacherRemark: saved?.headTeacherRemark || '',
            };
            const stats = studentResultMap.get(stu.id);
            const avg = stats?.average || 0;
            const subsScored = stats?.subjectsWithScores || 0;
            const autoClassRemark = resolveClassTeacherRemark(
              avg,
              subsScored,
              '',
              db.headSettings
            );
            const autoHeadRemark = resolveHeadTeacherRemark(
              avg,
              subsScored,
              '',
              db.headSettings
            );
            const hasManualClass = Boolean(current.classTeacherRemark.trim());
            const hasManualHead = Boolean(current.headTeacherRemark.trim());

            return (
              <div
                key={stu.id}
                className="rounded-lg border border-slate-200 p-4 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-slate-800">
                      {getStudentFullName(stu)}{' '}
                      <span className="font-mono text-slate-400">({stu.serialNumber})</span>
                    </strong>
                    {stu.isSpecialStudent && (
                      <span className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-indigo-700">
                        SPECIAL STUDENT
                      </span>
                    )}
                    {subsScored > 0 && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                        Avg: {avg}%
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isClassGenerated}
                    onClick={() => {
                      saveStudentRemark(activeSession, activeTerm, stu.id, current);
                      setDrafts((p) => {
                        const next = { ...p };
                        delete next[stu.id];
                        return next;
                      });
                    }}
                    className="rounded bg-[#52C4A9] px-3 py-1 font-semibold text-white hover:bg-[#40b398] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Save Remark
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-600">
                        Class Teacher&apos;s Remark
                      </span>
                      {hasManualClass ? (
                        <button
                          type="button"
                          disabled={isClassGenerated}
                          onClick={() => {
                            const updated = { ...current, classTeacherRemark: '' };
                            setDrafts((p) => ({ ...p, [stu.id]: updated }));
                            saveStudentRemark(activeSession, activeTerm, stu.id, updated);
                          }}
                          className="text-[11px] font-semibold text-teal-700 hover:underline disabled:opacity-45 cursor-pointer"
                        >
                          Reset to Auto
                        </button>
                      ) : autoClassRemark ? (
                        <span className="text-[10px] font-bold uppercase tracking-wide text-teal-700">
                          Auto Active
                        </span>
                      ) : null}
                    </div>
                    <input
                      disabled={isClassGenerated}
                      value={current.classTeacherRemark}
                      onChange={(e) =>
                        setDrafts((p) => ({
                          ...p,
                          [stu.id]: { ...current, classTeacherRemark: e.target.value },
                        }))
                      }
                      placeholder={
                        autoClassRemark
                          ? `Auto: ${autoClassRemark}`
                          : "Class Teacher's Remark (optional override)..."
                      }
                      className="w-full rounded border border-slate-200 px-3 py-2 disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-600">
                        Head Teacher&apos;s Remark
                      </span>
                      {hasManualHead ? (
                        <button
                          type="button"
                          disabled={isClassGenerated}
                          onClick={() => {
                            const updated = { ...current, headTeacherRemark: '' };
                            setDrafts((p) => ({ ...p, [stu.id]: updated }));
                            saveStudentRemark(activeSession, activeTerm, stu.id, updated);
                          }}
                          className="text-[11px] font-semibold text-teal-700 hover:underline disabled:opacity-45 cursor-pointer"
                        >
                          Reset to Auto
                        </button>
                      ) : autoHeadRemark ? (
                        <span className="text-[10px] font-bold uppercase tracking-wide text-teal-700">
                          Auto Active
                        </span>
                      ) : null}
                    </div>
                    <input
                      disabled={isClassGenerated}
                      value={current.headTeacherRemark}
                      onChange={(e) =>
                        setDrafts((p) => ({
                          ...p,
                          [stu.id]: { ...current, headTeacherRemark: e.target.value },
                        }))
                      }
                      placeholder={
                        autoHeadRemark
                          ? `Auto: ${autoHeadRemark}`
                          : "Head Teacher's Remark (optional override)..."
                      }
                      className="w-full rounded border border-slate-200 px-3 py-2 disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

/* 8. A-CLASS ASSESS PAGE */
export const ClassAssessPage: React.FC = () => {
  const { db, session, currentStaff, setActivePage } = usePortal();
  const isAdmin = session?.role === 'admin';
  const activeSession = db.schoolInfo.activeSession;
  const activeTerm = db.schoolInfo.activeTerm;

  const availableClasses = useMemo(() => {
    if (isAdmin) return db.classes;
    if (!currentStaff) return [];
    return db.classes.filter(
      (c) =>
        db.classTeacherAllocations.some((ct) => ct.classId === c.id && ct.staffId === currentStaff.id) ||
        db.subjectAllocations.some((sa) => sa.classId === c.id && sa.staffId === currentStaff.id)
    );
  }, [db.classes, db.classTeacherAllocations, db.subjectAllocations, isAdmin, currentStaff]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-800">
            A-Class Assess Overview
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Class-level assessment completion status for {activeSession} {activeTerm}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActivePage('subject-assess')}
          className="rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          Open Subject Score Entry →
        </button>
      </div>

      {availableClasses.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
          No classes assigned yet. Contact the administrator.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {availableClasses.map((cls) => {
            const summary = computeClassResults(db, activeSession, activeTerm, cls.id);
            const pct =
              cls.subjectIds.length > 0 && summary
                ? Math.round((summary.completedSubjects / cls.subjectIds.length) * 100)
                : 0;
            const ct = db.classTeacherAllocations.find((a) => a.classId === cls.id);
            const ctStaff = ct ? db.staff.find((s) => s.id === ct.staffId) : null;

            return (
              <div
                key={cls.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-slate-800">{cls.name}</h2>
                  <span className="font-mono font-bold text-teal-700 tabular-nums">{pct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full bg-[#20C997]" style={{ width: `${pct}%` }} />
                </div>
                <div className="flex justify-between text-slate-500 tabular-nums">
                  <span>
                    Submitted: {summary?.completedSubjects ?? 0} / {cls.subjectIds.length}
                  </span>
                  <span>Students: {summary?.totalStudents ?? 0}</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Class Teacher: <strong className="text-slate-700">{ctStaff?.fullName || 'Unassigned'}</strong>
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
