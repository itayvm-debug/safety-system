/** ביטוח חובה "לא נדרש" — רק כלי צמ"ה (החלטת בעלים 2026-12-22). נתונים פיקטיביים בלבד. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('@/lib/auth/company-context', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).companyContextMock());
vi.mock('@/lib/supabase/server', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).supabaseServerMock());

import { harness, COMPANY_A, COMPANY_B, jsonRequest, idParams } from '@/app/api/__tests__/helpers/route-harness';
import { PATCH } from '@/app/api/heavy-equipment/[id]/route';
import { getHeavyEquipmentStatus, getHeavyMandatoryInsuranceStatus, getVehicleStatus } from '@/lib/documents/status';
import { buildHeavyEquipmentIssues } from '@/lib/documents/issues';
import type { HeavyEquipment, Vehicle } from '@/types';

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const ins = (over: object) => ({ id: 'i', insurance_type: 'ביטוח חובה', file_url: null, expiry_date: null, ...over });
const machine = (over: object = {}) => ({
  id: 'he', description: 'מלגזה', license_file_url: 'l.pdf', license_expiry: '2099-01-01',
  police_permit_required: false, is_active: true, is_archived: false, heavy_equipment_insurances: [], ...over,
}) as unknown as HeavyEquipment;
const insIssue = (eq: HeavyEquipment) => buildHeavyEquipmentIssues(eq).find((i) => i.id.endsWith('-ins'));

describe('סטטוס', () => {
  it('ברירת מחדל: חסר ביטוח = הכלי אדום', () => {
    expect(getHeavyMandatoryInsuranceStatus(machine())).toBe('missing');
    expect(getHeavyEquipmentStatus(machine())).toBe('missing');
    expect(insIssue(machine())).toBeDefined();
  });

  it('"לא נדרש": בלי ליקוי, הכלי תקין — גם בלי קובץ וגם כשהביטוח השמור פג', () => {
    for (const list of [[], [ins({ file_url: 'x.pdf', expiry_date: '2020-01-01' })]]) {
      const eq = machine({ mandatory_insurance_required: false, heavy_equipment_insurances: list });
      expect(getHeavyMandatoryInsuranceStatus(eq)).toBe('not_required');
      expect(insIssue(eq)).toBeUndefined();
      expect(getHeavyEquipmentStatus(eq)).toBe('valid');
    }
  });

  it('ביטול הסימון מחזיר את הביטוח השמור לבדיקה', () => {
    const eq = machine({ mandatory_insurance_required: true, heavy_equipment_insurances: [ins({ file_url: 'x.pdf', expiry_date: '2020-01-01' })] });
    expect(getHeavyEquipmentStatus(eq)).toBe('expired');
  });

  it('רכב: ביטוח חובה נשאר חובה גם אם נשלח לו השדה', () => {
    const v = { vehicle_licenses: [{ file_url: 'l.pdf', expiry_date: '2099-01-01' }], vehicle_insurances: [], mandatory_insurance_required: false };
    expect(getVehicleStatus(v as unknown as Vehicle)).toBe('missing');
    for (const f of ['components/vehicles/VehicleDetail.tsx', 'app/api/vehicles/[id]/route.ts']) expect(src(f)).not.toContain('mandatory_insurance_required');
  });

  it('הייצוא ל-Excel ול-PDF משתמש באותו סטטוס', () => {
    for (const f of ['generateExcel', 'generatePdf']) expect(src(`lib/export/${f}.ts`)).toContain('getHeavyMandatoryInsuranceStatus(eq)');
  });
});

describe('PATCH', () => {
  const row = (id: string) => harness.rows('heavy_equipment').find((r) => r.id === id)!;
  const patch = (id: string, v: unknown) => PATCH(jsonRequest('/x', 'PATCH', { mandatory_insurance_required: v }), idParams(id));
  beforeEach(() => harness.reset({
    heavy_equipment: [
      { id: 'he-a', company_id: COMPANY_A, description: 'א', mandatory_insurance_required: true },
      { id: 'he-b', company_id: COMPANY_B, description: 'ב', mandatory_insurance_required: true },
    ],
    heavy_equipment_insurances: [{ id: 'i1', company_id: COMPANY_A, heavy_equipment_id: 'he-a', insurance_type: 'ביטוח חובה', file_url: 'keep.pdf', expiry_date: '2027-01-01' }],
  }));

  it('סימון וביטול נשמרים, הקובץ והתאריך לא נמחקים', async () => {
    expect((await patch('he-a', false)).status).toBe(200);
    expect(row('he-a').mandatory_insurance_required).toBe(false);
    expect((await patch('he-a', true)).status).toBe(200);
    expect(row('he-a').mandatory_insurance_required).toBe(true);
    expect(harness.rows('heavy_equipment_insurances')[0]).toMatchObject({ file_url: 'keep.pdf', expiry_date: '2027-01-01' });
  });

  it('ערך לא תקין 400, צפייה בלבד 403, חברה אחרת 404 — בלי שינוי', async () => {
    const bad = await patch('he-a', 'no');
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toMatch(/[א-ת]/);
    expect((await patch('he-b', false)).status).toBe(404);
    harness.role = 'member';
    expect((await patch('he-a', false)).status).toBe(403);
    expect(row('he-a').mandatory_insurance_required).toBe(true);
    expect(row('he-b').mandatory_insurance_required).toBe(true);
  });
});
