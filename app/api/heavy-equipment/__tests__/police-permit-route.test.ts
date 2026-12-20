/**
 * אישור תנועה משטרת ישראל + סוג כלי — נתיבי ה-API של כלי צמ"ה (2026-12-20).
 * שמירה, "לא נדרש" שלא מוחק, החלפה/מחיקה של קובץ, ולידציה, צפייה בלבד, הפרדת חברות.
 * נתונים פיקטיביים בלבד.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/auth/company-context', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).companyContextMock());
vi.mock('@/lib/supabase/server', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).supabaseServerMock());

import { harness, COMPANY_A, COMPANY_B, jsonRequest, idParams } from '@/app/api/__tests__/helpers/route-harness';
import { issueUploadPath } from '@/lib/storage/file-paths';
import { POST as CREATE } from '../route';
import { GET as GET_ONE, PATCH } from '../[id]/route';

const row = (id: string) => harness.rows('heavy_equipment').find((r) => r.id === id)!;

beforeEach(() => {
  harness.reset({
    heavy_equipment: [
      { id: 'he-a', company_id: COMPANY_A, description: 'מכבש משולב', equipment_kind: null,
        police_permit_file_url: null, police_permit_expiry: null, police_permit_required: true, inspection_class: null },
      { id: 'he-b', company_id: COMPANY_B, description: 'באגר של ב', equipment_kind: null,
        police_permit_file_url: 'b/permit.pdf', police_permit_expiry: '2027-05-01', police_permit_required: true, inspection_class: null },
    ],
    heavy_equipment_insurances: [],
  });
});

describe('שמירת האישור', () => {
  it('העלאה + תאריך נשמרים בכלי של החברה', async () => {
    const file = issueUploadPath(COMPANY_A, 'heavy-equipment', 'pdf');
    const r1 = await PATCH(jsonRequest('/x', 'PATCH', { police_permit_file_url: file }), idParams('he-a'));
    expect(r1.status).toBe(200);
    const r2 = await PATCH(jsonRequest('/x', 'PATCH', { police_permit_expiry: '2027-04-30' }), idParams('he-a'));
    expect(r2.status).toBe(200);
    expect(row('he-a')).toMatchObject({ police_permit_file_url: file, police_permit_expiry: '2027-04-30' });
  });

  it('החלפת קובץ, ומחיקת קובץ שמשאירה את התאריך', async () => {
    const first = issueUploadPath(COMPANY_A, 'heavy-equipment', 'pdf', Date.now() - 1000);
    const second = issueUploadPath(COMPANY_A, 'heavy-equipment', 'pdf', Date.now());
    await PATCH(jsonRequest('/x', 'PATCH', { police_permit_file_url: first, police_permit_expiry: '2027-01-01' }), idParams('he-a'));
    await PATCH(jsonRequest('/x', 'PATCH', { police_permit_file_url: second }), idParams('he-a'));
    expect(row('he-a').police_permit_file_url).toBe(second);
    await PATCH(jsonRequest('/x', 'PATCH', { police_permit_file_url: null }), idParams('he-a'));
    expect(row('he-a')).toMatchObject({ police_permit_file_url: null, police_permit_expiry: '2027-01-01' });
  });

  it('שינוי תאריך בלבד לא נוגע בקובץ', async () => {
    harness.tables.heavy_equipment[0].police_permit_file_url = 'kept.pdf';
    await PATCH(jsonRequest('/x', 'PATCH', { police_permit_expiry: '2028-02-29' }), idParams('he-a'));
    expect(row('he-a')).toMatchObject({ police_permit_file_url: 'kept.pdf', police_permit_expiry: '2028-02-29' });
  });

  it('"לא נדרש" וביטולו לא מוחקים קובץ או תאריך', async () => {
    Object.assign(harness.tables.heavy_equipment[0], { police_permit_file_url: 'kept.pdf', police_permit_expiry: '2027-01-01' });
    await PATCH(jsonRequest('/x', 'PATCH', { police_permit_required: false }), idParams('he-a'));
    expect(row('he-a')).toMatchObject({ police_permit_required: false, police_permit_file_url: 'kept.pdf', police_permit_expiry: '2027-01-01' });
    await PATCH(jsonRequest('/x', 'PATCH', { police_permit_required: true }), idParams('he-a'));
    expect(row('he-a')).toMatchObject({ police_permit_required: true, police_permit_file_url: 'kept.pdf' });
  });

  it('סוג "משאית" נשמר, והנתונים הקיימים לא נמחקים', async () => {
    Object.assign(harness.tables.heavy_equipment[0], { police_permit_file_url: 'kept.pdf' });
    expect((await PATCH(jsonRequest('/x', 'PATCH', { equipment_kind: 'truck' }), idParams('he-a'))).status).toBe(200);
    expect(row('he-a')).toMatchObject({ equipment_kind: 'truck', police_permit_file_url: 'kept.pdf' });
  });

  it('קלט לא תקין → 400 בעברית, בלי שינוי', async () => {
    for (const body of [{ equipment_kind: 'משאית' }, { police_permit_expiry: '31/12/2027' }, { police_permit_required: 'no' }]) {
      const res = await PATCH(jsonRequest('/x', 'PATCH', body), idParams('he-a'));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(/[א-ת]/);
    }
    expect(row('he-a')).toMatchObject({ equipment_kind: null, police_permit_expiry: null, police_permit_required: true });
  });

  it('כלי חדש: סוג נשמר, ואין שליחה של "לא נדרש" (ברירת המחדל של ה-DB = נדרש)', async () => {
    const res = await CREATE(jsonRequest('/api/heavy-equipment', 'POST', { description: 'משאית מים', equipment_kind: 'truck' }));
    expect(res.status).toBe(201);
    const created = harness.rows('heavy_equipment').at(-1)!;
    expect(created).toMatchObject({ company_id: COMPANY_A, equipment_kind: 'truck' });
    expect('police_permit_required' in created).toBe(false);
    const bad = await CREATE(jsonRequest('/api/heavy-equipment', 'POST', { description: 'x', equipment_kind: 'tank' }));
    expect(bad.status).toBe(400);
  });
});

describe('הרשאות והפרדת חברות', () => {
  it('צפייה בלבד (member) לא יכול לשנות את המסמך או את "לא נדרש"', async () => {
    harness.role = 'member';
    const file = issueUploadPath(COMPANY_A, 'heavy-equipment', 'pdf');
    for (const body of [{ police_permit_file_url: file }, { police_permit_expiry: '2027-01-01' }, { police_permit_required: false }, { equipment_kind: 'truck' }]) {
      expect((await PATCH(jsonRequest('/x', 'PATCH', body), idParams('he-a'))).status).toBe(403);
    }
    expect(row('he-a')).toMatchObject({ police_permit_file_url: null, police_permit_expiry: null, police_permit_required: true, equipment_kind: null });
    expect((await CREATE(jsonRequest('/api/heavy-equipment', 'POST', { description: 'x' }))).status).toBe(403);
  });

  it('כלי של חברה אחרת: 404 בקריאה ובעדכון, בלי שינוי', async () => {
    expect((await GET_ONE(jsonRequest('/x', 'GET'), idParams('he-b'))).status).toBe(404);
    const res = await PATCH(jsonRequest('/x', 'PATCH', { police_permit_required: false, police_permit_file_url: null }), idParams('he-b'));
    expect(res.status).toBe(404);
    expect(row('he-b')).toMatchObject({ police_permit_required: true, police_permit_file_url: 'b/permit.pdf' });
  });

  it('אי אפשר לצרף קובץ של חברה אחרת', async () => {
    const foreign = issueUploadPath(COMPANY_B, 'heavy-equipment', 'pdf');
    const res = await PATCH(jsonRequest('/x', 'PATCH', { police_permit_file_url: foreign }), idParams('he-a'));
    expect(res.status).toBe(403);
    expect(row('he-a').police_permit_file_url).toBeNull();
    const stolen = await PATCH(jsonRequest('/x', 'PATCH', { police_permit_file_url: 'b/permit.pdf' }), idParams('he-a'));
    expect(stolen.status).toBe(403);
  });
});
