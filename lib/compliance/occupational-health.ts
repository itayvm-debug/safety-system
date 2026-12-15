/**
 * בדיקת רופא תעסוקתי — מדיניות חברה (החלטת בעלים 2026-12-15): נדרשת לעובד **מעל גיל 50 וגם חשוף לרעש**
 * (למשל נגר, מסגר), אחת לשנה. רקע: תקנות הבטיחות בעבודה (גיהות תעסוקתית ובריאות העובדים ברעש)
 * מחייבות בדיקת שמיעה לפני עבודה ברעש מזיק ואחת לשנה; תנאי הגיל הוא של החברה.
 *
 * - גיל: לפי שנת לידה בלבד → גיל = השנה הנוכחית פחות שנת הלידה; "מעל 50" = 51 ומעלה.
 * - חשיפה לרעש: workers.noise_exposed (סימון ידני) קובע; כשהוא ריק — לפי רשימת המקצועות הרועשים.
 * - כשאי אפשר להכריע (חסרה שנת לידה / מקצוע) — אזהרה צהובה "חסר שנת לידה / מקצוע" (החלטת בעלים).
 * - תוקף הבדיקה: שנה מתאריך הבדיקה, מחושב כאן (לא נשמר). התראה 30 יום מראש — צריך לתאם תור.
 */
import { addMonths, differenceInDays, format, parseISO, startOfDay } from 'date-fns';
import type { DocumentStatus, OccupationalHealthExam } from '@/types';

export const OH_MIN_AGE_EXCLUSIVE = 50;
export const OH_VALID_MONTHS = 12;
export const OH_WARNING_DAYS = 30;
export const OH_LABEL = 'בדיקת רופא תעסוקתי';

/** מקצועות בענף הבנייה. noisy = חשיפה צפויה לרעש מזיק (מסורים, דיסקים, פטישונים, ריתוך, ציוד כבד). */
export const PROFESSIONS: readonly { value: string; noisy: boolean }[] = [
  { value: 'נגר', noisy: true },
  { value: 'טפסן', noisy: true },
  { value: 'מסגר', noisy: true },
  { value: 'רתך', noisy: true },
  { value: 'חוצב / מפעיל פטישון', noisy: true },
  { value: 'מנסר / קודח בטון', noisy: true },
  { value: 'מרצף', noisy: true },
  { value: 'מפעיל ציוד מכני הנדסי', noisy: true },
  { value: 'מפעיל מכונת קידוח / כלונסאות', noisy: true },
  { value: 'ברזלן', noisy: false },
  { value: 'טייח', noisy: false },
  { value: 'צבע', noisy: false },
  { value: 'חשמלאי', noisy: false },
  { value: 'אינסטלטור', noisy: false },
  { value: 'פועל בניין', noisy: false },
  { value: 'מנהל עבודה', noisy: false },
  { value: 'עגורנאי', noisy: false },
  { value: 'נהג', noisy: false },
];

export function professionIsNoisy(profession: string | null | undefined): boolean | null {
  if (!profession?.trim()) return null;
  const p = PROFESSIONS.find((x) => x.value === profession.trim());
  return p ? p.noisy : false;
}

export interface OccupationalHealthWorker {
  birth_year?: number | null;
  profession?: string | null;
  noise_exposed?: boolean | null;
  occupational_health_exams?: OccupationalHealthExam[] | null;
}

export type OccupationalHealthReason =
  | 'age_under' | 'not_noise' | 'missing_birth_year' | 'missing_profession' | 'missing_both'
  | 'no_exam' | 'valid' | 'expiring' | 'expired';

export interface OccupationalHealthState {
  status: DocumentStatus;
  reason: OccupationalHealthReason;
  required: boolean;
  age: number | null;
  noiseExposed: boolean | null;
  exam: OccupationalHealthExam | null;
  expiry: string | null;
}

