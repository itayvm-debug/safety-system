/** Items on a site (boards, scaffold facades, excavations): routes and the status engine. Fake data only. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/auth/company-context', async () => (await import('@/app/api/__tests__/helpers/route-harness')).companyContextMock());
vi.mock('@/lib/supabase/server', async () => (await import('@/app/api/__tests__/helpers/route-harness')).supabaseServerMock());
import { COMPANY_A, COMPANY_B, harness, idParams, jsonRequest } from '@/app/api/__tests__/helpers/route-harness';
import { issueUploadPath } from '@/lib/storage/file-paths';
import { todayIsrael } from '@/lib/validation/fields';
import type { Site, SiteCheck, SiteItem } from '@/types';
import { awaitsRecheck, siteCheckExpiry, siteCheckStates, SITE_CHECK_TYPES, SITE_ITEM_KINDS } from '@/lib/compliance/site-checks';
import { getDocumentStatus, getSiteStatus } from '@/lib/documents/status';
import { buildSiteIssues } from '@/lib/documents/issues';
import { POST as CREATE_SITE } from '../route';
import { POST as ADD_ITEM } from '../[id]/items/route';
import { POST as ADD_CHECK } from '../[id]/checks/route';
import { DELETE as DELETE_ITEM, PATCH as PATCH_ITEM } from '@/app/api/site-items/[id]/route';

const today = todayIsrael();
beforeEach(() => harness.reset({
  sites: [{ id: 's-a', company_id: COMPANY_A, name: 'א' }, { id: 's-a2', company_id: COMPANY_A, name: 'א2' }, { id: 's-b', company_id: COMPANY_B, name: 'ב' }],
  site_items: [
    { id: 'board', company_id: COMPANY_A, site_id: 's-a', kind: 'electrical_board', name: 'ראשי', is_active: true },
    { id: 'north', company_id: COMPANY_A, site_id: 's-a', kind: 'scaffold', name: 'צפון', is_active: true },
    { id: 'other', company_id: COMPANY_A, site_id: 's-a2', kind: 'electrical_board', name: 'אחר', is_active: true },
    { id: 'b-item', company_id: COMPANY_B, site_id: 's-b', kind: 'electrical_board', name: 'ב', is_active: true },
  ],
  site_checks: [],
}));
const file = () => issueUploadPath(COMPANY_A, 'documents', 'pdf');
const check = (over = {}) => ADD_CHECK(jsonRequest('/x', 'POST', { check_type: 'rcd_weekly', item_id: 'board', performed_at: today, file_url: file(), method: 'signed', answers: ['ok', 'ok', 'ok', 'ok'], signer_name: 'מנהל', ...over }), idParams('s-a'));

describe('routes', () => {
  it('a new site gets its main electrical board', async () => {
    const res = await CREATE_SITE(jsonRequest('/x', 'POST', { name: 'אתר חדש' }));
    expect((await res.json()).site_items).toHaveLength(1);
    expect(harness.rows('site_items').at(-1)).toMatchObject({ kind: 'electrical_board', company_id: COMPANY_A, is_active: true });
  });
  it('the board cannot be created → no site is left without it', async () => {
    harness.failOn = [{ table: 'site_items', op: 'insert' }];
    expect((await CREATE_SITE(jsonRequest('/x', 'POST', { name: 'אתר חדש' }))).status).toBe(500);
    expect(harness.rows('sites')).toHaveLength(3);
  });
  it('adds an item; refuses a bad kind, an empty name and another company’s site', async () => {
    const add = (site: string, body: unknown) => ADD_ITEM(jsonRequest('/x', 'POST', body), idParams(site));
    expect((await add('s-a', { kind: 'scaffold', name: 'חזית דרום' })).status).toBe(200);
    expect((await add('s-a', { kind: 'x', name: 'a' })).status).toBe(400);
    expect((await add('s-a', { kind: 'scaffold', name: ' ' })).status).toBe(400);
    expect((await add('s-b', { kind: 'scaffold', name: 'a' })).status).toBe(404);
  });
  it('a signed check: role from the type, expiry from the server', async () => {
    expect((await check({ signer_role: 'מהנדס' })).status).toBe(200);
    expect(harness.rows('site_checks')[0]).toMatchObject({ item_id: 'board', method: 'signed', signer_role: 'מנהל עבודה', signer_name: 'מנהל', expiry_date: siteCheckExpiry('rcd_weekly', today) });
  });
  it.each([
    ['no item', { item_id: null }], ['item of another kind', { item_id: 'north' }], ['item of another site', { item_id: 'other' }], ['another company’s item', { item_id: 'b-item' }],
    ['no signer', { signer_name: '' }], ['licence required', { check_type: 'rcd_test', answers: ['ok', 'ok'] }], ['a line that is not in order', { answers: ['ok', 'na', 'ok', 'ok'] }], ['missing answers', { answers: undefined }], ['a document-only type', { check_type: 'scaffold_plan', item_id: 'north' }],
  ])('refuses %s', async (_l, over) => {
    expect((await check(over)).status).toBe(400);
    expect(harness.rows('site_checks')).toHaveLength(0);
  });
  it('events: only those of the kind; a change also asks for a new approval; null clears', async () => {
    const patch = (id: string, body: unknown) => PATCH_ITEM(jsonRequest('/x', 'PATCH', body), idParams(id));
    expect((await patch('board', { recheck_reason: 'weather' })).status).toBe(400);
    expect((await (await patch('north', { recheck_reason: 'weather' })).json()).reapprove_at).toBeUndefined();
    expect((await (await patch('north', { recheck_reason: 'change' })).json()).reapprove_at).toBeTruthy();
    expect((await patch('b-item', { name: 'x' })).status).toBe(404);
  });
  it('a report made by mistake is undone without losing an earlier genuine one', async () => {
    const patch = async (body: unknown) => (await PATCH_ITEM(jsonRequest('/x', 'PATCH', body), idParams('north')));
    const changed = await (await patch({ recheck_reason: 'change' })).json();
    await patch({ recheck_reason: 'weather' });
    expect(await (await patch({ recheck_reason: null })).json()).toMatchObject({ recheck_reason: 'change', reapprove_at: changed.reapprove_at, recheck_at: changed.recheck_at });
    expect((await patch({ recheck_reason: null })).status).toBe(409);
  });
  it('an item with checks is not deleted; a member cannot change', async () => {
    await check();
    expect((await DELETE_ITEM(jsonRequest('/x', 'DELETE'), idParams('board'))).status).toBe(409);
    expect((await DELETE_ITEM(jsonRequest('/x', 'DELETE'), idParams('north'))).status).toBe(200);
    expect((await DELETE_ITEM(jsonRequest('/x', 'DELETE'), idParams('b-item'))).status).toBe(404);
    harness.role = 'member';
    expect((await PATCH_ITEM(jsonRequest('/x', 'PATCH', { name: 'x' }), idParams('board'))).status).toBe(403);
    expect((await check()).status).toBe(403);
  });
});

describe('status', () => {
  const item = (over: Partial<SiteItem> = {}): SiteItem => ({ id: 'i1', company_id: 'c', site_id: 's', kind: 'scaffold', name: 'צפון', is_active: true, recheck_at: null, recheck_reason: null, reapprove_at: null, created_at: '', ...over });
  const done = (check_type: string, performed_at: string, over: Partial<SiteCheck> = {}): SiteCheck => ({
    id: check_type + performed_at, company_id: 'c', site_id: 's', check_type, item_id: 'i1', performed_at, expiry_date: siteCheckExpiry(check_type, performed_at),
    file_url: 'documents/x.pdf', notes: null, created_at: `${performed_at}T08:00:00Z`, ...over });
  const status = (code: string, items: SiteItem[], checks: SiteCheck[], on: string) =>
    siteCheckStates({ site_items: items, site_checks: checks }, getDocumentStatus, on).find((s) => s.type.code === code && s.item?.id === 'i1');

  it('weekly: green, yellow a day before and on the due day, red after', () => {
    const c = [done('scaffold_weekly', '2026-12-06')];
    const at = (d: string) => status('scaffold_weekly', [item()], c, d)?.status;
    expect(['2026-12-06', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'].map(at)).toEqual(['valid', 'valid', 'expiring_soon', 'expiring_soon', 'expired']);
  });
  it('daily: green the same day, yellow on the next work day, red after it; Friday and Saturday are never green without a check', () => {
    const at = (perf: string, d: string) => status('excavation_daily', [item({ kind: 'excavation' })], [done('excavation_daily', perf)], d)?.status;
    expect([at('2026-12-07', '2026-12-07'), at('2026-12-07', '2026-12-08'), at('2026-12-07', '2026-12-09')]).toEqual(['valid', 'expiring_soon', 'expired']);
    expect([at('2026-12-10', '2026-12-11'), at('2026-12-10', '2026-12-12')]).toEqual(['expiring_soon', 'expiring_soon']);
    expect([at('2026-12-10', '2026-12-13'), at('2026-12-10', '2026-12-14')]).toEqual(['expiring_soon', 'expired']);
  });
  it('rain: the weekly check is needed again, the builder’s approval is not; a change needs both', () => {
    const c = [done('scaffold_weekly', '2026-12-06'), done('scaffold_approval', '2026-12-06')];
    const rain = [item({ recheck_at: '2026-12-07T06:00:00Z', recheck_reason: 'weather' })];
    expect(status('scaffold_weekly', rain, c, '2026-12-07')).toMatchObject({ status: 'expired', recheck: true });
    expect(status('scaffold_approval', rain, c, '2026-12-07')?.status).toBe('valid');
    const change = [item({ recheck_at: '2026-12-07T06:00:00Z', reapprove_at: '2026-12-07T06:00:00Z', recheck_reason: 'change' })];
    expect(status('scaffold_approval', change, c, '2026-12-07')?.status).toBe('expired');
    const after = [...c, done('scaffold_weekly', '2026-12-07', { created_at: '2026-12-07T07:00:00Z' })];
    expect(status('scaffold_weekly', rain, after, '2026-12-07')?.status).toBe('valid');
    const backdated = [...c, done('scaffold_weekly', '2026-12-06', { id: 'late', created_at: '2026-12-07T07:00:00Z' })];
    expect(status('scaffold_weekly', rain, backdated, '2026-12-07')?.status).toBe('expired');
  });
  it('every active facade counts on its own, by name; an inactive one does not', () => {
    const site = { id: 's', name: 'אתר', is_active: true, site_checks: [], site_items: [item(), item({ id: 'i2', name: 'דרום' }), item({ id: 'i3', name: 'פורק', is_active: false })] } as unknown as Site;
    const problems = buildSiteIssues(site).map((i) => i.problem);
    expect(problems.filter((p) => p.includes('· צפון'))).toHaveLength(2);
    expect(problems.filter((p) => p.includes('· דרום'))).toHaveLength(2);
    expect(problems.some((p) => p.includes('פורק'))).toBe(false);
    expect(new Set(buildSiteIssues(site).map((i) => i.id)).size).toBe(problems.length);
    expect(getSiteStatus(site)).toBe('missing');
  });
  it('every event of every kind puts a required check into recheck', () => {
    for (const k of SITE_ITEM_KINDS) for (const e of k.events) {
      const since = '2026-12-07T06:00:00Z';
      const i = item({ kind: k.code, recheck_at: since, recheck_reason: e, reapprove_at: e === 'change' ? since : null });
      expect(SITE_CHECK_TYPES.some((t) => t.itemKind === k.code && t.required && awaitsRecheck(t, i, done(t.code, '2026-12-06'))), `${k.code} ${e}`).toBe(true);
    }
  });
  it('every kind has at least one required check; codes match the migration', async () => {
    for (const k of SITE_ITEM_KINDS) expect(SITE_CHECK_TYPES.some((t) => t.itemKind === k.code && t.required), k.code).toBe(true);
    const sql = (await import('node:fs')).readFileSync('supabase/proposed/2026-12-23-info-summary-site-items/02_apply.sql', 'utf8');
    for (const c of [...SITE_CHECK_TYPES, ...SITE_ITEM_KINDS]) expect(sql).toContain(`'${c.code}'`);
  });
});
