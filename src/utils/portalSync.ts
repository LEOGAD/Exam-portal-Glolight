import { PortalDatabase, Staff } from '../types/portal';

// Pure-JS SHA-256 fallback in case crypto.subtle is unavailable on non-HTTPS origins
function sha256Fallback(ascii: string): string {
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';
  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  let msg = ascii + '\x80';
  while ((msg.length % 64) - 56) msg += '\x00';
  for (let i = 0; i < msg.length; i++) {
    const j = msg.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export async function hashPasswordSha256(password: string): Promise<string> {
  const clean = password.trim();
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const bytes = new TextEncoder().encode(clean);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback to pure-JS SHA-256
  }
  const utf8 = unescape(encodeURIComponent(clean));
  return sha256Fallback(utf8);
}

function encodeBase64Url(json: string): string {
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(b64: string): string {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export interface StaffInviteBundle {
  v: 1;
  staff: Staff;
  schoolInfo: PortalDatabase['schoolInfo'];
  classes: PortalDatabase['classes'];
  subjects: PortalDatabase['subjects'];
  students: PortalDatabase['students'];
  subjectAllocations: PortalDatabase['subjectAllocations'];
  classTeacherAllocations: PortalDatabase['classTeacherAllocations'];
  scoreSettings: PortalDatabase['scoreSettings'];
  gradeSettings: PortalDatabase['gradeSettings'];
  specialGradeSettings?: PortalDatabase['specialGradeSettings'];
  staffSettings: PortalDatabase['staffSettings'];
  headSettings: PortalDatabase['headSettings'];
  scoreSheets?: PortalDatabase['scoreSheets'];
}

export async function buildStaffInviteUrl(
  db: PortalDatabase,
  staff: Staff,
  baseOrigin?: string
): Promise<string> {
  const passwordHash = staff.password
    ? await hashPasswordSha256(staff.password)
    : staff.passwordHash || '';

  // Never include plaintext password or heavy base64 images inside invite URL
  const safeStaff: Staff = {
    ...staff,
    password: '',
    passwordHash,
  };

  const compactStudents = db.students.map((stu) => ({
    ...stu,
    passportUrl: '',
  }));

  const compactSchoolInfo = {
    ...db.schoolInfo,
    logoUrl: '',
    stampUrl: '',
  };

  const bundle: StaffInviteBundle = {
    v: 1,
    staff: safeStaff,
    schoolInfo: compactSchoolInfo,
    classes: db.classes,
    subjects: db.subjects,
    students: compactStudents,
    subjectAllocations: db.subjectAllocations,
    classTeacherAllocations: db.classTeacherAllocations,
    scoreSettings: db.scoreSettings,
    gradeSettings: db.gradeSettings,
    specialGradeSettings: db.specialGradeSettings,
    staffSettings: db.staffSettings,
    headSettings: db.headSettings,
  };

  const fullWithSheets: StaffInviteBundle = {
    ...bundle,
    scoreSheets: db.scoreSheets,
  };

  let encoded = encodeBase64Url(JSON.stringify(fullWithSheets));
  if (encoded.length > 32000) {
    encoded = encodeBase64Url(JSON.stringify(bundle));
  }

  const origin =
    baseOrigin || (typeof window !== 'undefined' ? window.location.origin : '');
  return `${origin}/#staff-invite=${encoded}`;
}

export function parseStaffInviteHash(hash: string): StaffInviteBundle | null {
  try {
    if (!hash || !hash.includes('staff-invite=')) return null;
    const raw = hash.split('staff-invite=')[1]?.split('&')[0];
    if (!raw) return null;
    const json = decodeBase64Url(raw);
    const parsed = JSON.parse(json) as StaffInviteBundle;
    if (parsed && parsed.v === 1 && parsed.staff && parsed.staff.id) {
      return parsed;
    }
  } catch {
    // Malformed invite hash
  }
  return null;
}

function encodeCanvasAtQuality(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  preferredMime: 'image/png' | 'image/jpeg',
  quality: number
): string {
  const candidates: string[] = [];
  try {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) {
      candidates.push(webp);
    }
  } catch {
    // WebP encoding unsupported in this browser
  }

  if (preferredMime === 'image/jpeg') {
    const jpg = canvas.toDataURL('image/jpeg', quality);
    candidates.push(jpg);
    return candidates.reduce((best, cur) => (cur.length < best.length ? cur : best), jpg);
  }

  let hasTransparency = false;
  try {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < imgData.length; i += 16) {
      if (imgData[i] < 245) {
        hasTransparency = true;
        break;
      }
    }
  } catch {
    // Assume opaque fallback
  }

  if (!hasTransparency) {
    candidates.push(canvas.toDataURL('image/jpeg', Math.min(0.55, quality + 0.08)));
  }
  const pngOut = canvas.toDataURL('image/png');
  candidates.push(pngOut);
  return candidates.reduce((best, cur) => (cur.length < best.length ? cur : best), pngOut);
}

export type ImageCropMode = 'contain' | 'passport';

function compressImageToTarget(
  img: HTMLImageElement,
  maxDim: number,
  maxChars: number,
  preferredMime: 'image/png' | 'image/jpeg',
  cropMode: ImageCropMode = 'contain'
): string {
  const steps: { dimScale: number; quality: number }[] = [
    { dimScale: 1, quality: 0.92 },
    { dimScale: 1, quality: 0.85 },
    { dimScale: 1, quality: 0.75 },
    { dimScale: 0.9, quality: 0.65 },
  ];

  const rawW = img.width || 1;
  const rawH = img.height || 1;
  const usePassportCrop = cropMode === 'passport';
  const sSize = usePassportCrop ? Math.min(rawW, rawH) : 0;
  const sx = usePassportCrop ? Math.max(0, Math.round((rawW - sSize) / 2)) : 0;
  const sy = usePassportCrop
    ? rawH > rawW
      ? Math.max(0, Math.round((rawH - sSize) * 0.08))
      : 0
    : 0;
  const sw = usePassportCrop ? sSize : rawW;
  const sh = usePassportCrop ? sSize : rawH;

  let smallest = '';
  for (const step of steps) {
    const targetDim = Math.max(260, Math.round(maxDim * step.dimScale));
    const scale = Math.min(1.5, targetDim / Math.max(sw, sh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) break;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (preferredMime === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (usePassportCrop && 'filter' in ctx) {
      ctx.filter = 'contrast(1.08) saturate(1.05) brightness(1.02)';
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    if (usePassportCrop && 'filter' in ctx) {
      ctx.filter = 'none';
    }
    const out = encodeCanvasAtQuality(canvas, ctx, preferredMime, step.quality);
    if (!smallest || out.length < smallest.length) {
      smallest = out;
    }
    if (smallest.length <= maxChars) {
      return smallest;
    }
  }
  return smallest;
}

export function readResizedImageDataUrl(
  file: File,
  maxDim = 360,
  mimeType: 'image/png' | 'image/jpeg' = 'image/png',
  maxChars = 28_000,
  cropMode: ImageCropMode = 'contain'
): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      if (!rawDataUrl.startsWith('data:image/')) {
        resolve(rawDataUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const w = img.width || 1;
        const h = img.height || 1;
        const scale = Math.min(1.5, maxDim / Math.max(w, h));
        const nearlySquare = Math.abs(w - h) <= Math.max(w, h) * 0.12;
        if (
          scale >= 1 &&
          rawDataUrl.length <= maxChars &&
          (cropMode !== 'passport' || nearlySquare)
        ) {
          resolve(rawDataUrl);
          return;
        }
        const out = compressImageToTarget(img, maxDim, maxChars, mimeType, cropMode);
        if (cropMode === 'passport' && out && out.length <= maxChars * 1.35) {
          resolve(out);
          return;
        }
        resolve(out && out.length < rawDataUrl.length ? out : rawDataUrl);
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

export function shrinkOversizedDataUrl(
  rawDataUrl: string,
  maxDim = 180,
  maxChars = 10_000,
  mimeType: 'image/jpeg' | 'image/png' = 'image/jpeg',
  cropMode: ImageCropMode = 'contain'
): Promise<string> {
  if (!rawDataUrl || rawDataUrl.length <= maxChars || !rawDataUrl.startsWith('data:image/')) {
    return Promise.resolve(rawDataUrl);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const out = compressImageToTarget(img, maxDim, maxChars, mimeType, cropMode);
      resolve(out && out.length < rawDataUrl.length ? out : rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA);
  const keysB = Object.keys(objB);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i];
    if (!Object.prototype.hasOwnProperty.call(objB, k)) return false;
    if (!deepEqual(objA[k], objB[k])) return false;
  }
  return true;
}

function mergeScoreSheetsMap(
  baseMap: PortalDatabase['scoreSheets'] | null,
  localMap: PortalDatabase['scoreSheets'],
  remoteMap: PortalDatabase['scoreSheets'],
  preferLocal: boolean
): PortalDatabase['scoreSheets'] {
  const keys = new Set([
    ...Object.keys(baseMap || {}),
    ...Object.keys(localMap || {}),
    ...Object.keys(remoteMap || {}),
  ]);
  const out: PortalDatabase['scoreSheets'] = {};
  for (const k of keys) {
    const b = baseMap ? baseMap[k] : undefined;
    const l = localMap?.[k];
    const r = remoteMap?.[k];

    if (!baseMap) {
      if (l && !r) {
        out[k] = l;
        continue;
      }
      if (!l && r) {
        out[k] = r;
        continue;
      }
    }

    const lChanged = baseMap ? !deepEqual(l, b) : Boolean(l);
    const rChanged = baseMap ? !deepEqual(r, b) : Boolean(r);

    if (lChanged && !rChanged) {
      if (l) out[k] = l;
    } else if (!lChanged && rChanged) {
      if (r) out[k] = r;
    } else if (lChanged && rChanged) {
      if (l && r) {
        const studentIds = new Set([
          ...Object.keys(b?.scores || {}),
          ...Object.keys(l.scores || {}),
          ...Object.keys(r.scores || {}),
        ]);
        const mergedScores: PortalDatabase['scoreSheets'][string]['scores'] = {};
        for (const sid of studentIds) {
          const bs = b?.scores?.[sid];
          const ls = l.scores?.[sid];
          const rs = r.scores?.[sid];
          if (!baseMap) {
            if (ls && !rs) {
              mergedScores[sid] = ls;
              continue;
            }
            if (!ls && rs) {
              mergedScores[sid] = rs;
              continue;
            }
          }
          const lsChanged = baseMap ? !deepEqual(ls, bs) : Boolean(ls);
          const rsChanged = baseMap ? !deepEqual(rs, bs) : Boolean(rs);
          const lsHasScore =
            ls &&
            ((Number(ls.ca1) || 0) > 0 ||
              (Number(ls.ca2) || 0) > 0 ||
              (Number(ls.ca3) || 0) > 0 ||
              (Number(ls.exam) || 0) > 0);
          const rsHasScore =
            rs &&
            ((Number(rs.ca1) || 0) > 0 ||
              (Number(rs.ca2) || 0) > 0 ||
              (Number(rs.ca3) || 0) > 0 ||
              (Number(rs.exam) || 0) > 0);

          if (lsChanged && !rChanged) {
            if (ls) mergedScores[sid] = ls;
          } else if (!lChanged && rsChanged) {
            if (rs) mergedScores[sid] = rs;
          } else if (!lsHasScore && rsHasScore && rs) {
            // Strict rule: never overwrite existing non-zero scores with empty or zero entries
            mergedScores[sid] = rs;
          } else if (lsHasScore && !rsHasScore && ls) {
            mergedScores[sid] = ls;
          } else {
            const pick = preferLocal ? ls : rs;
            if (pick) mergedScores[sid] = pick;
          }
        }
        const winner = preferLocal ? l : r;
        const nextStatus =
          l.status === 'Submitted' || r.status === 'Submitted'
            ? 'Submitted'
            : l.status === 'Draft' || r.status === 'Draft'
              ? 'Draft'
              : winner.status;
        out[k] = {
          ...winner,
          status: nextStatus,
          scores: mergedScores,
        };
      } else {
        const pick = preferLocal ? l : r;
        if (pick) out[k] = pick;
      }
    } else {
      const pick = r || l;
      if (pick) out[k] = pick;
    }
  }
  return out;
}

function mergeExtraSheetsMap(
  baseMap: PortalDatabase['extraSheets'] | null,
  localMap: PortalDatabase['extraSheets'],
  remoteMap: PortalDatabase['extraSheets'],
  preferLocal: boolean
): PortalDatabase['extraSheets'] {
  const keys = new Set([
    ...Object.keys(baseMap || {}),
    ...Object.keys(localMap || {}),
    ...Object.keys(remoteMap || {}),
  ]);
  const out: PortalDatabase['extraSheets'] = {};
  for (const k of keys) {
    const b = baseMap ? baseMap[k] : undefined;
    const l = localMap?.[k];
    const r = remoteMap?.[k];

    if (!baseMap) {
      if (l && !r) {
        out[k] = l;
        continue;
      }
      if (!l && r) {
        out[k] = r;
        continue;
      }
    }

    const lChanged = baseMap ? !deepEqual(l, b) : Boolean(l);
    const rChanged = baseMap ? !deepEqual(r, b) : Boolean(r);

    if (lChanged && !rChanged) {
      if (l) out[k] = l;
    } else if (!lChanged && rChanged) {
      if (r) out[k] = r;
    } else if (lChanged && rChanged) {
      if (l && r) {
        const studentIds = new Set([
          ...Object.keys(b?.scores || {}),
          ...Object.keys(l.scores || {}),
          ...Object.keys(r.scores || {}),
        ]);
        const mergedScores: Record<string, number> = {};
        for (const sid of studentIds) {
          const bs = b?.scores?.[sid];
          const ls = l.scores?.[sid];
          const rs = r.scores?.[sid];
          if (!baseMap) {
            if (ls !== undefined && rs === undefined) {
              mergedScores[sid] = ls;
              continue;
            }
            if (ls === undefined && rs !== undefined) {
              mergedScores[sid] = rs;
              continue;
            }
          }
          const lsChanged = baseMap ? ls !== bs : ls !== undefined;
          const rsChanged = baseMap ? rs !== bs : rs !== undefined;
          if (lsChanged && !rsChanged) {
            if (ls !== undefined) mergedScores[sid] = ls;
          } else if (!lsChanged && rsChanged) {
            if (rs !== undefined) mergedScores[sid] = rs;
          } else {
            const pick = preferLocal ? ls : rs;
            if (pick !== undefined) mergedScores[sid] = pick;
          }
        }
        const winner = preferLocal ? l : r;
        out[k] = { ...winner, scores: mergedScores };
      } else {
        const pick = preferLocal ? l : r;
        if (pick) out[k] = pick;
      }
    } else {
      const pick = r || l;
      if (pick) out[k] = pick;
    }
  }
  return out;
}

function mergeRecordMap<T>(
  baseMap: Record<string, T> | null,
  localMap: Record<string, T>,
  remoteMap: Record<string, T>,
  preferLocal: boolean
): Record<string, T> {
  const keys = new Set([
    ...Object.keys(baseMap || {}),
    ...Object.keys(localMap || {}),
    ...Object.keys(remoteMap || {}),
  ]);
  const out: Record<string, T> = {};
  for (const k of keys) {
    const b = baseMap ? baseMap[k] : undefined;
    const l = localMap?.[k];
    const r = remoteMap?.[k];

    if (!baseMap) {
      if (l !== undefined && r === undefined) {
        out[k] = l;
        continue;
      }
      if (l === undefined && r !== undefined) {
        out[k] = r;
        continue;
      }
      const pick = preferLocal ? l : r;
      if (pick !== undefined) out[k] = pick;
      continue;
    }

    const lChanged = !deepEqual(l, b);
    const rChanged = !deepEqual(r, b);

    if (lChanged && !rChanged) {
      if (l !== undefined) out[k] = l;
    } else if (!lChanged && rChanged) {
      if (r !== undefined) out[k] = r;
    } else if (lChanged && rChanged) {
      const pick = preferLocal ? l : r;
      if (pick !== undefined) out[k] = pick;
    } else {
      const pick = r !== undefined ? r : l;
      if (pick !== undefined) out[k] = pick;
    }
  }
  return out;
}

function mergeGeneratedResultsMap(
  baseMap: PortalDatabase['generatedResults'] | null,
  localMap: PortalDatabase['generatedResults'],
  remoteMap: PortalDatabase['generatedResults'],
  preferLocal: boolean
): PortalDatabase['generatedResults'] {
  const keys = new Set([
    ...Object.keys(baseMap || {}),
    ...Object.keys(localMap || {}),
    ...Object.keys(remoteMap || {}),
  ]);
  const out: PortalDatabase['generatedResults'] = {};
  const parseTs = (iso?: string) => {
    const t = iso ? Date.parse(iso) : NaN;
    return Number.isFinite(t) ? t : 0;
  };
  for (const k of keys) {
    const b = baseMap ? baseMap[k] : undefined;
    const l = localMap?.[k];
    const r = remoteMap?.[k];

    if (l && r) {
      if (baseMap) {
        const lChanged = !deepEqual(l, b);
        const rChanged = !deepEqual(r, b);
        if (lChanged && !rChanged) {
          out[k] = l;
          continue;
        }
        if (!lChanged && rChanged) {
          out[k] = r;
          continue;
        }
      }
      const lRev = l.rev || 0;
      const rRev = r.rev || 0;
      if (lRev !== rRev) {
        out[k] = lRev > rRev ? l : r;
        continue;
      }
      const lt = parseTs(l.generatedAt);
      const rt = parseTs(r.generatedAt);
      if (lt !== rt) {
        out[k] = lt > rt ? l : r;
      } else {
        out[k] = preferLocal ? l : r;
      }
      continue;
    }

    if (!baseMap) {
      const pick = l || r;
      if (pick) out[k] = pick;
      continue;
    }

    const lChanged = !deepEqual(l, b);
    const rChanged = !deepEqual(r, b);
    if (lChanged && !rChanged) {
      if (l) out[k] = l;
    } else if (!lChanged && rChanged) {
      if (r) out[k] = r;
    } else {
      const pick = preferLocal ? l : r;
      if (pick) out[k] = pick;
    }
  }
  return out;
}

function mergeSingleEntityClient<T extends { id: string }>(
  base: T | undefined,
  local: T,
  remote: T,
  preferLocal: boolean
): T {
  const winner = preferLocal ? { ...remote, ...local } : { ...local, ...remote };

  // Rule 1: Never drop a non-empty passportUrl with an empty string
  const lPass =
    'passportUrl' in local && typeof (local as Record<string, unknown>).passportUrl === 'string'
      ? ((local as Record<string, unknown>).passportUrl as string).trim()
      : '';
  const rPass =
    'passportUrl' in remote && typeof (remote as Record<string, unknown>).passportUrl === 'string'
      ? ((remote as Record<string, unknown>).passportUrl as string).trim()
      : '';
  if (lPass && !rPass) {
    (winner as Record<string, unknown>).passportUrl = (local as Record<string, unknown>).passportUrl;
  } else if (!lPass && rPass) {
    (winner as Record<string, unknown>).passportUrl = (remote as Record<string, unknown>).passportUrl;
  } else if (lPass && rPass) {
    (winner as Record<string, unknown>).passportUrl =
      preferLocal ? (local as Record<string, unknown>).passportUrl : (remote as Record<string, unknown>).passportUrl;
  }

  // Rule 2: Never drop excludedSubjectIds (students removed from offering an elective)
  const lExcl = Array.isArray((local as Record<string, unknown>).excludedSubjectIds)
    ? ((local as Record<string, unknown>).excludedSubjectIds as string[])
    : [];
  const rExcl = Array.isArray((remote as Record<string, unknown>).excludedSubjectIds)
    ? ((remote as Record<string, unknown>).excludedSubjectIds as string[])
    : [];
  if (lExcl.length > 0 || rExcl.length > 0) {
    (winner as Record<string, unknown>).excludedSubjectIds = Array.from(
      new Set([...lExcl, ...rExcl])
    );
  }

  // Rule 3: Never drop subjectIds on a class or student
  const lSub = Array.isArray((local as Record<string, unknown>).subjectIds)
    ? ((local as Record<string, unknown>).subjectIds as string[])
    : [];
  const rSub = Array.isArray((remote as Record<string, unknown>).subjectIds)
    ? ((remote as Record<string, unknown>).subjectIds as string[])
    : [];
  if (lSub.length > 0 || rSub.length > 0) {
    (winner as Record<string, unknown>).subjectIds = Array.from(new Set([...lSub, ...rSub]));
  }

  // Rule 4: Never drop subclasses on a class
  const lSubcls = Array.isArray((local as Record<string, unknown>).subclasses)
    ? ((local as Record<string, unknown>).subclasses as string[])
    : [];
  const rSubcls = Array.isArray((remote as Record<string, unknown>).subclasses)
    ? ((remote as Record<string, unknown>).subclasses as string[])
    : [];
  if (lSubcls.length > 0 || rSubcls.length > 0) {
    (winner as Record<string, unknown>).subclasses = Array.from(new Set([...lSubcls, ...rSubcls]));
  }

  // Rule 5: Never drop enabledTerms on a class
  const lTerms = Array.isArray((local as Record<string, unknown>).enabledTerms)
    ? ((local as Record<string, unknown>).enabledTerms as string[])
    : [];
  const rTerms = Array.isArray((remote as Record<string, unknown>).enabledTerms)
    ? ((remote as Record<string, unknown>).enabledTerms as string[])
    : [];
  if (lTerms.length > 0 || rTerms.length > 0) {
    (winner as Record<string, unknown>).enabledTerms = Array.from(new Set([...lTerms, ...rTerms]));
  }

  // Rule 6: Preserve non-empty profile strings over empty strings
  const stringKeys = ['email', 'phone', 'qualification', 'medicalInfo', 'dateOfBirth', 'address', 'branchName'];
  for (const sk of stringKeys) {
    const valL =
      typeof (local as Record<string, unknown>)[sk] === 'string'
        ? ((local as Record<string, unknown>)[sk] as string).trim()
        : '';
    const valR =
      typeof (remote as Record<string, unknown>)[sk] === 'string'
        ? ((remote as Record<string, unknown>)[sk] as string).trim()
        : '';
    if (valL && !valR) (winner as Record<string, unknown>)[sk] = (local as Record<string, unknown>)[sk];
    else if (!valL && valR) (winner as Record<string, unknown>)[sk] = (remote as Record<string, unknown>)[sk];
  }

  return winner;
}

function mergeEntityArray<T extends { id: string }>(
  baseArr: T[] | null,
  localArr: T[],
  remoteArr: T[],
  preferLocal: boolean
): T[] {
  const baseMap = baseArr ? new Map(baseArr.map((item) => [item.id, item])) : null;
  const localMap = new Map(localArr.map((item) => [item.id, item]));
  const remoteMap = new Map(remoteArr.map((item) => [item.id, item]));

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  for (const item of localArr) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      orderedIds.push(item.id);
    }
  }
  for (const item of remoteArr) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      orderedIds.push(item.id);
    }
  }

  const out: T[] = [];
  for (const id of orderedIds) {
    const b = baseMap?.get(id);
    const l = localMap.get(id);
    const r = remoteMap.get(id);

    if (l && r) {
      out.push(mergeSingleEntityClient(b, l, r, preferLocal));
    } else if (l && !r) {
      if (!baseMap || !b || !deepEqual(l, b)) {
        out.push(l);
      }
    } else if (!l && r) {
      if (!baseMap || !b || !deepEqual(r, b)) {
        out.push(r);
      }
    }
  }
  return out;
}

function pickField<T>(
  hasBase: boolean,
  baseVal: T | undefined,
  localVal: T,
  remoteVal: T,
  preferLocal: boolean
): T {
  if (!hasBase) {
    return preferLocal ? localVal : remoteVal;
  }
  const lChanged = !deepEqual(localVal, baseVal);
  const rChanged = !deepEqual(remoteVal, baseVal);
  if (lChanged && !rChanged) return localVal;
  if (!lChanged && rChanged) return remoteVal;
  if (lChanged && rChanged) return preferLocal ? localVal : remoteVal;
  return remoteVal;
}

export function mergePortalDatabases(
  base: PortalDatabase | null,
  local: PortalDatabase,
  remote: PortalDatabase,
  preferLocalOverride?: boolean
): PortalDatabase {
  const localTime = local.metaUpdatedAt || 0;
  const remoteTime = remote.metaUpdatedAt || 0;
  const preferLocal = preferLocalOverride ?? localTime >= remoteTime;
  const hasBase = Boolean(base);

  const merged: PortalDatabase = {
    metaUpdatedAt: Math.max(localTime, remoteTime, Date.now()),
    adminUsername: pickField(
      hasBase,
      base?.adminUsername,
      local.adminUsername,
      remote.adminUsername,
      preferLocal
    ),
    adminPassword: pickField(
      hasBase,
      base?.adminPassword,
      local.adminPassword,
      remote.adminPassword,
      preferLocal
    ),
    schoolInfo: pickField(
      hasBase,
      base?.schoolInfo,
      local.schoolInfo,
      remote.schoolInfo,
      preferLocal
    ),
    smsUnits: pickField(hasBase, base?.smsUnits, local.smsUnits, remote.smsUnits, preferLocal),
    classes: mergeEntityArray(
      base ? base.classes : null,
      local.classes,
      remote.classes,
      preferLocal
    ),
    subjects: mergeEntityArray(
      base ? base.subjects : null,
      local.subjects,
      remote.subjects,
      preferLocal
    ),
    students: mergeEntityArray(
      base ? base.students : null,
      local.students,
      remote.students,
      preferLocal
    ),
    parents: mergeEntityArray(
      base ? base.parents : null,
      local.parents,
      remote.parents,
      preferLocal
    ),
    staff: mergeEntityArray(base ? base.staff : null, local.staff, remote.staff, preferLocal),
    subjectAllocations: mergeEntityArray(
      base ? base.subjectAllocations : null,
      local.subjectAllocations,
      remote.subjectAllocations,
      preferLocal
    ),
    classTeacherAllocations: mergeEntityArray(
      base ? base.classTeacherAllocations : null,
      local.classTeacherAllocations,
      remote.classTeacherAllocations,
      preferLocal
    ),
    scoreSettings: pickField(
      hasBase,
      base?.scoreSettings,
      local.scoreSettings,
      remote.scoreSettings,
      preferLocal
    ),
    gradeSettings: pickField(
      hasBase,
      base?.gradeSettings,
      local.gradeSettings,
      remote.gradeSettings,
      preferLocal
    ),
    specialGradeSettings: pickField(
      hasBase,
      base?.specialGradeSettings,
      local.specialGradeSettings,
      remote.specialGradeSettings,
      preferLocal
    ),
    scoreSheets: mergeScoreSheetsMap(
      base ? base.scoreSheets : null,
      local.scoreSheets,
      remote.scoreSheets,
      preferLocal
    ),
    extraSheets: mergeExtraSheetsMap(
      base ? base.extraSheets : null,
      local.extraSheets,
      remote.extraSheets,
      preferLocal
    ),
    behaviours: mergeRecordMap(
      base ? base.behaviours : null,
      local.behaviours,
      remote.behaviours,
      preferLocal
    ),
    remarks: mergeRecordMap(
      base ? base.remarks : null,
      local.remarks,
      remote.remarks,
      preferLocal
    ),
    generatedResults: mergeGeneratedResultsMap(
      base ? base.generatedResults : null,
      local.generatedResults,
      remote.generatedResults,
      preferLocal
    ),
    staffSettings: pickField(
      hasBase,
      base?.staffSettings,
      local.staffSettings,
      remote.staffSettings,
      preferLocal
    ),
    headSettings: pickField(
      hasBase,
      base?.headSettings,
      local.headSettings,
      remote.headSettings,
      preferLocal
    ),
    posts: mergeEntityArray(base ? base.posts : null, local.posts, remote.posts, preferLocal),
    smsLogs: mergeEntityArray(
      base ? base.smsLogs : null,
      local.smsLogs,
      remote.smsLogs,
      preferLocal
    ),
    admissionInquiries: mergeEntityArray(
      base ? base.admissionInquiries : null,
      local.admissionInquiries,
      remote.admissionInquiries,
      preferLocal
    ),
    cbtAssessments: mergeEntityArray(
      base ? base.cbtAssessments : null,
      local.cbtAssessments,
      remote.cbtAssessments,
      preferLocal
    ),
    notifications: mergeEntityArray(
      base ? base.notifications : null,
      local.notifications,
      remote.notifications,
      preferLocal
    ),
    inventory: mergeEntityArray(
      base ? base.inventory : null,
      local.inventory,
      remote.inventory,
      preferLocal
    ),
    inventoryTransactions: mergeEntityArray(
      base ? base.inventoryTransactions : null,
      local.inventoryTransactions,
      remote.inventoryTransactions,
      preferLocal
    ),
    feeStructures: mergeEntityArray(
      base ? base.feeStructures : null,
      local.feeStructures,
      remote.feeStructures,
      preferLocal
    ),
    feePayments: mergeEntityArray(
      base ? base.feePayments : null,
      local.feePayments,
      remote.feePayments,
      preferLocal
    ),
    expenses: mergeEntityArray(
      base ? base.expenses : null,
      local.expenses,
      remote.expenses,
      preferLocal
    ),
  };

  return merged;
}

export function calculateDatabaseRichnessScore(
  db: Partial<PortalDatabase> | null | undefined
): number {
  if (!db) return 0;
  let score = 0;
  score += (db.students?.length || 0) * 10;
  score += (db.students?.filter((s) => Boolean(s.passportUrl))?.length || 0) * 50;
  score += (db.students?.filter((s) => Boolean(s.isSpecialStudent))?.length || 0) * 15;
  score +=
    (db.students?.filter((s) => s.excludedSubjectIds && s.excludedSubjectIds.length > 0)?.length || 0) * 25;
  score += (db.classes?.length || 0) * 20;
  score += (db.classes?.reduce((acc, c) => acc + (c.subjectIds?.length || 0), 0) || 0) * 5;
  score += (db.subjects?.length || 0) * 10;
  score += (db.staff?.length || 0) * 10;
  score += Object.keys(db.scoreSheets || {}).length * 15;
  const scoredEntries = Object.values(db.scoreSheets || {}).reduce((acc, sh) => {
    return (
      acc +
      Object.values(sh.scores || {}).filter(
        (e) => (e.ca1 || 0) > 0 || (e.ca2 || 0) > 0 || (e.ca3 || 0) > 0 || (e.exam || 0) > 0
      ).length
    );
  }, 0);
  score += scoredEntries * 5;
  score += Object.values(db.generatedResults || {}).filter((g) => g.status === 'Ready').length * 40;
  return score;
}
