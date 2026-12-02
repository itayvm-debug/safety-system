/**
 * Browser uploads — one path for every screen that sends a file (2026-12-02).
 *
 * Owner report (Android, new-worker wizard, passport photo): "שגיאת תקשורת". Cause, verified on
 * the live site: a phone photo is 4–8MB, Vercel refuses request bodies over 4.5MB with
 * "413 Request Entity Too Large" as plain text before the app runs, `res.json()` threw and the
 * catch said "communication error". The screens also promised "up to 10MB".
 *
 * Owner requirement: like WhatsApp — any photo, however large, is shrunk automatically and
 * uploaded; and never an unclear message. So:
 *  - photos are shrunk in the browser, in steps (smaller / lower quality) until they fit;
 *  - logos keep PNG/WebP (transparency) and are shrunk by size only;
 *  - a file that cannot fit (a PDF over 4MB, an image the browser cannot open) is refused before
 *    sending, saying exactly what to do;
 *  - every server answer — JSON or not — becomes a Hebrew message.
 */

export interface ImagePolicy {
  /** Largest file the endpoint accepts. */
  maxBytes: number;
  /** Images at or under this size are sent as they are (if they also fit maxBytes). */
  compressFromBytes: number;
  /** Tried in order until the result fits maxBytes. */
  steps: { maxDim: number; quality: number }[];
  /** Keep PNG / WebP (transparent logos) instead of converting to JPEG. */
  keepFormat?: boolean;
}

/** Documents and photos → /api/upload. Vercel's limit is 4.5MB for the whole request. */
export const DOCUMENT_POLICY: ImagePolicy = {
  maxBytes: 4 * 1024 * 1024,
  compressFromBytes: 1.5 * 1024 * 1024,
  steps: [
    { maxDim: 1920, quality: 0.85 }, // an ID / passport page stays readable
    { maxDim: 1600, quality: 0.75 },
    { maxDim: 1280, quality: 0.7 },
    { maxDim: 1024, quality: 0.6 },
  ],
};

/** Company logos → /api/admin/upload-logo (2MB). */
export const LOGO_POLICY: ImagePolicy = {
  maxBytes: 2 * 1024 * 1024,
  compressFromBytes: 300 * 1024,
  steps: [{ maxDim: 800, quality: 0.9 }, { maxDim: 512, quality: 0.85 }, { maxDim: 320, quality: 0.8 }],
  keepFormat: true,
};

export const UPLOAD_MAX_BYTES = DOCUMENT_POLICY.maxBytes;
export const UPLOAD_MAX_LABEL = '4MB';

const mb = (bytes: number) => `${Math.round(bytes / (1024 * 1024))}MB`;

export class UploadError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'UploadError';
  }
}

export function tooLargeMessage(isPdf: boolean, maxBytes = UPLOAD_MAX_BYTES): string {
  return isPdf
    ? `קובץ ה-PDF גדול מדי (מעל ${mb(maxBytes)}). יש לסרוק ברזולוציה נמוכה יותר, או לצלם את המסמך כתמונה — תמונה מוקטנת אוטומטית.`
    : `לא ניתן היה להקטין את התמונה מתחת ל-${mb(maxBytes)}. נסה לצלם שוב.`;
}

export const UNREADABLE_IMAGE_MESSAGE =
  'לא ניתן לפתוח את התמונה במכשיר הזה כדי להקטין אותה. צלם שוב, או שמור אותה כ-JPG ונסה שנית.';

/** Hebrew message for a failed upload answer — JSON or the plain-text 413 of Vercel. */
export function uploadErrorMessage(status: number, body: { error?: unknown } | null, isPdf: boolean, maxBytes = UPLOAD_MAX_BYTES): string {
  if (status === 413) return tooLargeMessage(isPdf, maxBytes);
  if (body && typeof body.error === 'string' && body.error) return body.error;
  if (status === 401) return 'פג תוקף ההתחברות — יש להתחבר מחדש.';
  if (status === 429) return 'יותר מדי העלאות. נסה שנית בעוד מספר דקות.';
  return `השרת לא הצליח לשמור את הקובץ (קוד ${status}). נסה שנית בעוד רגע.`;
}

