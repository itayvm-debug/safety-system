/**
 * Server-side checks for an uploaded file (QA round 2026-12-15).
 *
 * Found on the live site: the upload routes trusted the browser's `type` and the file name only,
 * so an HTML page renamed to "evil.png" was stored as an image. And a camera photo sent without
 * an extension ("photo", "upload") was refused with "אי-התאמה בין סוג הקובץ לסיומת" — a message
 * nobody in the field can act on.
 *
 * Now: the first bytes must match the declared type, a missing extension is taken from the type,
 * and every refusal says what is wrong and what to do. Pure functions — no Next.js / DB imports.
 */

export const MIME_TO_EXT: Record<string, string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'application/pdf': ['pdf'],
};

const KIND: Record<string, string> = {
  'image/jpeg': 'תמונת JPG',
  'image/png': 'תמונת PNG',
  'image/webp': 'תמונת WEBP',
  'application/pdf': 'קובץ PDF',
};

export const UPLOAD_MESSAGES = {
  noFile: 'לא צורף קובץ — בחר קובץ ונסה שוב.',
  brokenForm: 'הקובץ לא התקבל בשלמותו — ייתכן שהחיבור נקטע. נסה להעלות שוב.',
  tooLarge: 'הקובץ גדול מ-4.5MB ולכן לא נשמר. תמונה מוקטנת אוטומטית; קובץ PDF — יש לסרוק ברזולוציה נמוכה יותר או לצלם את המסמך כתמונה.',
  heic: 'תמונות HEIC (ברירת המחדל באייפון) לא נתמכות. באייפון: הגדרות ← מצלמה ← פורמטים ← "התאמה מרבית", או צלם צילום מסך של התמונה ונסה שוב.',
  wrongType: 'אפשר להעלות רק תמונה (JPG, PNG, WEBP) או קובץ PDF. שמור את הקובץ באחד מהסוגים האלה ונסה שוב.',
  wrongContent: 'תוכן הקובץ לא תואם לסוג שלו (למשל קובץ ששמו שונה ל-.jpg או ל-.pdf). שמור אותו מחדש כתמונה או כ-PDF ונסה שוב.',
} as const;

/** "סיומת הקובץ (.pdf) לא מתאימה לתוכן שלו (תמונת PNG)…" */
export function extensionMismatchMessage(ext: string, type: string): string {
  return `סיומת הקובץ (.${ext}) לא מתאימה לתוכן שלו (${KIND[type] ?? 'סוג אחר'}). שנה את שם הקובץ או שמור אותו מחדש ונסה שוב.`;
}

/** Message for a type the routes do not accept. */
export function unsupportedTypeMessage(type: string, name: string): string {
  return /heic|heif/i.test(type) || /\.(heic|heif)$/i.test(name) ? UPLOAD_MESSAGES.heic : UPLOAD_MESSAGES.wrongType;
}

/**
 * The extension to store: the file's own when it matches the type, the type's default when the
 * name has none (camera photos, generated files). `null` = a real, different extension.
 */
export function resolveExtension(name: string, type: string): string | null {
  const valid = MIME_TO_EXT[type];
  if (!valid) return null;
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  if (!ext || !/^[a-z0-9]{1,5}$/.test(ext)) return valid[0];
  return valid.includes(ext) ? ext : null;
}

const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);

/** True when the first bytes are those of `type`. PDF: "%PDF-" within the first 1024 bytes (as the spec allows). */
export function contentMatchesType(bytes: Uint8Array, type: string): boolean {
  switch (type) {
    case 'image/jpeg': return startsWith(bytes, [0xff, 0xd8, 0xff]);
    case 'image/png': return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'image/webp': return startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8);
    case 'application/pdf': {
      const head = bytes.subarray(0, 1024);
      for (let i = 0; i + 5 <= head.length; i++) if (startsWith(head, [0x25, 0x50, 0x44, 0x46, 0x2d], i)) return true;
      return false;
    }
    default: return false;
  }
}
