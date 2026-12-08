function daysInMonth(year: number, month: number): number {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/**
 * Validates a date-only `YYYY-MM-DD` string and returns the same calendar day one year
 * later, clamped to the month's last day (Feb 29 → Feb 28). Pure calendar arithmetic —
 * no Date/timezone conversion, so the result can never shift by a day.
 * Returns null when the input is not a real calendar date.
 *
 * Shared by the API (stored expires_at) and the signed briefing PDF, so both show the same date.
 */
export function briefingExpiryDate(briefedAt: unknown): string | null {
  if (typeof briefedAt !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(briefedAt);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;

  const nextYear = year + 1;
  const nextDay = Math.min(day, daysInMonth(nextYear, month));
  return `${nextYear}-${m[2]}-${String(nextDay).padStart(2, '0')}`;
}