function loadImage(file: Blob): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url; // the browser applies the EXIF orientation when drawing
  });
}

function encode(img: HTMLImageElement, maxDim: number, type: string, quality: number): Promise<Blob | null> {
  let { naturalWidth: width, naturalHeight: height } = img;
  if (width > maxDim || height > maxDim) {
    if (width > height) { height = Math.round(height * maxDim / width); width = maxDim; }
    else { width = Math.round(width * maxDim / height); height = maxDim; }
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(img, 0, 0, width, height);
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Shrinks a photo until it fits the policy (like a messaging app). PDFs and small images are
 * returned as they are. Throws UploadError only when the result still cannot fit.
 */
export async function prepareUploadFile(file: File, policy: ImagePolicy = DOCUMENT_POLICY): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  if (file.size <= policy.compressFromBytes && file.size <= policy.maxBytes) return file;

  const img = await loadImage(file);
  if (!img) {
    if (file.size <= policy.maxBytes) return file; // send as is — it fits
    throw new UploadError(UNREADABLE_IMAGE_MESSAGE);
  }
  const keep = policy.keepFormat && (file.type === 'image/png' || file.type === 'image/webp');
  const type = keep ? file.type : 'image/jpeg';
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  for (const step of policy.steps) {
    const blob = await encode(img, step.maxDim, type, step.quality);
    if (blob && blob.size <= policy.maxBytes) {
      if (blob.size >= file.size && file.size <= policy.maxBytes) return file; // no gain
      return new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'image'}.${ext}`, { type });
    }
  }
  if (file.size <= policy.maxBytes) return file;
  throw new UploadError(tooLargeMessage(false, policy.maxBytes), 413);
}

async function send(endpoint: string, fd: FormData, isPdf: boolean, maxBytes: number): Promise<string> {
  let res: Response;
  try {
    res = await fetch(endpoint, { method: 'POST', body: fd });
  } catch {
    throw new UploadError(typeof navigator !== 'undefined' && navigator.onLine === false
      ? 'אין חיבור לאינטרנט — הקובץ לא נשלח. בדוק את הקליטה ונסה שוב.'
      : 'הקובץ לא נשלח — החיבור לשרת נקטע. נסה שוב בעוד רגע.');
  }
  const body = (await res.json().catch(() => null)) as { path?: string; error?: unknown } | null;
  if (!res.ok || !body?.path) throw new UploadError(uploadErrorMessage(res.status, body, isPdf, maxBytes), res.status);
  return body.path;
}

/** Uploads a document or photo to `folder` (/api/upload); returns the stored path. */
export async function uploadFile(input: File | Blob, folder: string, fileName?: string): Promise<string> {
  const raw = input instanceof File ? input : new File([input], fileName ?? 'upload', { type: input.type });
  const file = await prepareUploadFile(raw, DOCUMENT_POLICY);
  const isPdf = file.type === 'application/pdf';
  if (file.size > DOCUMENT_POLICY.maxBytes) throw new UploadError(tooLargeMessage(isPdf), 413);

  const fd = new FormData();
  fd.append('file', file, fileName && !(input instanceof File) ? fileName : file.name);
  fd.append('folder', folder);
  return send('/api/upload', fd, isPdf, DOCUMENT_POLICY.maxBytes);
}

/** Uploads a company logo (/api/admin/upload-logo, platform admins); returns the stored path. */
export async function uploadLogo(input: File): Promise<string> {
  const file = await prepareUploadFile(input, LOGO_POLICY);
  if (file.size > LOGO_POLICY.maxBytes) throw new UploadError(tooLargeMessage(false, LOGO_POLICY.maxBytes), 413);
  const fd = new FormData();
  fd.append('file', file, file.name);
  return send('/api/admin/upload-logo', fd, false, LOGO_POLICY.maxBytes);
}
