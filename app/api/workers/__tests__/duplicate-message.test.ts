/**
 * Owner report 2026-12-03: changing a worker's passport said only "עובד עם מזהה זה כבר קיים בחברה".
 * The number belonged to another, inactive worker (hidden from the default list) — the owner thought the
 * check still saw a worker he had permanently deleted. The 409 must name the worker and say where to find
 * them, and the lookup must stay inside the active company.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const COMPANY = 'bbbbbbbb-0000-0000-0000-000000000002';
const WORKER_ID = 'worker00-0000-0000-0000-000000000001';

vi.mock('@/lib/auth/company-context', () => ({
  requireCompanyAdminRole: vi.fn(async () => ({ context: { companyId: COMPANY }, error: null })),
  getCurrentCompanyContext: vi.fn(async () => ({ context: { companyId: COMPANY }, error: null })),
}));

const db = vi.hoisted(() => ({
  existing: null as Record<string, unknown> | null,
  filters: [] as [string, string, unknown][],
  updated: false,
}));

vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => {
    const chain: Record<string, unknown> = {};
    for (const m of ['from', 'select', 'limit', 'order', 'insert']) chain[m] = vi.fn(() => chain);
    chain.update = vi.fn(() => { db.updated = true; return chain; });
    chain.eq = vi.fn((c: string, v: unknown) => { db.filters.push(['eq', c, v]); return chain; });
    chain.neq = vi.fn((c: string, v: unknown) => { db.filters.push(['neq', c, v]); return chain; });
    chain.maybeSingle = vi.fn(() => Promise.resolve({ data: db.existing, error: null }));
    chain.single = vi.fn(() => Promise.resolve({ data: { id: 'new' }, error: null }));
    return chain;
  },
}));

import { PUT } from '../[id]/route';
import { POST } from '../route';

const req = (body: object) => new NextRequest('http://localhost/api/workers', {
  method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
const foreign = { full_name: 'עובד בעריכה', is_foreign_worker: true, passport_number: ' P1234567 ' };

beforeEach(() => { db.existing = null; db.filters = []; db.updated = false; });

describe('duplicate identity → names the other worker in this company', () => {
  it('PUT: an inactive worker holds the passport → name + where to find them, nothing saved', async () => {
    db.existing = { id: 'other-1', full_name: 'עובד ותיק', is_active: false, is_archived: false };
    const res = await PUT(req(foreign), { params: Promise.resolve({ id: WORKER_ID }) });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toContain('עובד ותיק');
    expect(body.error).toContain('לא פעיל');
    expect(body.error).toContain('מספר הדרכון');
    expect(body.error).not.toContain('במערכת');
    expect(body.existing_worker_id).toBe('other-1');
    expect(db.updated).toBe(false);
    // looked up inside the active company, excluding the worker being edited, trimmed value
    expect(db.filters).toContainEqual(['eq', 'company_id', COMPANY]);
    expect(db.filters).toContainEqual(['neq', 'id', WORKER_ID]);
    expect(db.filters).toContainEqual(['eq', 'passport_number', 'P1234567']);
  });

  it('POST: an archived worker holds the ID → says "בארכיון"', async () => {
    db.existing = { id: 'other-2', full_name: 'עובד בארכיון', is_active: true, is_archived: true };
    const res = await POST(req({ full_name: 'עובד חדש', is_foreign_worker: false, national_id: '123456782' }));
    expect(res.status).toBe(409);
    const { error } = await res.json();
    expect(error).toContain('עובד בארכיון');
    expect(error).toContain('בארכיון');
    expect(error).toContain('מספר תעודת הזהות');
    expect(db.filters).toContainEqual(['eq', 'company_id', COMPANY]);
  });

  it('an active worker → name only, no hiding hint', async () => {
    db.existing = { id: 'other-3', full_name: 'דני', is_active: true, is_archived: false };
    const { error } = await (await PUT(req(foreign), { params: Promise.resolve({ id: WORKER_ID }) })).json();
    expect(error).toContain('"דני"');
    expect(error).not.toContain('לא פעיל');
    expect(error).not.toContain('בארכיון');
  });
});
