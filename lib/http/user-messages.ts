/**
 * Every text a user sees is Hebrew, error messages included (owner rule 2026-12-06).
 * Raw technical errors (database, Supabase Auth, the browser's "Failed to fetch") go to the log only.
 *
 * Safe for both browser and server: no Next.js or database imports here.
 * Server routes: lib/http/api-errors.ts (logs the real error, returns these messages).
 */
import { connectionErrorMessage } from './connection-error';

export const ERROR_MESSAGES = {
  sessionExpired: 'פג תוקף ההתחברות — התחבר מחדש.',
  forbidden: 'אין לך הרשאה לבצע את הפעולה הזו.',
  notFound: 'הפריט לא נמצא — ייתכן שנמחק.',
  badRequest: 'הבקשה לא תקינה — בדוק את הפרטים ונסה שוב.',
  server: 'אירעה תקלה בשרת והפעולה לא בוצעה. נסה שוב בעוד רגע.',
  unavailable: 'השירות לא זמין כרגע. נסה שוב בעוד רגע.',
  crossSite: 'הבקשה נחסמה מטעמי אבטחה. רענן את הדף ונסה שוב.',
} as const;

export const LOGIN_MESSAGES = {
  wrongCredentials: 'שם משתמש או סיסמה שגויים',
  authUnavailable: 'אין כרגע חיבור לשרת ההתחברות. בדוק את חיבור האינטרנט ונסה שוב בעוד רגע.',
  other: 'ההתחברות לא הצליחה בגלל תקלה. נסה שוב בעוד רגע.',
} as const;

const HEBREW = /[֐-׿]/;

/** True when the text has Hebrew letters — i.e. it was written for the user, not by a library. */
export function hasHebrew(text: unknown): text is string {
  return typeof text === 'string' && HEBREW.test(text);
}

/** Network failure as the browsers word it (Chrome/Edge, Safari/iPhone, Firefox) or as supabase-js names it. */
export function isNetworkFailure(err: unknown): boolean {
  if (!err) return false;
  const name = typeof err === 'object' && err !== null && 'name' in err ? String((err as { name: unknown }).name) : '';
  const message = err instanceof Error ? err.message : typeof err === 'object' && err !== null && 'message' in err
    ? String((err as { message: unknown }).message) : String(err);
  if (name === 'AuthRetryableFetchError') return true;
  return /failed to fetch|load failed|networkerror|network request failed|fetch failed|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN/i.test(message);
}

/**
 * What to show for a caught error or a server's `error` field: our own Hebrew message as is,
 * anything else (English, empty, an object) → `fallback`, with the raw value logged.
 */
export function toUserMessage(raw: unknown, fallback: string): string {
  const text = raw instanceof Error ? raw.message : raw;
  if (hasHebrew(text)) return text;
  if (raw !== undefined && raw !== null && raw !== '') console.error('[user-message] hidden technical error:', raw);
  // QA 2026-12-15: a dropped connection, or an answer that is not JSON (Vercel's 413 / 504 pages),
  // used to fall back to "הפעולה נכשלה" — now the user is told why and what to do.
  if (isNetworkFailure(raw) || isUnreadableAnswer(raw)) return connectionErrorMessage();
  return fallback;
}

/** `await res.json()` on an HTML / text answer (host error page, 413, 504). */
function isUnreadableAnswer(err: unknown): boolean {
  return err instanceof SyntaxError && /json|unexpected (token|end|character|non-whitespace)|is not valid/i.test(err.message);
}

export type LoginFailureKind = 'wrong_credentials' | 'auth_unavailable' | 'other';

/**
 * Supabase Auth sign-in error → kind. Works on the server (AuthError from signInWithPassword) and in
 * the browser (a thrown TypeError, or the HTTP status of /api/auth/login: 0 / 5xx incl. Cloudflare 52x).
 */
export function classifyLoginFailure(input: { error?: unknown; status?: number | null }): LoginFailureKind {
  const { error, status } = input;
  const e = (error ?? {}) as { code?: unknown; message?: unknown; status?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const message = typeof e.message === 'string' ? e.message : '';
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) return 'wrong_credentials';
  const st = typeof status === 'number' ? status : typeof e.status === 'number' ? e.status : null;
  if (isNetworkFailure(error) || st === 0 || (st !== null && st >= 500)) return 'auth_unavailable';
  if (st === 400 || st === 401) {
    // Supabase answers 400 with invalid_credentials; other 400s (bad email format etc.) are still "wrong details"
    return 'wrong_credentials';
  }
  return 'other';
}

export function loginFailureMessage(kind: LoginFailureKind): string {
  return kind === 'wrong_credentials' ? LOGIN_MESSAGES.wrongCredentials
    : kind === 'auth_unavailable' ? LOGIN_MESSAGES.authUnavailable
      : LOGIN_MESSAGES.other;
}

/**
 * The login screen's message for a failed /api/auth/login (or MFA verify) call.
 * `status` 0 = the request itself failed (pass `thrown`). The server's own Hebrew message wins;
 * anything else (English, an HTML error page from the host, no body) is classified by status.
 */
export function loginScreenMessage({ status, body, thrown }: { status: number; body?: unknown; thrown?: unknown }): string {
  const serverText = body && typeof body === 'object' ? (body as { error?: unknown }).error : undefined;
  if (status !== 0 && hasHebrew(serverText)) return serverText;
  if (thrown !== undefined || status === 0) {
    if (thrown !== undefined) console.error('[login] request failed:', thrown);
    return LOGIN_MESSAGES.authUnavailable;
  }
  if (serverText !== undefined) console.error('[login] non-Hebrew server error:', serverText);
  return loginFailureMessage(classifyLoginFailure({ status }));
}

/** Known Supabase Auth admin errors (create user / set password) → Hebrew. Unknown → null. */
export function authAdminErrorMessage(error: unknown): string | null {
  const e = (error ?? {}) as { code?: unknown; message?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const msg = (typeof e.message === 'string' ? e.message : '').toLowerCase();
  if (code === 'email_exists' || code === 'user_already_exists' || msg.includes('already registered') || msg.includes('already been registered') || msg.includes('already exists')) {
    return 'כתובת המייל כבר בשימוש';
  }
  if (code === 'same_password' || msg.includes('should be different from the old password')) {
    return 'הסיסמה החדשה זהה לסיסמה הקודמת — בחר סיסמה אחרת.';
  }
  if (code === 'weak_password' || msg.includes('password should be') || msg.includes('weak password') || msg.includes('password is known to be weak')) {
    return 'הסיסמה חלשה או קצרה מדי — לפחות 8 תווים, עם אותיות וספרות.';
  }
  if (code === 'email_address_invalid' || (code === 'validation_failed' && msg.includes('email'))
    || msg.includes('invalid email') || msg.includes('unable to validate email')) {
    return 'כתובת המייל לא תקינה.';
  }
  return null;
}
