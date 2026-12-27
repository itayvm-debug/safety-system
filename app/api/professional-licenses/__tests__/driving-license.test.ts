/**
 * Owner report 2026-12-27: the same worker had a valid driving licence under "רישיונות מקצועיים"
 * and an expired one under "מנהל עבודה". One driving licence per worker, in one place.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/auth/company-context', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).companyContextMock());
vi.mock('@/lib/supabase/server', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).supabaseServerMock());

import { NextRequest } from 'next/server';
import { COMPANY_A, harness } from '@/app/api/__tests__/helpers/route-harness';
import { POST } from '../route';
import { PATCH } from '../[id]/route';
import { POST as managerPOST } from '@/app/api/manager-licenses/route';
import { PATCH as managerPATCH } from '@/app/api/manager-licenses/[id]/route';
import { isDrivingLicense } from '@/lib/workers/driving-license';
import ManagerDocumentsCard from '@/components/workers/ManagerDocumentsCard';
import { buildWorkerIssues } from '@/lib/documents/issues';
import type { ManagerLicense, WorkerWithDocuments } from '@/types';

const req = (method: string, body: object) => new NextRequest('http://localhost/api/x', {
  method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' },
});
const add = (over: object) => POST(req('POST', { worker_id: 'w1', license_type: 'רישיון נהיגה B', expiry_date: '2030-01-01', ...over }));
const patch = (id: string, body: object) => PATCH(req('PATCH', body), { params: Promise.resolve({ id }) });

beforeEach(() => harness.reset({
  workers: [{ id: 'w1', company_id: COMPANY_A }, { id: 'w2', company_id: COMPANY_A }],
  professional_licenses: [
    { id: 'l1', worker_id: 'w1', license_type: 'רישיון נהיגה', expiry_date: '2026-12-07', file_url: null },
    { id: 'l2', worker_id: 'w1', license_type: 'חשמלאי מעשי', expiry_date: '2030-01-01', file_url: null },
  ],
  manager_licenses: [{ id: 'm1', worker_id: 'w1', license_type: 'אחר', file_url: null }],
}));

describe('one driving licence per worker', () => {
  it('refuses a second one, whatever its class, and still takes other licences and other workers', async () => {
    expect((await add({})).status).toBe(409);
    expect((await add({ license_type: 'רשיון נהיגה והיתרים' })).status).toBe(409);
    expect((await patch('l2', { license_type: 'רישיון נהיגה C' })).status).toBe(409);
    expect((await add({ license_type: 'היתר מלגזה' })).status).toBe(201);
    expect((await add({ worker_id: 'w2' })).status).toBe(201);
  });
  it('is renewed in place: new date and class on the same record', async () => {
    expect((await patch('l1', { license_type: 'רישיון נהיגה B', expiry_date: '2036-12-07' })).status).toBe(200);
    expect(harness.rows('professional_licenses')[0]).toMatchObject({ id: 'l1', license_type: 'רישיון נהיגה B', expiry_date: '2036-12-07' });
    expect(harness.rows('professional_licenses')).toHaveLength(2);
  });
  it('is never saved or shown under the work manager', async () => {
    expect((await managerPOST(req('POST', { worker_id: 'w1', license_type: 'רישיון נהיגה' }))).status).toBe(400);
    expect((await managerPATCH(req('PATCH', { license_type: 'רישיון נהיגה' }), { params: Promise.resolve({ id: 'm1' }) })).status).toBe(400);
    const html = renderToStaticMarkup(createElement(ManagerDocumentsCard, {
      workerId: 'w1', onLicensesChange: () => {},
      licenses: [{ id: 'm', worker_id: 'w1', license_type: 'רישיון נהיגה', file_url: null, expiry_date: null } as unknown as ManagerLicense],
    }));
    expect(html).toContain('רישום במרשם מנהלי עבודה');
    expect(html).not.toContain('רישיון נהיגה');
  });
  it('an old copy under the work manager adds no issue, and the English label is shown in Hebrew', () => {
    const worker = (manager_licenses: object[]) => ({
      id: 'w1', full_name: 'x', is_active: true, is_foreign_worker: false, is_responsible_site_manager: true,
      documents: [], safety_briefings: [], height_restrictions: [], vehicles: [], manager_licenses,
      professional_licenses: [{ id: 'l', license_type: 'driver', file_url: null, expiry_date: null }],
    }) as unknown as WorkerWithDocuments;
    const old = { id: 'm', license_type: 'רישיון נהיגה', file_url: 'documents/a.pdf', expiry_date: '2020-01-01' };
    const problems = buildWorkerIssues(worker([old])).map((i) => i.problem);
    expect(problems).toEqual(buildWorkerIssues(worker([])).map((i) => i.problem));
    expect(problems).toContain('רישיון מקצועי: רישיון נהיגה');
  });
  it('knows a driving licence from a permit', () => {
    for (const t of ['driver', 'רישיון נהיגה', 'רישיון נהיגה CE', 'רשיון נהיגה והיתרים']) expect(isDrivingLicense(t), t).toBe(true);
    for (const t of ['היתר מלגזה', 'חשמלאי מעשי', '', null]) expect(isDrivingLicense(t), String(t)).toBe(false);
  });
});
