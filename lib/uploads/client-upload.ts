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
  constructor(message: string, public readonly status?: number, public readonly retryAfterSeconds?: number) {
    super(message);
    this.name = 'UploadError';
  }
}

/** Types the upload routes store as they are. Other images (HEIC from an iPhone, GIF…) are converted to JPEG first. */
export const UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;

const EXT_TYPE: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf',
  heic: 'image/heic', heif: 'image/heif', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif',
};
const TYPE_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };

export const HEIC_MESSAGE =
  'לא ניתן להמיר את תמונת ה-HEIC (ברירת המחדל באייפון) במכשיר הזה. באייפון: הגדרות ← מצלמה ← פורמטים ← "התאמה מרבית", או צלם צילום מסך של התמונה ונסה שוב.';
export const UNSUPPORTED_FILE_MESSAGE =
  'אפשר להעלות רק תמונה (JPG, PNG, WEBP) או קובץ PDF. שמור את הקובץ באחד מהסוגים האלה ונסה שוב.';

/**
 * The file's real type: some Android pickers (Drive, WhatsApp, file managers) send an empty or
 * generic type — then the extension decides. Never changes the bytes.
 */
export function withKnownType(file: File): File {
  if (file.type && file.type !== 'application/octet-stream') return file;
  const ext = (file.name.split('.').pop() ?? '').toLowerCase();
  const type = EXT_TYPE[ext];
  return type ? new File([file], file.name, { type, lastModified: file.lastModified }) : file;
}

/** True for anything the upload screens accept: stored types, plus images the browser converts. */
export function isUploadableFile(file: File): boolean {
  const type = withKnownType(file).type;
  return (UPLOAD_TYPES as readonly string[]).includes(type) || type.startsWith('image/');
}

/** The name the server will see: its extension always matches the type ("upload" → "upload.jpg"). */
export function nameForType(name: string, type: string): string {
  const ext = TYPE_EXT[type];
  if (!ext) return name;
  const base = name.replace(/\.[^./]{1,5}$/, '') || 'file';
  const current = (name.match(/\.([^./]{1,5})$/)?.[1] ?? '').toLowerCase();
  if (current === ext || (ext === 'jpg' && current === 'jpeg')) return name;
  return `${base}.${ext}`;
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
export async function prepareUploadFile(input: File, policy: ImagePolicy = DOCUMENT_POLICY): Promise<File> {
  const file = withKnownType(input);
  if (!file.type.startsWith('image/')) {
    if (file.type !== 'application/pdf') throw new UploadError(UNSUPPORTED_FILE_MESSAGE, 415);
    return file;
  }
  // HEIC (iPhone), GIF, BMP, AVIF: the server stores JPG / PNG / WEBP only — always convert.
  const mustConvert = !(UPLOAD_TYPES as readonly string[]).includes(file.type);
  if (!mustConvert && file.size <= policy.compressFromBytes && file.size <= policy.maxBytes) return file;

  const img = await loadImage(file);
  if (!img) {
    if (mustConvert) throw new UploadError(/heic|heif/.test(file.type) ? HEIC_MESSAGE : UNREADABLE_IMAGE_MESSAGE, 415);
    if (file.size <= policy.maxBytes) return file; // send as is — it fits
    throw new UploadError(UNREADABLE_IMAGE_MESSAGE);
  }
  const keep = policy.keepFormat && (file.type === 'image/png' || file.type === 'image/webp');
  const type = keep ? file.type : 'image/jpeg';
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  for (const step of policy.steps) {
    const blob = await encode(img, step.maxDim, type, step.quality);
    if (blob && blob.size <= policy.maxBytes) {
      if (!mustConvert && blob.size >= file.size && file.size <= policy.maxBytes) return file; // no gain
      return new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'image'}.${ext}`, { type });
    }
  }
  if (!mustConvert && file.size <= policy.maxBytes) return file;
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
  if (!res.ok || !body?.path) {
    const retryAfter = Number(res.headers?.get?.('Retry-After')) || undefined;
    throw new UploadError(uploadErrorMessage(res.status, body, isPdf, maxBytes), res.status, retryAfter);
  }
  return body.path;
}

/** Uploads a document or photo to `folder` (/api/upload); returns the stored path. */
export async function uploadFile(input: File | Blob, folder: string, fileName?: string): Promise<string> {
  const raw = input instanceof File ? input : new File([input], fileName ?? 'upload', { type: input.type });
  const file = await prepareUploadFile(raw, DOCUMENT_POLICY);
  const isPdf = file.type === 'application/pdf';
  if (file.size > DOCUMENT_POLICY.maxBytes) throw new UploadError(tooLargeMessage(isPdf), 413);

  const fd = new FormData();
  fd.append('file', file, nameForType(fileName && !(input instanceof File) ? fileName : file.name, file.type));
  fd.append('folder', folder);
  return send('/api/upload', fd, isPdf, DOCUMENT_POLICY.maxBytes);
}

/**
 * Uploads a PDF the app generated itself (briefing, height-ban, signed declaration). Same messages
 * as every other upload — no connection, too large (413 from Vercel), rate limit (status 429 +
 * retryAfterSeconds on the UploadError) — instead of "(קוד 413)".
 */
export async function uploadGeneratedPdf(pdf: Blob, folder: string, fileName: string): Promise<string> {
  const file = new File([pdf], nameForType(fileName, 'application/pdf'), { type: 'application/pdf' });
  if (file.size > DOCUMENT_POLICY.maxBytes) {
    throw new UploadError(`קובץ ה-PDF שנוצר גדול מ-${mb(DOCUMENT_POLICY.maxBytes)} ולא ניתן לשמור אותו. נסה שוב; אם זה חוזר — פנה לתמיכה.`, 413);
  }
  const fd = new FormData();
  fd.append('file', file, file.name);
  fd.append('folder', folder);
  return send('/api/upload', fd, true, DOCUMENT_POLICY.maxBytes);
}

/** Uploads a company logo (/api/admin/upload-logo, platform admins); returns the stored path. */
export async function uploadLogo(input: File): Promise<string> {
  const file = await prepareUploadFile(input, LOGO_POLICY);
  if (file.size > LOGO_POLICY.maxBytes) throw new UploadError(tooLargeMessage(false, LOGO_POLICY.maxBytes), 413);
  const fd = new FormData();
  fd.append('file', file, file.name);
  return send('/api/admin/upload-logo', fd, false, LOGO_POLICY.maxBytes);
}
