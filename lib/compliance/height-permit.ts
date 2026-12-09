/**
 * אישור עבודה בגובה — תוקף אישור ההדרכה עד שנתיים (תקנות הבטיחות בעבודה (עבודה בגובה), תקנה 6).
 * תאריך תוקף רחוק יותר הוא טעות הקלדה או אישור שאינו תקף — נחסם בשרת (כמו מרשם מנהלי עבודה ותסקירים).
 */
export const HEIGHT_PERMIT_MAX_YEARS = 2;

/** The latest expiry allowed today, as yyyy-MM-dd (UTC calendar date, like the other compliance caps). */
export function heightPermitMaxExpiry(today: Date = new Date()): string {
  const max = new Date(Date.UTC(today.getUTCFullYear() + HEIGHT_PERMIT_MAX_YEARS, today.getUTCMonth(), today.getUTCDate()));
  return max.toISOString().slice(0, 10);
}

/**
 * The permit's expiry, when one is given: a real date, no later than 2 years from today.
 * Empty / null = no date (the status engine already treats that as "missing"). Returns a Hebrew error or null.
 */
export function heightPermitExpiryError(expiry: unknown, today: Date = new Date()): string | null {
  if (expiry === undefined || expiry === null || expiry === '') return null;
  if (typeof expiry !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) return 'תאריך תוקף לא תקין';
  const d = new Date(`${expiry}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== expiry) return 'תאריך תוקף לא תקין';
  if (expiry > heightPermitMaxExpiry(today)) {
    return `תאריך התוקף רחוק מדי: אישור עבודה בגובה בתוקף ${HEIGHT_PERMIT_MAX_YEARS} שנים לכל היותר (תקנה 6 לתקנות עבודה בגובה).`;
  }
  return null;
}
