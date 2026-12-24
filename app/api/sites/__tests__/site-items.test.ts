/** Items on a site (boards, scaffold facades, excavations): routes and the status engine. Fake data only. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/auth/company-context', async () => (await import('@/app/api/__tests__/helpers/route-harness')).companyContextMock());
vi.mock('@/lib/supabase/server', async () => (await import('@/app/api/__tests__/helpers/route-harness')).supabaseServerMock());
import { COMPANY_A, COMPANY_B, harness, idParams, jsonRequest } from '@/app/api/__tests__/helpers/route-harness';
import { issueUploadPath } from '@/lib/storage/file-paths';
import { todayIsrael } from '@/lib/validation/fields';
import type { Site, SiteCheck, SiteItem } from '@/types';
import { DELETE as DELETE_CHECK } from '@/app/api/site-checks/[id]/route';
import { authorizeStorageObjectAccess } from '@/lib/storage/authorize';
import { createServiceClient } from '@/lib/supabase/server';
import { canHaveDefect, fixDelay, fixOf, openDefects, siteCheckLabel, awaitsRecheck, siteCheckExpiry, siteCheckStates, SITE_CHECK_TYPES, SITE_ITEM_KINDS } from '@/lib/compliance/site-checks';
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

describe('a defect and its repair', () => {
  const photo = () => issueUploadPath(COMPANY_A, 'documents', 'jpg');
  const bad = (over = {}) => check({ result: 'defect', answers: ['ok', 'bad', 'ok', 'ok'], defect_notes: ['', 'הדלת שבורה', '', ''], ...over });
  const last = () => harness.rows('site_checks').at(-1) as Record<string, unknown>;
  const fix = (over = {}) => check({ fixes_id: last().id, fix_note: 'הדלת הוחלפה', ...over });
  /** The harness has no clock: give the stored records their order. */
  const stamp = () => harness.rows('site_checks').forEach((r, i) => { r.created_at ??= `2026-01-01T00:00:0${i}Z`; });

  it('is saved with the line, what was found and the photos', async () => {
    const p = photo();
    expect((await bad({ photo_urls: [p] })).status).toBe(200);
    expect(last()).toMatchObject({ result: 'defect', defects: [{ line: 'הלוח סגור, שלם ונעול', note: 'הדלת שבורה' }], photo_urls: [p], fixes_id: null });
  });
  it.each([
    ['no description', { defect_notes: ['', ' ', '', ''] }], ['a failed line sent as ok', { result: 'ok' }], ['no failed line', { answers: ['ok', 'ok', 'ok', 'ok'] }],
    ['a photo of another company', () => ({ photo_urls: [issueUploadPath(COMPANY_B, 'documents', 'jpg')] })], ['a PDF as a photo', () => ({ photo_urls: [file()] })],
    ['too many photos', () => ({ photo_urls: [1, 2, 3, 4, 5].map(photo) })],
  ])('refuses %s', async (_l, over) => {
    expect((await bad(typeof over === 'function' ? over() : over)).status).toBe(400);
    expect(harness.rows('site_checks')).toHaveLength(0);
  });
  it('an ok check cannot hide it; the repair closes it and needs a description', async () => {
    await bad(); stamp();
    const id = last().id;
    expect((await check()).status).toBe(409);
    expect((await fix({ fix_note: '' })).status).toBe(400);
    expect((await fix({ performed_at: '2026-01-01' })).status).toBe(400);
    expect((await fix()).status).toBe(200); stamp();
    expect(last()).toMatchObject({ result: 'ok', fixes_id: id, fix_note: 'הדלת הוחלפה', expiry_date: siteCheckExpiry('rcd_weekly', today) });
    // closed: not again, and the next regular check is free
    expect((await check({ fixes_id: id, fix_note: 'שוב' })).status).toBe(409);
    expect((await check()).status).toBe(200);
  });
  it('checked again and still not in order: another record, still open', async () => {
    await bad(); stamp();
    expect((await bad()).status).toBe(200); stamp();
    expect((await check()).status).toBe(409);
    expect((await fix()).status).toBe(200);
  });
  it('a repaired defect is not deleted; an open one may be', async () => {
    await bad(); stamp();
    const id = String(last().id);
    await fix();
    const del = (x: string) => DELETE_CHECK(jsonRequest('/x', 'DELETE'), idParams(x));
    expect((await del(id)).status).toBe(409);
    expect(harness.rows('site_checks')).toHaveLength(2);
    await del(String(last().id));
    await del(id);
    expect(harness.rows('site_checks')).toHaveLength(0);
  });
  it('uploaded reports: a controller’s visit is closed by signature and keeps its date; an inspector’s needs a new report; a plan has no defect', async () => {
    const post = (body: object) => ADD_CHECK(jsonRequest('/x', 'POST', { performed_at: today, file_url: file(), ...body }), idParams('s-a'));
    const visit = { check_type: 'controller_visit', performed_at: '2026-10-20', result: 'defect', defect_note: 'חסר מעקה' };
    expect((await post({ ...visit, defect_note: '' })).status).toBe(400);
    expect((await post(visit)).status).toBe(200); stamp();
    expect((await post({ check_type: 'controller_visit', method: 'signed', signer_name: 'מנהל', fixes_id: last().id, fix_note: 'הותקן מעקה' })).status).toBe(200);
    expect(last()).toMatchObject({ signer_role: 'מנהל עבודה', expiry_date: siteCheckExpiry('controller_visit', '2026-10-20') });
    const annual = { check_type: 'temp_electric', item_id: 'board' };
    expect((await post({ ...annual, result: 'defect', defect_note: 'הארקה' })).status).toBe(200); stamp();
    const closing = { ...annual, fixes_id: last().id, fix_note: 'תוקנה ההארקה' };
    expect((await post({ ...closing, method: 'signed', signer_name: 'מנהל' })).status).toBe(400);
    expect((await post(closing)).status).toBe(200);
    expect((await post({ check_type: 'safety_plan', result: 'defect', defect_note: 'x' })).status).toBe(400);
    expect(SITE_CHECK_TYPES.filter((t) => !canHaveDefect(t)).some((t) => t.sign)).toBe(false);
  });
  it('photos open only for their own company', async () => {
    const p = photo();
    await bad({ photo_urls: [p] });
    const may = (companyId: string) => authorizeStorageObjectAccess({ companyId, path: p, supabase: createServiceClient() });
    expect(await may(COMPANY_A)).toMatchObject({ allowed: true, entityType: 'site_check_photos' });
    expect((await may(COMPANY_B)).allowed).toBe(false);
  });
});