export function workerAge(birthYear: number | null | undefined, today: Date = new Date()): number | null {
  if (!birthYear || !Number.isInteger(birthYear)) return null;
  return today.getFullYear() - birthYear;
}

export function isNoiseExposed(worker: OccupationalHealthWorker): boolean | null {
  if (worker.noise_exposed === true || worker.noise_exposed === false) return worker.noise_exposed;
  return professionIsNoisy(worker.profession);
}

export function latestOccupationalExam(list: OccupationalHealthExam[] | null | undefined): OccupationalHealthExam | null {
  const sorted = (list ?? []).slice().sort((a, b) => b.exam_date.localeCompare(a.exam_date) || b.created_at.localeCompare(a.created_at));
  return sorted[0] ?? null;
}

export function occupationalExamExpiry(examDate: string): string {
  return format(addMonths(parseISO(examDate.slice(0, 10)), OH_VALID_MONTHS), 'yyyy-MM-dd');
}

/** מקור אמת יחיד — getWorkerStatus, buildWorkerIssues וכרטיס העובד. */
export function getOccupationalHealthState(worker: OccupationalHealthWorker, today: Date = new Date()): OccupationalHealthState {
  const age = workerAge(worker.birth_year, today);
  const noiseExposed = isNoiseExposed(worker);
  const exam = latestOccupationalExam(worker.occupational_health_exams);
  const expiry = exam ? occupationalExamExpiry(exam.exam_date) : null;
  const base = { age, noiseExposed, exam, expiry };

  // A known answer that rules the requirement out wins over missing data on the other side.
  if (age !== null && age <= OH_MIN_AGE_EXCLUSIVE) return { ...base, status: 'not_required', reason: 'age_under', required: false };
  if (noiseExposed === false) return { ...base, status: 'not_required', reason: 'not_noise', required: false };
  if (age === null || noiseExposed === null) {
    const reason: OccupationalHealthReason = age === null && noiseExposed === null ? 'missing_both'
      : age === null ? 'missing_birth_year' : 'missing_profession';
    return { ...base, status: 'expiring_soon', reason, required: false };
  }

  if (!exam || !expiry) return { ...base, status: 'missing', reason: 'no_exam', required: true };
  const daysLeft = differenceInDays(startOfDay(parseISO(expiry)), startOfDay(today));
  if (daysLeft < 0) return { ...base, status: 'expired', reason: 'expired', required: true };
  if (daysLeft <= OH_WARNING_DAYS) return { ...base, status: 'expiring_soon', reason: 'expiring', required: true };
  return { ...base, status: 'valid', reason: 'valid', required: true };
}

/** טקסט הבעיה ב"דורש טיפול". */
export function occupationalHealthProblem(state: OccupationalHealthState, formatDate: (d: string) => string): string {
  switch (state.reason) {
    case 'missing_both': return 'חסר שנת לידה ומקצוע (לקביעת חובת בדיקת רופא תעסוקתי)';
    case 'missing_birth_year': return 'חסרה שנת לידה (לקביעת חובת בדיקת רופא תעסוקתי)';
    case 'missing_profession': return 'חסר מקצוע (לקביעת חובת בדיקת רופא תעסוקתי)';
    case 'no_exam': return `${OH_LABEL} — עובד מעל 50 החשוף לרעש`;
    case 'expired':
    case 'expiring': return state.expiry ? `${OH_LABEL} — בתוקף עד ${formatDate(state.expiry)}` : OH_LABEL;
    default: return OH_LABEL;
  }
}

/** Birth year from the client: a whole year, worker aged 14–90. Returns a Hebrew error or null. */
export function birthYearError(v: unknown, today: Date = new Date()): string | null {
  if (v === null || v === '' || v === undefined) return null;
  const n = typeof v === 'number' ? v : Number(v);
  const y = today.getFullYear();
  if (!Number.isInteger(n) || n < y - 90 || n > y - 14) return `שנת לידה לא תקינה — שנה בין ${y - 90} ל-${y - 14}`;
  return null;
}
