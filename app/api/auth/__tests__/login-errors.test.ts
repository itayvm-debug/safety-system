/**
 * 2026-12-06: when Supabase Auth (or the database) did not answer, /api/auth/login said
 * "שם משתמש או סיסמה שגויים" — wrong, and it sends people to reset passwords that are fine.
 * Now: wrong password → 401 (as before); login service down → 503 with a Hebrew "no connection"
 * sentence; never an English message.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { LOGIN_MESSAGES, hasHebrew } from '@/lib/http/user-messages';

const state = vi.hoisted(() => ({
  lookup: { data: { email: 'qa@example.test' } as unknown, error: null as unknown },
  signIn: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => {
    const b: Record<string, unknown> = {};
    for (const m of ['from', 'select', 'eq', 'insert', 'limit']) b[m] = () => b;
    b.single = () => Promise.resolve(state.lookup);
    b.maybeSingle = () => Promise.resolve(state.lookup);
    b.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(ok);
    b.rpc = () => Promise.resolve({ data: [{ allowed: true, remaining: 9, reset_at: new Date(Date.now() + 60_000).toISOString() }], error: null });
    return b;
  },
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { signInWithPassword: state.signIn } }) }));
vi.mock('@/lib/monitoring/server-errors', () => ({ reportServerError: vi.fn() }));

import { POST as login } from '@/app/api/auth/login/route';
import { reportServerError } from '@/lib/monitoring/server-errors';

const req = () => new NextRequest('https://app.example.test/api/auth/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: 'https://app.example.test', host: 'app.example.test' },
  body: JSON.stringify({ identifier: 'qa', password: 'not-a-real-password' }),
});

beforeEach(() => {
  state.lookup = { data: { email: 'qa@example.test' }, error: null };
  state.signIn.mockReset();
  vi.mocked(reportServerError).mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('/api/auth/login — failure kinds', () => {
  it('wrong password → 401 "שם משתמש או סיסמה שגויים"', async () => {
    state.signIn.mockResolvedValue({ data: { user: null }, error: { name: 'AuthApiError', code: 'invalid_credentials', message: 'Invalid login credentials', status: 400 } });
    const res = await login(req());
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe(LOGIN_MESSAGES.wrongCredentials);
  });

  it('Supabase Auth unreachable (returned AuthRetryableFetchError) → 503 Hebrew, logged', async () => {
    state.signIn.mockResolvedValue({ data: { user: null }, error: { name: 'AuthRetryableFetchError', message: 'fetch failed', status: 0 } });
    const res = await login(req());
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe(LOGIN_MESSAGES.authUnavailable);
    expect(reportServerError).toHaveBeenCalledWith(expect.objectContaining({ status: 503, source: 'auth-login:sign-in' }));
  });

  it('Supabase answers 526 → 503 Hebrew', async () => {
    state.signIn.mockResolvedValue({ data: { user: null }, error: { name: 'AuthUnknownError', message: 'origin error', status: 526 } });
    const res = await login(req());
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe(LOGIN_MESSAGES.authUnavailable);
  });

  it('a thrown network error → 503 Hebrew (not the generic catch)', async () => {
    state.signIn.mockRejectedValue(new TypeError('fetch failed'));
    const res = await login(req());
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe(LOGIN_MESSAGES.authUnavailable);
  });

  it('the database did not answer the username lookup → 503, not "wrong password"', async () => {
    state.lookup = { data: null, error: { code: 'PGRST301', message: 'upstream request timeout' } };
    const res = await login(req());
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe(LOGIN_MESSAGES.authUnavailable);
    expect(state.signIn).not.toHaveBeenCalled();
  });

  it('an unknown username is still "wrong details" (no account enumeration)', async () => {
    state.lookup = { data: null, error: { code: 'PGRST116', message: 'no rows' } };
    const res = await login(req());
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe(LOGIN_MESSAGES.wrongCredentials);
  });

  it('an unexpected Auth error → Hebrew, never the English text', async () => {
    state.signIn.mockResolvedValue({ data: { user: null }, error: { name: 'AuthApiError', message: 'Something unexpected', status: 422 } });
    const res = await login(req());
    const { error } = await res.json();
    expect(hasHebrew(error)).toBe(true);
    expect(error).not.toContain('Something');
  });
});
