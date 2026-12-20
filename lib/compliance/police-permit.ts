/**
 * אישור תנועה משטרת ישראל לכלי צמ"ה (החלטת בעלים 2026-12-20).
 * - חובה כברירת מחדל לכל כלי צמ"ה, קיים וחדש, חוץ ממשאית (equipment-kinds.ts).
 * - קובץ + תאריך תפוגה שמוזן ידנית מהאישור (אין תוקף אוטומטי).
 * - police_permit_required=false → "לא נדרש": אפור, בלי ליקוי, בלי השפעה על הכלי. הסימון לא מוחק קובץ/תאריך.
 * הסטטוס עצמו מחושב רק ב-lib/documents/status.ts (getPolicePermitStatus).
 */
export const POLICE_PERMIT_LABEL = 'אישור תנועה משטרת ישראל';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(v: string): boolean {
  if (!ISO_DATE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/**
 * ולידציה לכתיבת שדות האישור (לא כולל הקובץ — הוא עובר validateFileFields).
 * undefined = לא נשלח (לא משנים).
 */
export function validatePolicePermitWrite(body: Record<string, unknown>):
  | { ok: true; expiry: string | null | undefined; required: boolean | undefined }
  | { ok: false; error: string } {
  let expiry: string | null | undefined;
  if ('police_permit_expiry' in body && body.police_permit_expiry !== undefined) {
    const v = body.police_permit_expiry;
    if (v === null || v === '') expiry = null;
    else if (typeof v === 'string' && isValidIsoDate(v)) expiry = v;
    else return { ok: false, error: 'תאריך התפוגה של אישור התנועה לא תקין — בחר תאריך מהלוח.' };
  }
  let required: boolean | undefined;
  if ('police_permit_required' in body && body.police_permit_required !== undefined) {
    if (typeof body.police_permit_required !== 'boolean') {
      return { ok: false, error: 'לא ברור אם אישור התנועה נדרש — רענן את הדף ונסה שוב.' };
    }
    required = body.police_permit_required;
  }
  return { ok: true, expiry, required };
}
