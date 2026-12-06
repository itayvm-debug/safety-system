import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/monitoring/server-errors', () => ({ reportServerError: vi.fn() }));

import { serverErrorResponse, ERROR_MESSAGES } from '@/lib/http/api-errors';
import { reportServerError } from '@/lib/monitoring/server-errors';

describe('serverErrorResponse', () => {
  it('sends Hebrew to the browser; the real error goes to the log only', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = serverErrorResponse({ code: '23503', message: 'insert or update on table "documents" violates foreign key constraint' }, '/api/documents');
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toEqual({ error: ERROR_MESSAGES.server });
    expect(JSON.stringify(body)).not.toContain('foreign key');
    expect(reportServerError).toHaveBeenCalledWith(expect.objectContaining({ source: '/api/documents', status: 500, detail: expect.stringContaining('foreign key') }));
    expect(spy).toHaveBeenCalled();
  });

  it('custom status and Hebrew message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = serverErrorResponse(new Error('x'), 'src', { status: 503, message: 'לא זמין' });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe('לא זמין');
  });
});
