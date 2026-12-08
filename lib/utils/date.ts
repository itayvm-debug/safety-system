import { format, parseISO, isValid } from 'date-fns';
import { he } from 'date-fns/locale';

const IL_DATE = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jerusalem',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const IL_TIME = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jerusalem',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function toDate(value: string | Date): Date | null {
  const d = value instanceof Date ? value : new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * תאריך בפורמט אחיד dd.mm.yyyy עם אפס מוביל (08.12.2026), לפי שעון ישראל.
 * מחליף את toLocaleDateString של he-IL, שמחזיר 8.12.2026 (בלי אפס).
 * מחרוזת תאריך בלבד (YYYY-MM-DD) מומרת בלי Date — כך היום לעולם לא זז בגלל אזור זמן.
 */
export function formatDateIL(value: string | Date | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  }
  const d = toDate(value);
  return d ? IL_DATE.format(d).replace(/\//g, '.') : '';
}

/** תאריך ושעה: 08.12.2026 14:05 (שעון ישראל). */
export function formatDateTimeIL(value: string | Date | null | undefined): string {
  if (!value) return '';
  const d = toDate(value);
  return d ? `${formatDateIL(d)} ${IL_TIME.format(d)}` : '';
}

export function formatDateSafe(
  value: string | null | undefined,
  fmt = 'dd/MM/yyyy'
): string {
  if (!value) return '';
  try {
    const parsed = parseISO(value);
    if (!isValid(parsed)) return '';
    return format(parsed, fmt, { locale: he });
  } catch {
    return '';
  }
}
