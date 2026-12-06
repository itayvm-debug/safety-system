/**
 * Server side of "every message in Hebrew" (2026-12-06): an API route never sends `err.message`
 * (database / Supabase text in English) to the browser. The real error goes to the server log and
 * to `app_error_events` (lib/monitoring/server-errors.ts → admin e-mail / daily summary); the
 * browser gets a fixed Hebrew sentence from lib/http/user-messages.ts.
 */
import { NextResponse } from 'next/server';
import { reportServerError } from '@/lib/monitoring/server-errors';
import { ERROR_MESSAGES } from '@/lib/http/user-messages';

export { ERROR_MESSAGES } from '@/lib/http/user-messages';

function describe(err: unknown): string {
  if (!err) return 'unknown';
  if (err instanceof Error) return `${err.name}: ${err.message}`;
  if (typeof err === 'object') {
    const e = err as { code?: unknown; message?: unknown; details?: unknown };
    return [e.code, e.message, e.details].filter((v) => typeof v === 'string' && v).join(' ') || 'unknown';
  }
  return String(err);
}

/** Logs the real error (console + app_error_events) and answers with a Hebrew message. */
export function serverErrorResponse(
  err: unknown,
  source: string,
  { status = 500, message = ERROR_MESSAGES.server }: { status?: number; message?: string } = {},
): NextResponse {
  const detail = describe(err);
  console.error(`[${source}]`, detail);
  reportServerError({ source, status, detail });
  return NextResponse.json({ error: message }, { status });
}
