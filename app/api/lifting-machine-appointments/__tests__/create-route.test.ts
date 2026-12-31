/** מינוי מפעיל לכמה כלים בחתימה אחת, והמסמך נשמר יחד עם הרשומה (2026-12-31). נתונים פיקטיביים בלבד. */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/auth/company-context', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).companyContextMock());
vi.mock('@/lib/supabase/server', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).supabaseServerMock());

import { harness, COMPANY_A, COMPANY_B, jsonRequest } from '@/app/api/__tests__/helpers/route-harness';
import { issueUploadPath } from '@/lib/storage/file-paths';
import { MAX_MACHINES } from '@/lib/lifting-machine-appointments/form';
import { POST } from '../route';

const saved = () => harness.rows('lifting_machine_appointments');
const create = (extra: Record<string, unknown>) => POST(jsonRequest('/x', 'POST', {
  worker_id: 'w-a', machine_name: 'שופל', appointer_name: 'חברה לדוגמה', appointment_date: '2026-12-31', ...extra,
}));

beforeEach(() => {
  harness.reset({
    workers: [{ id: 'w-a', company_id: COMPANY_A, full_name: 'בדיקה' }],
    heavy_equipment: [
      { id: 'e1', company_id: COMPANY_A }, { id: 'e2', company_id: COMPANY_A }, { id: 'other', company_id: COMPANY_B },
    ],
    lifting_machine_appointments: [],
  });
});

describe('POST /api/lifting-machine-appointments', () => {
  it('כמה כלים ומסמך נשמרים ברשומה אחת', async () => {
    const pdf_url = issueUploadPath(COMPANY_A, 'documents', 'pdf');
    const res = await create({ pdf_url, machines: [
      { equipment_id: 'e1', machine_name: ' שופל ', manufacturer: 'CAT', junk: 'x' },
      { equipment_id: 'e2', machine_name: 'באגר', power_type: 'hydraulic' },
      { equipment_id: null, machine_name: 'מנוף שכור' },
    ] });
    expect(res.status).toBe(201);
    expect(saved()).toHaveLength(1);
    expect(saved()[0]).toMatchObject({ pdf_url, machines: [
      { equipment_id: 'e1', machine_name: 'שופל', manufacturer: 'CAT' },
      { equipment_id: 'e2', machine_name: 'באגר', power_type: 'hydraulic' },
      { equipment_id: null, machine_name: 'מנוף שכור' },
    ] });
    expect(JSON.stringify(saved()[0].machines)).not.toContain('junk');
  });

  it('כלי של חברה אחרת, גם אם אינו הראשון ברשימה → 404', async () => {
    const res = await create({ machines: [{ equipment_id: 'e1', machine_name: 'שופל' }, { equipment_id: 'other', machine_name: 'באגר' }] });
    expect(res.status).toBe(404);
    expect(saved()).toHaveLength(0);
  });

  it('קובץ של חברה אחרת נדחה', async () => {
    const res = await create({ pdf_url: issueUploadPath(COMPANY_B, 'documents', 'pdf') });
    expect(res.status).toBe(403);
    expect(saved()).toHaveLength(0);
  });

  it.each([
    ['כלי בלי שם', [{ machine_name: ' ' }]],
    ['ערך ריק', [null]],
    ['לא רשימה', 'שופל'],
    ['אותו כלי פעמיים', [{ equipment_id: 'e1', machine_name: 'א' }, { equipment_id: 'e1', machine_name: 'א' }]],
    ['יותר מדי כלים', Array.from({ length: MAX_MACHINES + 1 }, () => ({ machine_name: 'א' }))],
  ])('%s → 400', async (_name, machines) => {
    expect((await create({ machines })).status).toBe(400);
    expect(saved()).toHaveLength(0);
  });
});
