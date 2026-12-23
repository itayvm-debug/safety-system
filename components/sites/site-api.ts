import { toUserMessage } from '@/lib/http/user-messages';
import { connectionErrorMessage } from '@/lib/http/connection-error';

export async function send(url: string, method: string, body?: unknown): Promise<{ ok: true; data: unknown } | { ok: false; userMessage: string }> {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return { ok: false, userMessage: toUserMessage(data.error, 'הפעולה נכשלה — נסה שוב.') };
    return { ok: true, data };
  } catch {
    return { ok: false, userMessage: connectionErrorMessage() };
  }
}
