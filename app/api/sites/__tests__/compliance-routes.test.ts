/**
 * Compliance 2026 routes: sites + site checks, 3א foreign-worker training, and the company exemption.
 * Company isolation, admin-only writes, fresh-upload receipts, server-computed expiry. Fake data only.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/auth/company-context', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).companyContextMock());
vi.mock('@/lib/supabase/server', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).supabaseServerMock());

import { harness, COMPANY_A, COMPANY_B, jsonRequest, idParams } from '@/app/api/__tests__/helpers/route-harness';
import { issueUploadPath } from '@/lib/storage/file-paths';
import { todayIsrael } from '@/lib/validation/fields';
import { siteCheckExpiry } from '@/lib/compliance/site-checks';
import { GET as LIST_SITES, POST as CREATE_SITE } from '../route';
import { GET as GET_SITE, PATCH as PATCH_SITE, DELETE as DELETE_SITE } from '../[id]/route';
import { POST as ADD_CHECK } from '../[id]/checks/route';
import { PATCH as PATCH_ENTRY, POST as ADD_TRAINING } from '@/app/api/workers/[id]/foreign-training/route';
import { GET as GET_COMPLIANCE, PATCH as PATCH_COMPLIANCE } from '@/app/api/company/compliance/route';

const today = todayIsrael();

beforeEach(() => {
  harness.role = 'admin';
  harness.reset({
    companies: [
      { id: COMPANY_A, name: 'חברה א', foreign_training_exempt: false, foreign_training_exempt_reason: null },
      { id: COMPANY_B, name: 'חברה ב', foreign_training_exempt: true, foreign_training_exempt_reason: 'סיבה של ב' },
    ],
    workers: [
      { id: 'mgr-a', company_id: COMPANY_A, is_responsible_site_manager: true, is_archived: false, is_foreign_worker: false },
      { id: 'mgr-b', company_id: COMPANY_B, is_responsible_site_manager: true, is_archived: false, is_foreign_worker: false },
      { id: 'fw-a', company_id: COMPANY_A, is_foreign_worker: true, is_archived: false },
      { id: 'il-a', company_id: COMPANY_A, is_foreign_worker: false, is_archived: false },
      { id: 'fw-b', company_id: COMPANY_B, is_foreign_worker: true, is_archived: false },
    ],
    sites: [
      { id: 'site-a', company_id: COMPANY_A, name: 'אתר א', is_active: true },
      { id: 'site-b', company_id: COMPANY_B, name: 'אתר ב', is_active: true },
    ],
    site_checks: [],
    foreign_worker_trainings: [],
  });
});

describe('sites', () => {
  it('GET lists only this company’s sites', async () => {
    const body = await (await LIST_SITES()).json();
    expect(body.map((s: { id: string }) => s.id)).toEqual(['site-a']);
  });

  it('POST creates a site in the caller’s company; the manager must be our site manager', async () => {
    const ok = await CREATE_SITE(jsonRequest('/api/sites', 'POST', { name: 'אתר חדש', manager_id: 'mgr-a', company_id: COMPANY_B }));
    expect(ok.status).toBe(200);
    expect(harness.rows('sites').at(-1)).toMatchObject({ name: 'אתר חדש', company_id: COMPANY_A, manager_id: 'mgr-a' });

    const foreignMgr = await CREATE_SITE(jsonRequest('/api/sites', 'POST', { name: 'אתר', manager_id: 'mgr-b' }));
    expect(foreignMgr.status).toBe(400);
    const notMgr = await CREATE_SITE(jsonRequest('/api/sites', 'POST', { name: 'אתר', manager_id: 'il-a' }));
    expect(notMgr.status).toBe(400);
    const noName = await CREATE_SITE(jsonRequest('/api/sites', 'POST', { name: ' ' }));
    expect(noName.status).toBe(400);
  });

  it('a member cannot create, edit or delete', async () => {
    harness.role = 'member';
    expect((await CREATE_SITE(jsonRequest('/api/sites', 'POST', { name: 'אתר' }))).status).toBe(403);
    expect((await PATCH_SITE(jsonRequest('/x', 'PATCH', { name: 'x' }), idParams('site-a'))).status).toBe(403);
    expect((await DELETE_SITE(jsonRequest('/x', 'DELETE'), idParams('site-a'))).status).toBe(403);
  });

  it('another company’s site: 404 on read, edit, delete and adding a check', async () => {
    expect((await GET_SITE(jsonRequest('/x', 'GET'), idParams('site-b'))).status).toBe(404);
    expect((await PATCH_SITE(jsonRequest('/x', 'PATCH', { name: 'גניבה' }), idParams('site-b'))).status).toBe(404);
    expect((await DELETE_SITE(jsonRequest('/x', 'DELETE'), idParams('site-b'))).status).toBe(404);
    const file = issueUploadPath(COMPANY_A, 'documents', 'pdf');
    const res = await ADD_CHECK(jsonRequest('/x', 'POST', { check_type: 'site_sign', performed_at: today, file_url: file }), idParams('site-b'));
    expect(res.status).toBe(404);
    expect(harness.rows('sites').find((s) => s.id === 'site-b')?.name).toBe('אתר ב');
  });

  it('a site with recorded checks cannot be deleted (409) — only deactivated', async () => {
    harness.tables.site_checks.push({ id: 'c1', company_id: COMPANY_A, site_id: 'site-a', check_type: 'site_sign' });
    expect((await DELETE_SITE(jsonRequest('/x', 'DELETE'), idParams('site-a'))).status).toBe(409);
    expect((await PATCH_SITE(jsonRequest('/x', 'PATCH', { is_active: false }), idParams('site-a'))).status).toBe(200);
    expect(harness.rows('sites').find((s) => s.id === 'site-a')?.is_active).toBe(false);
  });
});

describe('site checks', () => {
  it('records a check with the expiry computed on the server (client expiry ignored)', async () => {
    const file = issueUploadPath(COMPANY_A, 'documents', 'pdf');
    const res = await ADD_CHECK(jsonRequest('/x', 'POST', {
      check_type: 'controller_visit', performed_at: today, file_url: file, expiry_date: '2099-01-01',
    }), idParams('site-a'));
    expect(res.status).toBe(200);
    const row = harness.rows('site_checks').at(-1)!;
    expect(row).toMatchObject({ company_id: COMPANY_A, site_id: 'site-a', file_url: file });
    expect(row.expiry_date).toBe(siteCheckExpiry('controller_visit', today));
  });

  it.each([
    ['unknown type', () => ({ check_type: 'x', performed_at: today, file_url: issueUploadPath(COMPANY_A, 'documents', 'pdf') })],
    ['future date', () => ({ check_type: 'site_sign', performed_at: '2999-01-01', file_url: issueUploadPath(COMPANY_A, 'documents', 'pdf') })],
    ['no file', () => ({ check_type: 'site_sign', performed_at: today })],
    ['another company’s receipt', () => ({ check_type: 'site_sign', performed_at: today, file_url: issueUploadPath(COMPANY_B, 'documents', 'pdf') })],
    ['a made-up path', () => ({ check_type: 'site_sign', performed_at: today, file_url: 'documents/1-abc.pdf' })],
  ])('rejects %s (400)', async (_l, body) => {
    const res = await ADD_CHECK(jsonRequest('/x', 'POST', body()), idParams('site-a'));
    expect(res.status).toBe(400);
    expect(harness.rows('site_checks')).toHaveLength(0);
  });
});

describe('3א foreign-worker training', () => {
  const valid = () => ({ training_date: today, institution: 'מוסד מוכר', hours: 8, language: 'תאית', file_url: issueUploadPath(COMPANY_A, 'documents', 'pdf') });

  it('records the training for our foreign worker', async () => {
    const res = await ADD_TRAINING(jsonRequest('/x', 'POST', valid()), idParams('fw-a'));
    expect(res.status).toBe(200);
    expect(harness.rows('foreign_worker_trainings').at(-1)).toMatchObject({ company_id: COMPANY_A, worker_id: 'fw-a', hours: 8 });
  });

  it.each([
    ['less than 8 hours', { hours: 7 }],
    ['no institution', { institution: '' }],
    ['future date', { training_date: '2999-01-01' }],
    ['no file', { file_url: undefined }],
  ])('rejects %s (400)', async (_l, over) => {
    const res = await ADD_TRAINING(jsonRequest('/x', 'POST', { ...valid(), ...over }), idParams('fw-a'));
    expect(res.status).toBe(400);
  });

  it('Israeli worker → 400; another company’s worker → 404', async () => {
    expect((await ADD_TRAINING(jsonRequest('/x', 'POST', valid()), idParams('il-a'))).status).toBe(400);
    expect((await ADD_TRAINING(jsonRequest('/x', 'POST', valid()), idParams('fw-b'))).status).toBe(404);
    expect((await PATCH_ENTRY(jsonRequest('/x', 'PATCH', { first_entry_date: '2026-01-01' }), idParams('fw-b'))).status).toBe(404);
    expect(harness.rows('foreign_worker_trainings')).toHaveLength(0);
  });

  it('first entry date + citizenship are saved; a future date is refused', async () => {
    const ok = await PATCH_ENTRY(jsonRequest('/x', 'PATCH', { first_entry_date: '2026-01-01', citizenship: 'תאילנד' }), idParams('fw-a'));
    expect(ok.status).toBe(200);
    expect(harness.rows('workers').find((w) => w.id === 'fw-a')).toMatchObject({ first_entry_date: '2026-01-01', citizenship: 'תאילנד' });
    expect((await PATCH_ENTRY(jsonRequest('/x', 'PATCH', { first_entry_date: '2999-01-01' }), idParams('fw-a'))).status).toBe(400);
  });

  it('a member cannot record', async () => {
    harness.role = 'member';
    expect((await ADD_TRAINING(jsonRequest('/x', 'POST', valid()), idParams('fw-a'))).status).toBe(403);
  });
});

describe('company exemption', () => {
  it('GET returns this company’s setting only', async () => {
    expect(await (await GET_COMPLIANCE()).json()).toEqual({ foreign_training_exempt: false, foreign_training_exempt_reason: null });
  });

  it('turning it on needs a reason; it is audited; turning it off clears the reason', async () => {
    expect((await PATCH_COMPLIANCE(jsonRequest('/x', 'PATCH', { foreign_training_exempt: true }))).status).toBe(400);
    const on = await PATCH_COMPLIANCE(jsonRequest('/x', 'PATCH', { foreign_training_exempt: true, foreign_training_exempt_reason: 'אין מוסד מוכר באזור' }));
    expect(on.status).toBe(200);
    expect(harness.rows('companies').find((c) => c.id === COMPANY_A)).toMatchObject({ foreign_training_exempt: true });
    expect(harness.rows('companies').find((c) => c.id === COMPANY_B)?.foreign_training_exempt_reason).toBe('סיבה של ב');
    expect(harness.rows('audit_logs').at(-1)).toMatchObject({ action: 'company.compliance_update', entity_id: COMPANY_A });

    await PATCH_COMPLIANCE(jsonRequest('/x', 'PATCH', { foreign_training_exempt: false, foreign_training_exempt_reason: 'x' }));
    expect(harness.rows('companies').find((c) => c.id === COMPANY_A)).toMatchObject({ foreign_training_exempt: false, foreign_training_exempt_reason: null });
  });

  it('a member cannot change it; a non-boolean is refused', async () => {
    expect((await PATCH_COMPLIANCE(jsonRequest('/x', 'PATCH', { foreign_training_exempt: 'yes' }))).status).toBe(400);
    harness.role = 'member';
    expect((await PATCH_COMPLIANCE(jsonRequest('/x', 'PATCH', { foreign_training_exempt: false }))).status).toBe(403);
  });
});
