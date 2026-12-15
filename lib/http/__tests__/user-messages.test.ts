/**
 * Owner rule 2026-12-06: every text a user sees is Hebrew, errors included; raw technical errors
 * (database, Supabase Auth, "Failed to fetch") go to the log only.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  ERROR_MESSAGES, LOGIN_MESSAGES, hasHebrew, isNetworkFailure, toUserMessage,
  classifyLoginFailure, loginScreenMessage, authAdminErrorMessage,
} from '@/lib/http/user-messages';

const ROOT = join(__dirname, '..', '..', '..');

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });

describe('fixed messages', () => {
  it('are all Hebrew', () => {
    for (const m of [...Object.values(ERROR_MESSAGES), ...Object.values(LOGIN_MESSAGES)]) expect(hasHebrew(m), m).toBe(true);
  });
});

describe('isNetworkFailure — how each browser says it', () => {
  it.each([
    [new TypeError('Failed to fetch')],          // Chrome / Edge
    [new TypeError('Load failed')],              // Safari / iPhone
    [new TypeError('NetworkError when attempting to fetch resource.')], // Firefox
    [new TypeError('fetch failed')],             // Node (server → Supabase)
    [{ name: 'AuthRetryableFetchError', message: '' }],
  ])('%s', (e) => { expect(isNetworkFailure(e)).toBe(true); });
  it('not for an ordinary error', () => { expect(isNetworkFailure(new Error('duplicate key'))).toBe(false); });
});

describe('toUserMessage', () => {
  it('keeps our Hebrew, replaces anything else and logs it', () => {
    expect(toUserMessage(new Error('הקובץ גדול מדי'), 'x')).toBe('הקובץ גדול מדי');
    expect(toUserMessage('הקובץ גדול מדי', 'x')).toBe('הקובץ גדול מדי');
    expect(toUserMessage('duplicate key value violates unique constraint', 'נכשל')).toBe('נכשל');
    expect(toUserMessage(undefined, 'נכשל')).toBe('נכשל');
    expect(toUserMessage({ code: 'PGRST' }, 'נכשל')).toBe('נכשל');
    expect(console.error).toHaveBeenCalled();
  });

  it('a dropped connection or an answer that is not JSON says why, not just the fallback (QA 2026-12-15)', () => {
    for (const e of [new TypeError('Failed to fetch'), new TypeError('Load failed'),
      new SyntaxError('Unexpected token \'<\', "<!DOCTYPE "... is not valid JSON'), new SyntaxError('Unexpected end of JSON input')]) {
      const m = toUserMessage(e, 'נכשל');
      expect(m, String(e)).not.toBe('נכשל');
      expect(m).toMatch(/לא התקבלה תשובה תקינה|אין חיבור לאינטרנט/);
    }
    // an ordinary programming SyntaxError is not a connection problem
    expect(toUserMessage(new SyntaxError('x is not defined'), 'נכשל')).toBe('נכשל');
  });
});

describe('classifyLoginFailure', () => {
  it('wrong password', () => {
    expect(classifyLoginFailure({ error: { code: 'invalid_credentials', message: 'Invalid login credentials', status: 400 } })).toBe('wrong_credentials');
    expect(classifyLoginFailure({ error: { message: 'Invalid login credentials' } })).toBe('wrong_credentials');
    expect(classifyLoginFailure({ status: 401 })).toBe('wrong_credentials');
  });
  it('login service unavailable: network names, status 0, 5xx incl. Supabase 526', () => {
    expect(classifyLoginFailure({ error: { name: 'AuthRetryableFetchError', message: 'fetch failed', status: 0 } })).toBe('auth_unavailable');
    expect(classifyLoginFailure({ error: new TypeError('Failed to fetch') })).toBe('auth_unavailable');
    expect(classifyLoginFailure({ error: new TypeError('Load failed') })).toBe('auth_unavailable');
    expect(classifyLoginFailure({ status: 0 })).toBe('auth_unavailable');
    expect(classifyLoginFailure({ status: 503 })).toBe('auth_unavailable');
    expect(classifyLoginFailure({ error: { message: 'origin error', status: 526 } })).toBe('auth_unavailable');
  });
  it('anything else', () => {
    expect(classifyLoginFailure({ status: 418 })).toBe('other');
    expect(classifyLoginFailure({ error: { message: 'something odd', status: 422 } })).toBe('other');
  });
});

describe('loginScreenMessage (what the login screen shows)', () => {
  it('a network failure → the "no connection to the login server" sentence', () => {
    expect(loginScreenMessage({ status: 0, thrown: new TypeError('Failed to fetch') })).toBe(LOGIN_MESSAGES.authUnavailable);
  });
  it('the server\'s Hebrew message is shown as is', () => {
    expect(loginScreenMessage({ status: 401, body: { error: 'שם משתמש או סיסמה שגויים' } })).toBe('שם משתמש או סיסמה שגויים');
    expect(loginScreenMessage({ status: 429, body: { error: 'יותר מדי ניסיונות כניסה.' } })).toBe('יותר מדי ניסיונות כניסה.');
  });
  it('a host error page (no JSON) or an English body → Hebrew by status, never raw', () => {
    expect(loginScreenMessage({ status: 504, body: {} })).toBe(LOGIN_MESSAGES.authUnavailable);
    expect(loginScreenMessage({ status: 500, body: { error: 'Internal Server Error' } })).toBe(LOGIN_MESSAGES.authUnavailable);
    expect(loginScreenMessage({ status: 401, body: { error: 'Unauthorized' } })).toBe(LOGIN_MESSAGES.wrongCredentials);
    expect(loginScreenMessage({ status: 418, body: {} })).toBe(LOGIN_MESSAGES.other);
  });
});

describe('authAdminErrorMessage (create user / reset password)', () => {
  it.each([
    [{ code: 'email_exists', message: 'A user with this email address has already been registered' }, 'כתובת המייל כבר בשימוש'],
    [{ message: 'User already registered' }, 'כתובת המייל כבר בשימוש'],
    [{ code: 'same_password', message: 'New password should be different from the old password.' }, 'זהה לסיסמה הקודמת'],
    [{ code: 'weak_password', message: 'Password should be at least 6 characters.' }, 'חלשה או קצרה'],
    [{ code: 'email_address_invalid', message: 'Email address "x" is invalid' }, 'לא תקינה'],
    [{ message: 'Unable to validate email address: invalid format' }, 'לא תקינה'],
  ])('%o', (err, expected) => {
    const m = authAdminErrorMessage(err);
    expect(m).toContain(expected);
    expect(hasHebrew(m)).toBe(true);
  });
  it('unknown → null (the route logs it and answers in Hebrew)', () => {
    expect(authAdminErrorMessage({ message: 'Database error creating new user' })).toBeNull();
  });
});

// ─── Regression scan: nothing in English reaches the user ─────────────────────
function files(dir: string, ext: RegExp): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === '__tests__' || f === 'node_modules' ? [] : files(p, ext);
    return ext.test(f) ? [p] : [];
  });
}
const rel = (p: string) => p.slice(ROOT.length + 1).split('\\').join('/');
const codeLines = (p: string) => readFileSync(p, 'utf8').split('\n').filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l));

describe('scan', () => {
  const apiRoutes = files(join(ROOT, 'app', 'api'), /^route\.ts$/);

  it('no API route sends a raw error.message to the browser', () => {
    const offenders = apiRoutes.filter((f) => codeLines(f).some((l) => /json\(\s*\{\s*error:\s*[\w?.]*\.message\b/.test(l))).map(rel);
    expect(offenders).toEqual([]);
  });

  // Machine-only endpoints (Vercel cron with Bearer secret) and the AI extraction codes the wizard maps itself
  const MACHINE = /\/(maintenance\/daily|reports\/weekly-status|reviews\/(reminder-cron|weekly-snapshot-cron)|ai\/extract-worker-identity)\/route\.ts$|\/\[id\]\/route\.ts$/;
  it('no user-facing API route answers with an English error text', () => {
    const offenders: string[] = [];
    for (const f of apiRoutes) {
      for (const l of codeLines(f)) {
        const m = l.match(/error:\s*['"`]([^'"`]*)['"`]/);
        if (!m || hasHebrew(m[1])) continue;
        if (MACHINE.test(f.split('\\').join('/')) && /Unauthorized|not configured|Method not allowed|^[a-z_]+$/.test(m[1])) continue;
        offenders.push(`${rel(f)}: ${m[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  // QA 2026-12-15: "worker_id נדרש", "path נדרש", "role לא חוקי — חייב להיות admin או member" were
  // "Hebrew" but told the user nothing. A message names things in Hebrew and says what to do.
  it('no API message names a code field (worker_id, path, slug, role…)', () => {
    const ALLOWED = /^(JPG|PNG|PDF|WEBP|WebP|HEIC|MB|SafeDoc)$/;
    const offenders: string[] = [];
    for (const f of [...apiRoutes, join(ROOT, 'middleware.ts'), join(ROOT, 'lib', 'validation', 'fields.ts'), join(ROOT, 'lib', 'uploads', 'file-check.ts')]) {
      for (const l of codeLines(f)) {
        for (const m of l.matchAll(/error:\s*(['`])((?:(?!\1).)*)\1/g)) {
          const text = m[2].replace(/\$\{[^}]*\}/g, '');
          if (!hasHebrew(text)) continue;
          const words = (text.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []).filter((w) => !ALLOWED.test(w));
          if (words.length) offenders.push(`${rel(f)}: ${m[2]}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('middleware answers in Hebrew', () => {
    const offenders = codeLines(join(ROOT, 'middleware.ts')).filter((l) => /error:\s*['"`][A-Za-z]/.test(l));
    expect(offenders).toEqual([]);
  });

  it('no screen shows err.message / String(err) directly', () => {
    const screens = [...files(join(ROOT, 'components'), /\.tsx$/), ...files(join(ROOT, 'app'), /\.tsx$/)];
    const offenders = screens.filter((f) => codeLines(f).some((l) =>
      /instanceof Error \? \w+\.message/.test(l) && !/instanceof UploadError/.test(l)
      || /set[A-Z]\w*\(\s*\w+\.(error|message)\s*\)/.test(l)
      || /\{\s*error\.message\s*\}/.test(l)
      || /String\((e|err|error)\)/.test(l))).map(rel);
    expect(offenders).toEqual([]);
  });

  it('server messages on screens pass through toUserMessage', () => {
    const screens = [...files(join(ROOT, 'components'), /\.tsx$/), ...files(join(ROOT, 'app'), /\.tsx$/)];
    const offenders = screens.filter((f) => codeLines(f).some((l) =>
      /\b(set[A-Z]\w*|alert)\(/.test(l) && /\b\w+\.error (\?\?|\|\|) '/.test(l)
      && !/\.test\(\w+\.error/.test(l))).map(rel); // a regex check on the text is not showing it
    expect(offenders).toEqual([]);
  });

  it('a Hebrew 404 page exists', () => {
    expect(hasHebrew(readFileSync(join(ROOT, 'app', 'not-found.tsx'), 'utf8'))).toBe(true);
  });
});
