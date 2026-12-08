/**
 * הדרכה נוספת לעובד זר — תקנה 3א לתקנות ארגון הפיקוח על העבודה (מסירת מידע והדרכת עובדים),
 * הוראת שעה 16.10.2026 עד 15.10.2028 (תיקון התשפ"ו-2026).
 *
 * הדרישה: 8 שעות לפחות, בשפת העובד, במוסד מוכר. אין להעסיק בבנייה עובד זר אחרי חודש מכניסתו
 * הראשונה לישראל בלי ההדרכה. מעבר:
 *  - עבד אצל המעביד ערב 16.10.2026: אם ב-14.7.2026 כבר חלפו 18 חודשים מכניסתו — פטור;
 *    אחרת — ההדרכה עד 16.1.2027 (3 חודשים מ-16.10.2026).
 *  - התחיל בתוך 3 החודשים שאחרי 16.10.2026 ופחות מ-18 חודשים מכניסתו — עד המאוחר מבין
 *    3 חודשים מכניסתו ו-16.1.2027.
 *  - כל השאר — חודש מכניסתו הראשונה.
 * תאריך תחילת ההעסקה אינו נשמר במערכת; תאריך הוספת העובד למערכת משמש תחליף (created_at).
 *
 * חברה יכולה להיות פטורה זמנית (companies.foreign_training_exempt — אילת: אין מוסד מוכר בעיר,
 * החלטת בעלים 2026-12-08). בפטור הסטטוס "לא נדרש" והסיבה מוצגת; הנתונים עדיין נשמרים.
 */
import { addMonths, differenceInDays, format, parseISO, startOfDay } from 'date-fns';
import type { DocumentStatus, ForeignWorkerTraining } from '@/types';

export const FT_RULE_START = '2026-10-16';
export const FT_TRANSITION_DEADLINE = '2027-01-16';
export const FT_VETERAN_REFERENCE = '2026-07-14';
export const FT_RULE_END = '2028-10-15';
export const FT_MIN_HOURS = 8;
/** ההדרכה נמשכת יום שלם ודורשת תיאום עם מוסד — התראה 30 יום מראש (ולא 14 כמו מסמך רגיל). */
export const FT_WARNING_DAYS = 30;

export const FT_LABEL = 'הדרכה נוספת לעובד זר (8 שעות)';

function iso(d: Date): string {
  return format(d, 'yyyy-MM-dd');
}
function day(s: string): Date {
  return startOfDay(parseISO(s.slice(0, 10)));
}

export type ForeignTrainingRequirement =
  | { kind: 'exempt_veteran' }
  | { kind: 'deadline'; deadline: string };

/**
 * מתי חייבת להסתיים ההדרכה. `startedOn` — תחילת ההעסקה (בפועל: תאריך הוספת העובד למערכת).
 */
export function foreignTrainingRequirement(firstEntry: string, startedOn: string): ForeignTrainingRequirement {
  const entry = day(firstEntry);
  const started = day(startedOn);
  const ruleStart = day(FT_RULE_START);
  const transition = day(FT_TRANSITION_DEADLINE);
  const eighteenMonths = addMonths(entry, 18);

  if (started < ruleStart) {
    // הועסק ערב 16.10.2026
    if (eighteenMonths <= day(FT_VETERAN_REFERENCE)) return { kind: 'exempt_veteran' };
    return { kind: 'deadline', deadline: FT_TRANSITION_DEADLINE };
  }
  if (started < transition && eighteenMonths > started) {
    const threeMonths = addMonths(entry, 3);
    return { kind: 'deadline', deadline: iso(threeMonths > transition ? threeMonths : transition) };
  }
  return { kind: 'deadline', deadline: iso(addMonths(entry, 1)) };
}

export interface ForeignTrainingWorker {
  is_foreign_worker: boolean;
  first_entry_date?: string | null;
  created_at: string;
  foreign_worker_trainings?: ForeignWorkerTraining[] | null;
  foreign_training_exempt?: boolean;
}

export type ForeignTrainingReason =
  | 'not_foreign' | 'company_exempt' | 'rule_ended' | 'done' | 'veteran'
  | 'no_entry_date' | 'pending' | 'overdue';

export interface ForeignTrainingState {
  status: DocumentStatus;
  reason: ForeignTrainingReason;
  deadline: string | null;
  training: ForeignWorkerTraining | null;
}

export function latestForeignTraining(list: ForeignWorkerTraining[] | null | undefined): ForeignWorkerTraining | null {
  const sorted = (list ?? []).slice().sort((a, b) => b.training_date.localeCompare(a.training_date));
  return sorted[0] ?? null;
}

/** מקור אמת יחיד — משמש את getWorkerStatus, את buildWorkerIssues ואת כרטיס העובד. */
export function getForeignTrainingState(worker: ForeignTrainingWorker, today: Date = new Date()): ForeignTrainingState {
  const training = latestForeignTraining(worker.foreign_worker_trainings);
  const base = { deadline: null, training };
  if (!worker.is_foreign_worker) return { ...base, status: 'not_required', reason: 'not_foreign' };
  if (worker.foreign_training_exempt === true) return { ...base, status: 'not_required', reason: 'company_exempt' };
  if (training?.file_url) return { ...base, status: 'valid', reason: 'done' };
  const now = startOfDay(today);
  if (now > day(FT_RULE_END)) return { ...base, status: 'not_required', reason: 'rule_ended' };
  if (!worker.first_entry_date) return { ...base, status: 'missing', reason: 'no_entry_date' };

  const req = foreignTrainingRequirement(worker.first_entry_date, worker.created_at);
  if (req.kind === 'exempt_veteran') return { ...base, status: 'not_required', reason: 'veteran' };
  const daysLeft = differenceInDays(day(req.deadline), now);
  if (daysLeft < 0) return { ...base, deadline: req.deadline, status: 'expired', reason: 'overdue' };
  return {
    ...base,
    deadline: req.deadline,
    status: daysLeft <= FT_WARNING_DAYS ? 'expiring_soon' : 'valid',
    reason: 'pending',
  };
}

/** טקסט הבעיה ב"דורש טיפול". */
export function foreignTrainingProblem(state: ForeignTrainingState, formatDate: (d: string) => string): string {
  if (state.reason === 'no_entry_date') return `${FT_LABEL} — חסר תאריך כניסה ראשונה לישראל`;
  if (state.deadline) return `${FT_LABEL} — עד ${formatDate(state.deadline)}`;
  return FT_LABEL;
}
