import type { IncomingMessage, ServerResponse } from 'http';
import { GoogleGenAI, Type } from '@google/genai';

export const config = {
  maxDuration: 60,
};

interface ServerlessRequest extends IncomingMessage {
  body?: unknown;
}

interface ServerlessResponse extends ServerResponse {
  status?: (code: number) => ServerlessResponse;
  json?: (payload: unknown) => void;
}

interface ExtractRequestBody {
  images?: { mimeType?: string; data?: string }[];
  context?: {
    className?: string;
    subjectName?: string;
    studentName?: string;
    regNo?: string;
    components?: { key: string; label: string; max: number; enabled: boolean }[];
    knownStudents?: { serialNumber: string; fullName: string }[];
    knownSubjects?: { name: string; shortForm: string }[];
  };
}

function sendJson(res: ServerlessResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const statusFn = res.status;
  if (typeof statusFn === 'function') {
    const statusRes = statusFn.call(res, statusCode);
    const chainedJsonFn = statusRes?.json;
    if (typeof chainedJsonFn === 'function') {
      chainedJsonFn.call(statusRes, payload);
      return;
    }
  }
  const jsonFn = res.json;
  if (typeof jsonFn === 'function') {
    jsonFn.call(res, payload);
    return;
  }
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: ServerlessRequest): Promise<ExtractRequestBody | null> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body) as ExtractRequestBody;
      } catch {
        return null;
      }
    }
    if (Buffer.isBuffer(req.body)) {
      try {
        return JSON.parse(req.body.toString('utf8')) as ExtractRequestBody;
      } catch {
        return null;
      }
    }
    if (typeof req.body === 'object') {
      return req.body as ExtractRequestBody;
    }
  }

  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer | string) => {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as ExtractRequestBody);
      } catch {
        resolve(null);
      }
    });
    req.on('error', () => resolve(null));
  });
}

export default async function handler(
  req: ServerlessRequest,
  res: ServerlessResponse
): Promise<void> {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed. Use POST.' });
    return;
  }

  const apiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.PORTAL_GEMINI_KEY ||
    process.env.GOOGLE_AI_KEY ||
    process.env.API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ''
  ).trim();

  if (!apiKey) {
    sendJson(res, 503, {
      ok: false,
      error:
        'Photo score reading requires a Gemini API key. Add PORTAL_GEMINI_KEY (or GEMINI_API_KEY) in your project Environment Variables and redeploy.',
    });
    return;
  }

  const body = await readJsonBody(req);
  const images = Array.isArray(body?.images)
    ? body!.images.filter(
        (img) =>
          img &&
          typeof img.data === 'string' &&
          img.data.trim().length > 0 &&
          typeof img.mimeType === 'string'
      )
    : [];

  if (images.length === 0) {
    sendJson(res, 400, { ok: false, error: 'Please attach at least one score photo.' });
    return;
  }

  const ctx = body?.context || {};
  const enabledComps = (ctx.components || []).filter((c) => c.enabled);
  const compDesc =
    enabledComps.length > 0
      ? enabledComps.map((c) => `${c.key} = "${c.label}" (max ${c.max})`).join(', ')
      : 'ca1 (max 20), ca2 (max 20), exam (max 60)';

  const studentRosterHint =
    Array.isArray(ctx.knownStudents) && ctx.knownStudents.length > 0
      ? `Known students in this class:\n${ctx.knownStudents
          .slice(0, 120)
          .map((s) => `- ${s.serialNumber}: ${s.fullName}`)
          .join('\n')}`
      : '';

  const subjectRosterHint =
    Array.isArray(ctx.knownSubjects) && ctx.knownSubjects.length > 0
      ? `Known subjects: ${ctx.knownSubjects.map((s) => `${s.name} (${s.shortForm})`).join(', ')}`
      : '';

  const scopeHints = [
    ctx.className ? `Expected Class: ${ctx.className}` : '',
    ctx.subjectName ? `Expected Subject: ${ctx.subjectName}` : '',
    ctx.studentName
      ? `Expected Student: ${ctx.studentName}${ctx.regNo ? ` (${ctx.regNo})` : ''}`
      : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const promptText = [
    'You are an academic score-sheet OCR assistant for a school exam portal.',
    'Carefully inspect the attached photo(s) of a student report card, full score sheet, exam record, or handwritten/printed mark sheet.',
    'Extract every visible subject score entry for this student accurately. Do NOT invent or guess scores that are not visibly written in the image.',
    `Score component mapping for this school: ${compDesc}.`,
    scopeHints ? `Context: ${scopeHints}.` : '',
    subjectRosterHint,
    studentRosterHint,
    'Rules:',
    '1. Output ONE entry per subject row visible in the image, setting `subjectName` to the closest match from Known subjects above.',
    '2. Set `studentName` and `regNo` to the Expected Student if shown or implied by the sheet.',
    '3. Map each score column carefully (e.g., 1st CA / Test 1 -> ca1, 2nd CA / Test 2 -> ca2, 3rd CA -> ca3, Exam -> exam). If only one unsplit score is written without CA breakdown, put it in `exam` unless clearly labeled as CA/Test.',
    '4. If a score shows a fraction like "18/20", extract only the numerator 18.',
    '5. Leave unshown score components as null.',
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const imageParts = images.slice(0, 6).map((img) => ({
      inlineData: {
        mimeType: img.mimeType || 'image/jpeg',
        data: img.data!,
      },
    }));

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [...imageParts, { text: promptText }],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedClass: { type: Type.STRING, nullable: true },
            detectedSubject: { type: Type.STRING, nullable: true },
            entries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  regNo: { type: Type.STRING, nullable: true },
                  studentName: { type: Type.STRING, nullable: true },
                  className: { type: Type.STRING, nullable: true },
                  subjectName: { type: Type.STRING, nullable: true },
                  ca1: { type: Type.NUMBER, nullable: true },
                  ca2: { type: Type.NUMBER, nullable: true },
                  ca3: { type: Type.NUMBER, nullable: true },
                  exam: { type: Type.NUMBER, nullable: true },
                  note: { type: Type.STRING, nullable: true },
                },
              },
            },
          },
        },
      },
    });

    const rawJson = (response.text || '{}')
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const parsed = JSON.parse(rawJson || '{}') as {
      detectedClass?: string | null;
      detectedSubject?: string | null;
      entries?: {
        regNo?: string | null;
        studentName?: string | null;
        className?: string | null;
        subjectName?: string | null;
        ca1?: number | null;
        ca2?: number | null;
        ca3?: number | null;
        exam?: number | null;
        note?: string | null;
      }[];
    };

    sendJson(res, 200, {
      ok: true,
      detectedClass: parsed.detectedClass || null,
      detectedSubject: parsed.detectedSubject || null,
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to extract scores from photo.';
    const statusCode =
      msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')
        ? 403
        : msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 500;
    const friendlyError =
      statusCode === 403
        ? 'Gemini API key permission error. Please check your API key in Settings > Secrets / Environment Variables.'
        : statusCode === 429
          ? 'Rate limit reached while reading photo scores. Please wait a moment and try again.'
          : msg;
    sendJson(res, statusCode, { ok: false, error: friendlyError });
  }
}
