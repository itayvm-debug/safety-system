/**
 * Browser upload to /api/upload — one path for every screen (2026-12-02).
 *
 * Owner report (Android, new-worker wizard, passport photo): "שגיאת תקשורת". Cause, verified on
 * the live site: a phone photo is 4–8MB, Vercel refuses request bodies over 4.5MB with
 * "413 Request Entity Too Large" as plain text before the app runs, `res.json()` threw and the
 * catch said "communication error". The screens also promised "up to 10MB".
 *
 * Now: images are shrunk in the browser first (max 1920px, JPEG 0.85 — an ID page stays readable
 * at well under 1MB), anything still over the limit is refused here with a clear message, and every
 * server answer — JSON or not — becomes a Hebrew message.
 */

/** Vercel's limit is 4.5MB for the whole request (file + form fields + multipart overhead). */
export const UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
export const UPLOAD_MAX_LABEL = '4MB';
const IMAGE_MAX_DIM = 1920;
const IMAGE_QUALITY = 0.85;
/** Smaller images are sent as they are. */
const COMPRESS_FROM_BYTES = 1.5 * 1024 * 1024;

export class UploadError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'UploadError';
  }
}

export function tooLargeMessage(isPdf: boolean): string {
  return isPdf
    ? `הקובץ גדול מדי (מעל ${UPLOAD_MAX_LABEL}). יש לסרוק ברזולוציה נמוכה יותר או לכווץ את ה-PDF.`
    : `התמונה גדולה מדי גם אחרי הקטנה (מעל ${UPLOAD_MAX_LABEL}). נסה לצלם שוב.`;
}

/** Hebrew message for a failed answer from /api/upload — JSON or the plain-text 413 of Vercel. */
export function uploadErrorMessage(status: number, body: { error?: unknown } | null, isPdf: boolean): string {
  if (status === 413) return tooLargeMessage(isPdf);
  if (body && typeof body.error === 'string' && body.error) return body.error;
  if (status === 401) return 'פג תוקף ההתחברות — יש להתחבר מחדש.';
  if (status === 429) return 'יותר מדי העלאות. נסה שנית בעוד מספר דקות.';
  return `שגיאה בהעלאה (${status}). נסה שנית.`;
}

/** Shrinks a large photo (keeps PDFs and small images as they are). Falls back to the original. */
export async function prepareUploadFile(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size < COMPRESS_FROM_BYTES) return file;
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > IMAGE_MAX_DIM || height > IMAGE_MAX_DIM) {
        if (width > height) { height = Math.round(height * IMAGE_MAX_DIM / width); width = IMAGE_MAX_DIM; }
        else { width = Math.round(width * IMAGE_MAX_DIM / height); height = IMAGE_MAX_DIM; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d')!.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => resolve(blob && blob.size < file.size
          ? new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
          : file),
        'image/jpeg',
        IMAGE_QUALITY,
      );
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

/** Uploads a file to `folder`; returns the stored path. Throws UploadError with a Hebrew message. */
export async function uploadFile(input: File | Blob, folder: string, fileName?: string): Promise<string> {
  const raw = input instanceof File ? input : new File([input], fileName ?? 'upload', { type: input.type });
  const file = await prepareUploadFile(raw);
  const isPdf = file.type === 'application/pdf';
  if (file.size > UPLOAD_MAX_BYTES) throw new UploadError(tooLargeMessage(isPdf), 413);

  const fd = new FormData();
  fd.append('file', file, fileName && !(input instanceof File) ? fileName : file.name);
  fd.append('folder', folder);

  let res: Response;
  try {
    res = await fetch('/api/upload', { method: 'POST', body: fd });
  } catch {
    throw new UploadError('אין חיבור לשרת — בדוק את החיבור לאינטרנט ונסה שוב.');
  }
  const body = (await res.json().catch(() => null)) as { path?: string; error?: unknown } | null;
  if (!res.ok || !body?.path) throw new UploadError(uploadErrorMessage(res.status, body, isPdf), res.status);
  return body.path;
}
