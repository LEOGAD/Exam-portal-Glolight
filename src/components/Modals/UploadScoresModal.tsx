import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  ScanText,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { usePortal } from '../../context/PortalContext';
import { StudentScoreEntry } from '../../types/portal';
import {
  doesStudentOfferSubject,
  getStudentFullName,
  isClassResultGenerated,
} from '../../utils/examEngine';
import {
  compressDataUrlForVision,
  ExtractedPhotoScoreEntry,
  extractScoresFromPhotosApi,
  PreparedScorePhoto,
  preparePhotoFromFile,
  ResolvedPhotoScoreRow,
  resolvePhotoScoreEntries,
} from '../../utils/scoreImport';

interface UploadScoresModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Single student ID whose full multi-subject score photo is being uploaded */
  studentId: string;
  /** Class ID of that student */
  classId: string;
  /** Optional callback after scores are applied across subjects so any open sheet can sync */
  onScoresApplied?: (
    appliedBySubject: Record<string, Record<string, Partial<StudentScoreEntry>>>,
    savedStatus: 'Draft' | 'Submitted'
  ) => void;
}

export const UploadScoresModal: React.FC<UploadScoresModalProps> = ({
  isOpen,
  onClose,
  studentId,
  classId,
  onScoresApplied,
}) => {
  const { db, session, currentStaff, bulkApplyUploadedScores, showToast } = usePortal();

  const isAdmin = session?.role === 'admin';
  const activeSession = db.schoolInfo.activeSession;
  const activeTerm = db.schoolInfo.activeTerm;

  const [photos, setPhotos] = useState<PreparedScorePhoto[]>([]);
  const [zoomPhotoUrl, setZoomPhotoUrl] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState('');
  const [extractedEntries, setExtractedEntries] = useState<ExtractedPhotoScoreEntry[]>([]);
  const [hasScanned, setHasScanned] = useState(false);

  // Live Camera Snap State
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraOpen(false);
    setCameraError('');
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    setPhotos([]);
    setZoomPhotoUrl(null);
    setExtractedEntries([]);
    setExtractError('');
    setHasScanned(false);
  }, [isOpen, studentId, classId, stopCamera]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
      }
    };
  }, []);

  const targetClass = useMemo(
    () => db.classes.find((c) => c.id === classId),
    [db.classes, classId]
  );

  const targetStudent = useMemo(
    () => db.students.find((s) => s.id === studentId),
    [db.students, studentId]
  );

  const editableSubjectsForStudent = useMemo(() => {
    if (!targetClass || !targetStudent) return [];
    const isClassTeacher = Boolean(
      currentStaff &&
        db.classTeacherAllocations.some(
          (ct) => ct.classId === targetClass.id && ct.staffId === currentStaff.id
        )
    );
    return targetClass.subjectIds
      .map((sid) => db.subjects.find((s) => s.id === sid))
      .filter((sub): sub is NonNullable<typeof sub> => {
        if (!sub) return false;
        if (!doesStudentOfferSubject(targetStudent, targetClass, sub.id)) return false;
        if (isAdmin || isClassTeacher) return true;
        const alloc = db.subjectAllocations.find(
          (a) => a.classId === targetClass.id && a.subjectId === sub.id
        );
        return Boolean(currentStaff && alloc?.staffId === currentStaff.id);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [
    targetClass,
    targetStudent,
    db.subjects,
    db.classTeacherAllocations,
    db.subjectAllocations,
    isAdmin,
    currentStaff,
  ]);

  const componentsForClass = useMemo(() => {
    if (targetClass) {
      return db.scoreSettings[targetClass.group] || db.scoreSettings.PRIMARY;
    }
    return db.scoreSettings.PRIMARY;
  }, [targetClass, db.scoreSettings]);

  const handleOpenCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      mobileCameraInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      mobileCameraInputRef.current?.click();
    }
  };

  const handleSnapFromLiveCamera = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Camera is still initializing. Please wait a second and try again.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    try {
      const prepared = await compressDataUrlForVision(
        dataUrl,
        `snap-${new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })}.jpg`
      );
      setPhotos((prev) => [...prev, prepared].slice(0, 4));
      stopCamera();
      setExtractError('');
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Unable to capture photo.');
    }
  };

  const handlePhotoFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setExtractError('');
    const remainingSlots = Math.max(0, 4 - photos.length);
    const chosen = Array.from(fileList).slice(0, remainingSlots);
    try {
      const prepared = await Promise.all(chosen.map((f) => preparePhotoFromFile(f)));
      setPhotos((prev) => [...prev, ...prepared].slice(0, 4));
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Unable to load selected photo(s).');
    } finally {
      e.target.value = '';
    }
  };

  const handleRemovePhoto = (photoId: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
  };

  const handleScanPhotos = async () => {
    if (!targetStudent || !targetClass) return;
    if (photos.length === 0) {
      setExtractError('Snap or upload at least one picture of this student’s score sheet first.');
      return;
    }
    setExtracting(true);
    setExtractError('');
    try {
      const fullName = getStudentFullName(targetStudent);
      const knownSubjects = editableSubjectsForStudent.map((s) => ({
        name: s.name,
        shortForm: s.shortForm,
      }));

      const res = await extractScoresFromPhotosApi({
        photos,
        className: targetClass.name,
        studentName: fullName,
        regNo: targetStudent.serialNumber,
        components: componentsForClass,
        knownStudents: [{ serialNumber: targetStudent.serialNumber, fullName }],
        knownSubjects,
      });

      if (!res.ok) {
        setExtractError(res.error || 'Could not read scores from the uploaded picture.');
        setExtracting(false);
        return;
      }

      const list = res.entries || [];
      setExtractedEntries(list);
      setHasScanned(true);
      if (list.length === 0) {
        setExtractError(
          'No subject scores were detected in the picture. Try taking a clearer, well-lit photo or add a subject row manually below.'
        );
      }
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Failed to analyze photo.');
    } finally {
      setExtracting(false);
    }
  };

  const updateExtractedEntry = (
    entryId: string,
    patch: Partial<ExtractedPhotoScoreEntry>
  ) => {
    setExtractedEntries((prev) =>
      prev.map((item) => (item.id === entryId ? { ...item, ...patch } : item))
    );
  };

  const removeExtractedEntry = (entryId: string) => {
    setExtractedEntries((prev) => prev.filter((item) => item.id !== entryId));
  };

  const addBlankExtractedEntry = () => {
    setExtractedEntries((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}`,
        regNo: targetStudent?.serialNumber || '',
        studentName: targetStudent ? getStudentFullName(targetStudent) : '',
        className: targetClass?.name || '',
        subjectName: '',
        overrideSubjectId: editableSubjectsForStudent[0]?.id,
      },
    ]);
    setHasScanned(true);
  };

  const resolvedRows: ResolvedPhotoScoreRow[] = useMemo(() => {
    if (extractedEntries.length === 0) return [];
    return resolvePhotoScoreEntries({
      db,
      session: activeSession,
      term: activeTerm,
      isAdmin,
      currentStaff,
      entries: extractedEntries,
      fixedClassId: classId,
      fixedStudentId: studentId,
    });
  }, [extractedEntries, db, activeSession, activeTerm, isAdmin, currentStaff, classId, studentId]);

  const summary = useMemo(() => {
    const matched = resolvedRows.filter((r) => r.status === 'matched');
    const blocked = resolvedRows.filter((r) => r.status === 'blocked');
    const unmatched = resolvedRows.filter((r) => r.status === 'unmatched');
    return { matched, blocked, unmatched };
  }, [resolvedRows]);

  const handleApplyScores = (status: 'Draft' | 'Submitted') => {
    if (!targetStudent || !targetClass) return;
    if (summary.matched.length === 0) {
      showToast('No matched subject scores ready to add yet.', 'error');
      return;
    }

    const items = summary.matched
      .filter((r) => r.student && r.schoolClass && r.subject)
      .map((r) => ({
        classId: r.schoolClass!.id,
        subjectId: r.subject!.id,
        studentId: r.student!.id,
        entry: r.parsedPatch,
      }));

    const result = bulkApplyUploadedScores(activeSession, activeTerm, items, status);
    if (result.appliedCount > 0) {
      if (onScoresApplied) {
        const appliedBySubject: Record<string, Record<string, Partial<StudentScoreEntry>>> = {};
        for (const item of items) {
          if (!appliedBySubject[item.subjectId]) {
            appliedBySubject[item.subjectId] = {};
          }
          appliedBySubject[item.subjectId][item.studentId] = item.entry;
        }
        onScoresApplied(appliedBySubject, status);
      }
      onClose();
    }
  };

  if (!isOpen || !targetStudent || !targetClass) return null;

  const studentName = getStudentFullName(targetStudent);
  const isClassGenerated = isClassResultGenerated(db, activeSession, activeTerm, targetClass.id);
  const isStaffScoreEntryLocked = !isAdmin && db.staffSettings.scoreEntryLocked;
  const isBlockedForEdit = isClassGenerated || isStaffScoreEntryLocked;
  const enabledComps = componentsForClass.filter((c) => c.enabled);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 sm:p-5">
      <div className="flex h-[95vh] sm:h-auto sm:max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl sm:rounded-xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-bold text-slate-800 flex items-center gap-2 truncate">
              <Camera className="h-4 w-4 text-teal-600 shrink-0" />
              Upload Score Sheet Photo · {studentName}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 truncate">
              {targetClass.name} · {editableSubjectsForStudent.length} offered subject(s) ·{' '}
              {activeSession} · {activeTerm}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Student Target Card */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/60 px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-white">
                <User className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">{studentName}</p>
                <p className="font-mono text-[11px] text-slate-600">
                  {targetStudent.serialNumber} · {targetClass.name} · All Offered Subjects
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-teal-800">
              Subjects detected from photo will fill each subject for this student
            </span>
          </div>

          {isBlockedForEdit && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              {isClassGenerated
                ? `${targetClass.name} result is already generated and locked.`
                : 'Score entry is currently locked by the Administrator.'}
            </div>
          )}

          {/* Live Camera Viewfinder */}
          {cameraOpen && (
            <div className="rounded-xl border border-slate-200 bg-slate-950 p-3 space-y-3">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full max-h-[340px] rounded-lg object-contain bg-black"
              />
              {cameraError && (
                <p className="text-xs text-rose-400 text-center">{cameraError}</p>
              )}
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  Cancel Camera
                </button>
                <button
                  type="button"
                  onClick={handleSnapFromLiveCamera}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#20C997] px-5 py-2 text-xs font-bold text-white hover:bg-[#17b083] cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  Snap Photo
                </button>
              </div>
            </div>
          )}

          {/* Photo Capture / Upload Bar */}
          {!cameraOpen && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleOpenCamera}
                  disabled={photos.length >= 4 || isBlockedForEdit}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-[#20C997] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#17b083] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  Snap Photo
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  disabled={photos.length >= 4 || isBlockedForEdit}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ImagePlus className="h-4 w-4 text-teal-600" />
                  Upload Picture(s)
                </button>

                <input
                  ref={mobileCameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoFilesSelected}
                  className="hidden"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoFilesSelected}
                  className="hidden"
                />
              </div>

              <p className="text-center text-[11px] text-slate-500">
                Snap or upload photos of {studentName}&apos;s full score sheet showing all subjects
                to automatically detect each subject and add the scores
              </p>

              {/* Selected Photo Thumbnails */}
              {photos.length > 0 && (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {photos.map((photo, index) => (
                      <div
                        key={photo.id}
                        className="group relative overflow-hidden rounded-lg border border-slate-200 bg-white"
                      >
                        <img
                          src={photo.previewUrl}
                          alt={`Student score sheet ${index + 1}`}
                          onClick={() => setZoomPhotoUrl(photo.previewUrl)}
                          className="h-24 w-full object-cover cursor-zoom-in"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(photo.id)}
                          title="Remove photo"
                          className="absolute right-1.5 top-1.5 rounded-md bg-slate-900/75 p-1 text-white hover:bg-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">
                      {photos.length} photo{photos.length === 1 ? '' : 's'} attached · Click a photo
                      to zoom
                    </span>
                    <button
                      type="button"
                      disabled={extracting || isBlockedForEdit}
                      onClick={handleScanPhotos}
                      className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {extracting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Detecting Subjects &amp; Scores...
                        </>
                      ) : (
                        <>
                          <ScanText className="h-4 w-4" />
                          Read All Subject Scores from Photo
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {extractError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
              <span>{extractError}</span>
            </div>
          )}

          {/* Extracted & Editable Verification Table */}
          {hasScanned && (
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 tabular-nums">
                  <span className="font-semibold text-slate-800">
                    Detected Subject Scores for {studentName} ({resolvedRows.length})
                  </span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="font-semibold text-emerald-700">
                    {summary.matched.length} Ready
                  </span>
                  {summary.unmatched.length > 0 && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-semibold text-amber-700">
                        {summary.unmatched.length} Needs Subject
                      </span>
                    </>
                  )}
                  {summary.blocked.length > 0 && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-semibold text-rose-600">
                        {summary.blocked.length} Blocked
                      </span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={addBlankExtractedEntry}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  + Add Subject Score
                </button>
              </div>

              {resolvedRows.length > 0 && (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2.5 px-3">Detected Subject</th>
                        {enabledComps.map((c) => (
                          <th key={c.key} className="py-2.5 px-2 text-center">
                            {c.label}
                            <span className="block text-[10px] font-normal text-slate-400">
                              /{c.max}
                            </span>
                          </th>
                        ))}
                        <th className="py-2.5 px-2 text-center">Total</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-2 text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {resolvedRows.map((row) => (
                        <tr
                          key={row.entry.id}
                          className={
                            row.status === 'matched'
                              ? 'hover:bg-slate-50/70'
                              : row.status === 'blocked'
                                ? 'bg-rose-50/40'
                                : 'bg-amber-50/40'
                          }
                        >
                          <td className="py-2 px-3 min-w-[180px]">
                            <select
                              value={row.entry.overrideSubjectId || row.subject?.id || ''}
                              onChange={(e) =>
                                updateExtractedEntry(row.entry.id, {
                                  overrideSubjectId: e.target.value || undefined,
                                })
                              }
                              className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
                            >
                              <option value="">
                                {row.entry.subjectName
                                  ? `Pick subject (read: "${row.entry.subjectName}")`
                                  : 'Select subject...'}
                              </option>
                              {editableSubjectsForStudent.map((sub) => (
                                <option key={sub.id} value={sub.id}>
                                  {sub.name}
                                </option>
                              ))}
                            </select>
                          </td>

                          {enabledComps.map((comp) => {
                            const currentVal = row.entry[comp.key];
                            return (
                              <td key={comp.key} className="py-2 px-1.5 text-center">
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  max={comp.max}
                                  step="0.5"
                                  placeholder="-"
                                  value={currentVal === undefined ? '' : currentVal}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    updateExtractedEntry(row.entry.id, {
                                      [comp.key]:
                                        raw === ''
                                          ? undefined
                                          : Math.min(comp.max, Math.max(0, Number(raw) || 0)),
                                    });
                                  }}
                                  className="w-16 rounded border border-slate-200 bg-white px-2 py-1 text-center font-mono text-xs font-semibold text-slate-800 focus:border-teal-500 focus:outline-none"
                                />
                              </td>
                            );
                          })}

                          <td className="py-2 px-2 text-center font-mono font-bold text-slate-900">
                            {row.status === 'matched' ? `${row.total} (${row.grade})` : '—'}
                          </td>

                          <td className="py-2 px-3 min-w-[150px]">
                            {row.status === 'matched' ? (
                              <span className="text-emerald-700 font-medium">
                                Ready
                                {row.clampedNotes.length > 0
                                  ? ` · ${row.clampedNotes.join(', ')}`
                                  : ''}
                              </span>
                            ) : (
                              <span
                                className={
                                  row.status === 'blocked'
                                    ? 'text-rose-700 font-medium'
                                    : 'text-amber-700 font-medium'
                                }
                              >
                                {row.reason}
                              </span>
                            )}
                          </td>

                          <td className="py-2 px-2 text-right">
                            <button
                              type="button"
                              onClick={() => removeExtractedEntry(row.entry.id)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                              title="Remove row"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Zoom Photo Lightbox */}
        {zoomPhotoUrl && (
          <div
            onClick={() => setZoomPhotoUrl(null)}
            className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/80 p-4 cursor-zoom-out"
          >
            <img
              src={zoomPhotoUrl}
              alt="Zoomed student score sheet"
              className="max-h-[90vh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
            />
          </div>
        )}

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="text-xs text-slate-500">
            {summary.matched.length > 0
              ? `${summary.matched.length} subject score(s) ready to save for ${studentName}.`
              : `Snap or upload ${studentName}’s full score sheet, then click Read All Subject Scores from Photo.`}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={summary.matched.length === 0 || isBlockedForEdit}
              onClick={() => handleApplyScores('Draft')}
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Add to All Subjects (Draft)
            </button>
            <button
              type="button"
              disabled={summary.matched.length === 0 || isBlockedForEdit}
              onClick={() => handleApplyScores('Submitted')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#20C997] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17b083] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Add &amp; Submit All
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
