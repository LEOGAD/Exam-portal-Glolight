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

export function readResizedImageDataUrl(file: File, maxDim = 480): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      if (!rawDataUrl.startsWith('data:image/')) {
        resolve(rawDataUrl.slice(0, 145000));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        if (scale >= 1 && rawDataUrl.length < 140_000) {
          resolve(rawDataUrl);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl.slice(0, 145000));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let out = canvas.toDataURL('image/png');
        if (out.length > 140_000) {
          out = canvas.toDataURL('image/jpeg', 0.8);
        }
        if (out.length > 140_000) {
          out = canvas.toDataURL('image/jpeg', 0.6);
        }
        resolve(out.length < rawDataUrl.length || rawDataUrl.length > 140_000 ? out : rawDataUrl);
      };
      img.onerror = () => resolve(rawDataUrl.length <= 145_000 ? rawDataUrl : '');
      img.src = rawDataUrl;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}
