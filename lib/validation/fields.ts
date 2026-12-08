/**
 * fields.ts — small server-side checks for free-text fields sent by the client.
 *
 * Found in the live QA round (2026-11-18): a subcontractor was saved with the phone "abc",
 * and a non-string value (e.g. a number) in name/phone/notes crashed the route with a 500.
 */

export type FieldResult = { ok: true; value: string | null } | { ok: false; error: string };

/** Optional text: string or empty → trimmed string / null. Anything else is refused. */
export function optionalText(value: unknown, label: string, max = 500): FieldResult {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== 'string') return { ok: false, error: `ערך לא תקין בשדה ${label}` };
  const trimmed = value.trim();
  if (trimmed.length > max) return { ok: false, error: `${label} ארוך מדי (עד ${max} תווים)` };
  return { ok: true, value: trimmed || null };
}

const PHONE_CHARS = /^[0-9+\-\s().]+$/;

/**
 * Optional phone. Lenient on format (spaces, dashes, +, parentheses) but must hold 7–15 digits.
 * `existing` = the value already stored: an unchanged legacy value is always accepted,
 * so editing an old record never gets stuck on a phone saved before this check.
 */
export function optionalPhone(value: unknown, existing?: string | null): FieldResult {
  const text = optionalText(value, 'טלפון', 30);
  if (!text.ok || text.value === null) return text.ok ? text : { ok: false, error: 'מספר טלפון לא תקין' };
  if (existing != null && text.value === existing.trim()) return text;
  const digits = text.value.replace(/\D/g, '').length;
  if (!PHONE_CHARS.test(text.value) || digits < 7 || digits > 15) {
    return { ok: false, error: 'מספר טלפון לא תקין' };
  }
  return text;
}

/** היום בישראל (YYYY-MM-DD) — תאריכי ביצוע נבדקים מול היום המקומי, לא UTC. */
export function todayIsrael(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/**
 * Date field (YYYY-MM-DD). `required` refuses empty; `notFuture` refuses a date after today (Israel);
 * `notBefore` refuses earlier dates. Empty → null when optional.
 */
export function dateField(
  value: unknown, label: string,
  opts: { required?: boolean; notFuture?: boolean; notBefore?: string } = {},
): FieldResult {
  if (value === undefined || value === null || value === '') {
    return opts.required ? { ok: false, error: `יש למלא ${label}` } : { ok: true, value: null };
  }
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return { ok: false, error: `תאריך לא תקין בשדה ${label}` };
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return { ok: false, error: `תאריך לא תקין בשדה ${label}` };
  if (opts.notFuture && value > todayIsrael()) return { ok: false, error: `${label} לא יכול להיות בעתיד` };
  if (opts.notBefore && value < opts.notBefore) return { ok: false, error: `${label} מוקדם מדי` };
  return { ok: true, value };
}