describe('the signer’s certificate', () => {
  const quarterly = (over = {}) => check({ check_type: 'rcd_test', answers: ['ok', 'ok'], signer_license: '123', ...over });
  const last = () => harness.rows('site_checks').at(-1) as Record<string, unknown>;
  it('a new file is saved, and can be used again on the next check', async () => {
    const path = file();
    expect((await quarterly({ license_file_url: path })).status).toBe(200);
    expect(last().license_file_url).toBe(path);
    Object.assign(harness.rows('site_checks')[0], { license_file_url: 'documents/old-certificate.pdf', created_at: '2026-01-01T00:00:00Z' });
    expect((await quarterly({ license_file_url: 'documents/old-certificate.pdf' })).status).toBe(200);
    harness.rows('site_checks')[1].created_at = '2026-01-01T00:00:01Z';
    expect((await quarterly()).status).toBe(200);
    expect(last().license_file_url).toBeNull();
    const may = (companyId: string) => authorizeStorageObjectAccess({ companyId, path: 'documents/old-certificate.pdf', supabase: createServiceClient() });
    expect(await may(COMPANY_A)).toMatchObject({ allowed: true, entityType: 'site_check_certificates' });
    expect((await may(COMPANY_B)).allowed).toBe(false);
  });
  it('refuses a file of another company, an unknown path, and a check that takes no certificate', async () => {
    harness.rows('site_checks').push({ id: 'b', company_id: COMPANY_B, license_file_url: 'documents/b.pdf' });
    expect((await quarterly({ license_file_url: 'documents/b.pdf' })).status).toBe(400);
    expect((await quarterly({ license_file_url: issueUploadPath(COMPANY_B, 'documents', 'pdf') })).status).toBe(400);
    expect((await quarterly({ license_file_url: 'documents/none.pdf' })).status).toBe(400);
    expect((await check({ license_file_url: file() })).status).toBe(400);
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
  it('an open defect is red until its repair, and the history says when it was found and removed', () => {
    const found = done('scaffold_weekly', '2026-12-07', { result: 'defect', defects: [{ line: 'דרכי גישה', note: 'סולם שבור' }] });
    const before = [done('scaffold_weekly', '2026-12-06'), found];
    const open = status('scaffold_weekly', [item()], before, '2026-12-07')!;
    expect(open).toMatchObject({ status: 'expired', defect: true });
    expect(siteCheckLabel(open)).toContain('נמצא ליקוי');
    expect(openDefects(before, 'scaffold_weekly', 'i1')).toEqual([found]);
    const fixed = [...before, done('scaffold_weekly', '2026-12-08', { fixes_id: found.id })];
    expect(status('scaffold_weekly', [item()], fixed, '2026-12-08')).toMatchObject({ status: 'valid', defect: false });
    expect(fixOf(found, fixed)?.performed_at).toBe('2026-12-08');
    expect(openDefects(fixed, 'scaffold_weekly', 'i1')).toEqual([]);
    expect([fixDelay('2026-12-07', '2026-12-07'), fixDelay('2026-12-07', '2026-12-08'), fixDelay('2026-12-07', '2026-12-10')]).toEqual(['באותו יום', 'אחרי יום אחד', 'אחרי 3 ימים']);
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
