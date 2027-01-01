/** מספר עובד פנימי (2026-12-22) — נתיבי ה-API. נתונים פיקטיביים בלבד. */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/auth/company-context', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).companyContextMock());
vi.mock('@/lib/supabase/server', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).supabaseServerMock());

import { harness, COMPANY_A, COMPANY_B, jsonRequest, idParams } from '@/app/api/__tests__/helpers/route-harness';
import { POST } from '../route';
import { PUT } from '../[id]/route';

const row = (id: string) => harness.rows('workers').find((r) => r.id === id)!;
const foreign = { full_name: 'Test One', is_foreign_worker: true, passport_number: 'P1234567' };
const put = (id: string, body: Record<string, unknown>) => PUT(jsonRequest('/x', 'PUT', body), idParams(id));

beforeEach(() => {
  harness.reset({
    workers: [
      { id: 'w1', company_id: COMPANY_A, ...foreign, national_id: null, employee_number: '0042', is_active: true, is_archived: false },
      { id: 'w2', company_id: COMPANY_A, full_name: 'Test Two', is_foreign_worker: true, passport_number: 'P7654321', employee_number: null, is_active: true, is_archived: false },
      { id: 'b1', company_id: COMPANY_B, full_name: 'Test B', is_foreign_worker: true, passport_number: 'P9999999', employee_number: '77', is_active: true, is_archived: false },
    ],
    documents: [],
  });
});

describe('מספר עובד', () => {
  it('החלפת דרכון לא משנה את מספר העובד, גם מטופס ישן שלא שולח אותו', async () => {
    const res = await put('w1', { ...foreign, passport_number: 'P2222222' });
    expect(res.status).toBe(200);
    expect(row('w1')).toMatchObject({ passport_number: 'P2222222', employee_number: '0042' });
  });

  it('נשמר כטקסט (אפסים מובילים), ונמחק כשמרוקנים אותו', async () => {
    expect((await put('w2', { ...foreign, full_name: 'Test Two', passport_number: 'P7654321', employee_number: ' 007 ' })).status).toBe(200);
    expect(row('w2').employee_number).toBe('007');
    await put('w2', { ...foreign, full_name: 'Test Two', passport_number: 'P7654321', employee_number: null });
    expect(row('w2').employee_number).toBeNull();
  });

  it('עובד חדש: עם מספר ובלי מספר', async () => {
    const a = await POST(jsonRequest('/x', 'POST', { ...foreign, full_name: 'New', passport_number: 'P3333333', employee_number: '55' }));
    expect(a.status).toBe(201);
    expect(harness.rows('workers').at(-1)).toMatchObject({ company_id: COMPANY_A, employee_number: '55' });
    const b = await POST(jsonRequest('/x', 'POST', { ...foreign, full_name: 'New2', passport_number: 'P4444444' }));
    expect(b.status).toBe(201);
    expect(harness.rows('workers').at(-1)!.employee_number).toBeNull();
  });

  it('מספר תפוס בחברה → 409 בעברית עם שם העובד; אותו מספר בחברה אחרת מותר', async () => {
    const dup = await put('w2', { ...foreign, full_name: 'Test Two', passport_number: 'P7654321', employee_number: '0042' });
    expect(dup.status).toBe(409);
    expect((await dup.json()).error).toMatch(/מספר העובד.*Test One/);
    expect(row('w2').employee_number).toBeNull();
    const dupNew = await POST(jsonRequest('/x', 'POST', { ...foreign, full_name: 'N', passport_number: 'P5555555', employee_number: '0042' }));
    expect(dupNew.status).toBe(409);
    const other = await put('w2', { ...foreign, full_name: 'Test Two', passport_number: 'P7654321', employee_number: '77' });
    expect(other.status).toBe(200);
  });

  it('שמירה חוזרת של אותו עובד עם המספר שלו לא נחשבת כפילות', async () => {
    expect((await put('w1', { ...foreign, employee_number: '0042' })).status).toBe(200);
  });

  it('ארוך מדי → 400; צפייה בלבד → 403', async () => {
    expect((await put('w2', { ...foreign, passport_number: 'P7654321', employee_number: '1'.repeat(21) })).status).toBe(400);
    harness.role = 'member';
    expect((await put('w2', { ...foreign, passport_number: 'P7654321', employee_number: '5' })).status).toBe(403);
  });
});

describe('ארץ של עובד זר', () => {
  it('נשמרת בעובד חדש, ולא נשמרת לישראלי', async () => {
    await POST(jsonRequest('/x', 'POST', { ...foreign, passport_number: 'P4444444', citizenship: ' ירדן ' }));
    expect(harness.rows('workers').at(-1)).toMatchObject({ citizenship: 'ירדן' });
    await POST(jsonRequest('/x', 'POST', { full_name: 'IL', is_foreign_worker: false, national_id: '123456782', citizenship: 'ירדן' }));
    expect(harness.rows('workers').at(-1)).toMatchObject({ full_name: 'IL', citizenship: null });
  });

  it('עריכה מעדכנת אותה; טופס ישן שלא שולח אותה לא מוחק', async () => {
    expect((await put('w1', { ...foreign, citizenship: 'תאילנד' })).status).toBe(200);
    await put('w1', foreign);
    expect(row('w1').citizenship).toBe('תאילנד');
  });
});
