/** העברה בין כלי צמ"ה לרכבים (2026-12-22). נתונים פיקטיביים בלבד. הטרנזקציה עצמה נבדקה מול ה-DB (README של המיגרציה). */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('@/lib/auth/company-context', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).companyContextMock());
vi.mock('@/lib/supabase/server', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).supabaseServerMock());

import { harness, COMPANY_A, COMPANY_B, jsonRequest, idParams } from '@/app/api/__tests__/helpers/route-harness';
import { POST } from '../route';
import { DELETE as DELETE_VEHICLE } from '../../vehicles/[id]/route';
import { sameEquipmentNumber } from '@/lib/equipment/number';

const H = '11111111-1111-4111-8111-111111111111', V = '22222222-2222-4222-8222-222222222222', T = '33333333-3333-4333-8333-333333333333';
const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const move = (b: Record<string, unknown>) => POST(jsonRequest('/api/equipment-move', 'POST', { source_id: H, direction: 'to_vehicle', name: 'טנדר', number: '99-999-01', ...b }));

beforeEach(() => {
  harness.reset({
    heavy_equipment: [{ id: H, company_id: COMPANY_A, description: 'טנדר', license_number: '9999901', is_archived: false, moved_to_id: null }],
    vehicles: [{ id: 'other-co', company_id: COMPANY_B, vehicle_number: '9999901', vehicle_type: 'x', is_archived: false, moved_to_id: null }],
    vehicle_licenses: [], vehicle_insurances: [],
  });
  harness.rpcResult = { data: T, error: null };
});

describe('העברה', () => {
  it('שולח לטרנזקציה את החברה של המשתמש ומחזיר את הכתובת החדשה; אותו מספר בחברה אחרת לא מפריע', async () => {
    const res = await move({});
    expect(res.status).toBe(200);
    expect((await res.json()).url).toBe(`/vehicles/${T}`);
    expect(harness.rpcCalls).toEqual([{ fn: 'move_equipment', args: expect.objectContaining({
      p_company_id: COMPANY_A, p_source_id: H, p_direction: 'to_vehicle', p_number: '99-999-01', p_merge_into: null }) }]);
  });

  it('אותו מספר כבר קיים ביעד (גם בכתיב אחר) → 409 עם הצעת מיזוג, בלי העברה; מיזוג עובר', async () => {
    harness.tables.vehicles.push({ id: V, company_id: COMPANY_A, vehicle_number: '9999901', vehicle_type: 'טנדר קיים', is_archived: false, moved_to_id: null });
    const res = await move({});
    expect(res.status).toBe(409);
    expect((await res.json()).existing).toEqual({ id: V, name: 'טנדר קיים', number: '9999901' });
    expect(harness.rpcCalls).toHaveLength(0);
    expect((await move({ merge_into: V })).status).toBe(200);
    expect(harness.rpcCalls[0].args.p_merge_into).toBe(V);
  });

  it('הכרטיס הקודם של אותו כלי (הועבר בעבר) לא נחשב כפילות; כפילות בארכיון → 409 בלי מיזוג', async () => {
    harness.tables.vehicles.push({ id: V, company_id: COMPANY_A, vehicle_number: '9999901', vehicle_type: 'x', is_archived: true, moved_to_id: H });
    expect((await move({})).status).toBe(200);
    harness.tables.vehicles.at(-1)!.moved_to_id = null;
    const res = await move({});
    expect(res.status).toBe(409);
    const d = await res.json();
    expect(d.existing).toBeUndefined();
    expect(d.error).toMatch(/ארכיון/);
  });

  it('קלט חסר או לא תקין, לא נמצא, צפייה בלבד', async () => {
    expect((await move({ number: '' })).status).toBe(400);
    expect((await move({ name: ' ' })).status).toBe(400);
    expect((await move({ direction: 'x' })).status).toBe(400);
    expect((await move({ source_id: 'x' })).status).toBe(404);
    expect((await move({ direction: 'to_heavy', equipment_kind: 'tank' })).status).toBe(400);
    harness.rpcResult = { data: null, error: { message: 'source not found', code: 'P0002' } };
    expect((await move({})).status).toBe(404);
    harness.role = 'member';
    harness.rpcCalls = [];
    expect((await move({})).status).toBe(403);
    expect(harness.rpcCalls).toHaveLength(0);
  });

  it('מחיקה לצמיתות של רכב מוחקת גם את העותק הנסתר שלו בצמ"ה, ורק אותו', async () => {
    harness.tables.vehicles.push({ id: V, company_id: COMPANY_A, vehicle_number: '1', is_archived: true, moved_to_id: null });
    harness.tables.heavy_equipment.push({ id: 'twin', company_id: COMPANY_A, is_archived: true, moved_to_id: V });
    expect((await DELETE_VEHICLE(jsonRequest('/x', 'DELETE'), idParams(V))).status).toBe(200);
    expect(harness.rows('heavy_equipment').map((r) => r.id)).toEqual([H]);
  });

  it('השוואת מספרים', () => {
    expect(sameEquipmentNumber('12-345-67', '1234567')).toBe(true);
    expect(sameEquipmentNumber('', '')).toBe(false);
    expect(sameEquipmentNumber(null, null)).toBe(false);
    expect(sameEquipmentNumber('123', '124')).toBe(false);
  });

  it('הכפתור בשני הכרטיסים, והארכיון לא מציג כרטיסים שהועברו', () => {
    expect(src('components/vehicles/VehicleDetail.tsx')).toContain('direction="to_heavy"');
    expect(src('components/heavy-equipment/HeavyEquipmentDetail.tsx')).toContain('direction="to_vehicle"');
    expect(src('app/archive/page.tsx').match(/\.is\('moved_to_id', null\)/g)).toHaveLength(2);
  });
});
