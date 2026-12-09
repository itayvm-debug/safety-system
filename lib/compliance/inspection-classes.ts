/**
 * תדירות בדיקה בידי בודק מוסמך לפי סוג הכלי — "פנקס כללי לעבודות בנייה" (מינהל הבטיחות והמוס"ל,
 * 09.2026) ופקודת הבטיחות בעבודה:
 *   6 חודשים — אביזרי הרמה (כולל דלי בטון), עגורן צריח, במת הרמה, פיגום ממוכן;
 *  14 חודשים — משאית מנוף / עגורן שאינו צריח, כננת וגלגלת ממונעת, מלגזה, מעמיס טלסקופי, מחדיר כלונסאות;
 *  26 חודשים — קולטי אוויר.
 * הקודים נאכפים גם ב-DB (CHECK על heavy_equipment/lifting_equipment.inspection_class).
 *
 * כלל: כשנבחר סוג — הבדיקה חובה (קובץ + תוקף), ותאריך התוקף לא יכול להיות רחוק מהיום יותר
 * מהתדירות (בודק לא נותן תוקף ארוך מזה). 'none' = לא חייב בבדיקת בודק מוסמך (למשל מחפר).
 */
import { addMonths, parseISO, startOfDay } from 'date-fns';
import type { DocumentStatus } from '@/types';
import { intervalLabel } from './interval-label';

export interface InspectionClass {
  code: string;
  label: string;
  months: number | null;
}

export const INSPECTION_CLASSES: readonly InspectionClass[] = [
  { code: 'accessory', label: 'אביזרי הרמה (שרשראות, רצועות, ווים, דלי בטון)', months: 6 },
  { code: 'tower_crane', label: 'עגורן צריח', months: 6 },
  { code: 'aerial_platform', label: 'במת הרמה / סל להרמת אדם', months: 6 },
  { code: 'mechanized_scaffold', label: 'פיגום ממוכן', months: 6 },
  { code: 'mobile_crane', label: 'משאית מנוף / עגורן נייד', months: 14 },
  { code: 'forklift', label: 'מלגזה', months: 14 },
  { code: 'telehandler', label: 'מעמיס טלסקופי', months: 14 },
  { code: 'winch', label: 'כננת / גלגלת ממונעת', months: 14 },
  { code: 'pile_driver', label: 'מחדיר כלונסאות', months: 14 },
  { code: 'air_receiver', label: 'קולט אוויר (מדחס)', months: 26 },
  { code: 'none', label: 'לא חייב בבדיקת בודק מוסמך', months: null },
];

export function inspectionClass(code: string | null | undefined): InspectionClass | null {
  if (!code) return null;
  return INSPECTION_CLASSES.find((c) => c.code === code) ?? null;
}

export function isInspectionClassCode(v: unknown): v is string {
  return typeof v === 'string' && INSPECTION_CLASSES.some((c) => c.code === v);
}

/** הסוג מחייב בדיקה תקופתית (יש תדירות). */
export function inspectionRequired(code: string | null | undefined): boolean {
  return inspectionClass(code)?.months != null;
}

/** התאריך הרחוק ביותר שמותר כתוקף בדיקה שנשמרת היום. */
export function maxInspectionExpiry(code: string | null | undefined, today: Date = new Date()): Date | null {
  const months = inspectionClass(code)?.months;
  if (months == null) return null;
  return addMonths(startOfDay(today), months);
}

/** הודעת שגיאה (עברית) כשתוקף הבדיקה רחוק מהמותר; null כשתקין. */
export function inspectionExpiryError(
  code: string | null | undefined, expiry: string | null | undefined, today: Date = new Date(),
): string | null {
  const cls = inspectionClass(code);
  if (!cls || cls.months == null || !expiry) return null;
  const max = maxInspectionExpiry(code, today)!;
  const parsed = startOfDay(parseISO(expiry));
  if (Number.isNaN(parsed.getTime())) return null;
  if (parsed > max) {
    return `תוקף הבדיקה רחוק מהמותר: ${cls.label} נבדק בידי בודק מוסמך לפחות ${intervalLabel(cls.months)}.`;
  }
  return null;
}

/**
 * תיקון סטטוס: תוקף שמור שרחוק מהמותר (נשמר לפני שנבחר הסוג) לא נחשב תקין.
 * מחזיר null כשאין חריגה — אז הסטטוס הרגיל קובע.
 */
export function inspectionOverrunStatus(
  code: string | null | undefined, expiry: string | null | undefined, today: Date = new Date(),
): DocumentStatus | null {
  return inspectionExpiryError(code, expiry, today) ? 'missing' : null;
}

/**
 * Server check for an equipment write: `inspection_class` (if sent) must be a known code or null; a sent
 * `inspection_expiry` must fit the effective class's interval. Returns { error } or { value } — value is
 * the normalized class to store (undefined = not sent).
 */
export function validateInspectionWrite(
  body: Record<string, unknown>, existingClass: string | null = null, today: Date = new Date(),
): { ok: true; inspectionClass: string | null | undefined } | { ok: false; error: string } {
  let cls: string | null | undefined;
  if ('inspection_class' in body) {
    const raw = body.inspection_class;
    if (raw === null || raw === '') cls = null;
    else if (isInspectionClassCode(raw)) cls = raw;
    else return { ok: false, error: 'סוג הבדיקה לא תקין' };
  }
  const effective = cls === undefined ? existingClass : cls;
  if (typeof body.inspection_expiry === 'string' && body.inspection_expiry) {
    const err = inspectionExpiryError(effective, body.inspection_expiry, today);
    if (err) return { ok: false, error: err };
  }
  return { ok: true, inspectionClass: cls };
}
