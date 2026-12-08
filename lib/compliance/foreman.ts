/**
 * רישום מנהל עבודה במרשם מנהלי העבודה — תקנות 3, 3א לתקנות עבודות בנייה: הרישום בתוקף 5 שנים.
 * נשמר כ-manager_licenses עם license_type קבוע (אותו מנגנון קבצים, הרשאות והורדה כמו רישיון נהיגה).
 * חובה לכל מי שמסומן "מנהל עבודה אחראי" (is_responsible_site_manager), כולל של קבלן משנה.
 */
import type { ManagerLicense } from '@/types';

export const FOREMAN_REGISTRY_TYPE = 'רישום במרשם מנהלי עבודה';
export const FOREMAN_REGISTRY_YEARS = 5;

export function foremanRegistry(licenses: ManagerLicense[] | null | undefined): ManagerLicense | null {
  const list = (licenses ?? []).filter((l) => l.license_type === FOREMAN_REGISTRY_TYPE);
  list.sort((a, b) => (b.expiry_date ?? '').localeCompare(a.expiry_date ?? ''));
  return list[0] ?? null;
}

/**
 * The registration's expiry: required, a real date, and no later than 5 years from today
 * (a registration is valid for 5 years — a later date is a typing error). Returns a Hebrew error or null.
 */
export function foremanRegistryExpiryError(expiry: unknown, today: Date = new Date()): string | null {
  if (typeof expiry !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) return 'יש להזין את תאריך התוקף של הרישום במרשם';
  const d = new Date(`${expiry}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== expiry) return 'תאריך תוקף לא תקין';
  const max = new Date(Date.UTC(today.getUTCFullYear() + FOREMAN_REGISTRY_YEARS, today.getUTCMonth(), today.getUTCDate()));
  if (d > max) return `תאריך התוקף רחוק מדי: רישום במרשם מנהלי עבודה בתוקף ${FOREMAN_REGISTRY_YEARS} שנים לכל היותר.`;
  return null;
}
