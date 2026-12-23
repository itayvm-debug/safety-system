/** Routes of the information summary: with the briefing (both or neither) and alone. Fake data only. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { process.env.SESSION_SECRET = 'test-secret-for-unit-tests-only-0123456789'; });
vi.mock('@/lib/auth/company-context', async () => (await import('@/app/api/__tests__/helpers/route-harness')).companyContextMock());
vi.mock('@/lib/supabase/server', async () => (await import('@/app/api/__tests__/helpers/route-harness')).supabaseServerMock());
import { COMPANY_A, COMPANY_B, harness, idParams, jsonRequest } from '@/app/api/__tests__/helpers/route-harness';
import { issueUploadPath } from '@/lib/storage/file-paths';
import { todayIsrael } from '@/lib/validation/fields';
import { POST } from '../route';
import { DELETE } from '../[id]/route';
import { POST as BRIEF } from '@/app/api/safety-briefings/route';

const today = todayIsrael();
const instructor = (id: string, company_id: string, over = {}) => ({ id, company_id, full_name: 'מדריך', is_active: true, signed_at: 'x', declaration_pdf_url: 'x', signature_url: 'x', ...over });
beforeEach(() => harness.reset({
  workers: [{ id: 'w-a', company_id: COMPANY_A }, { id: 'w-b', company_id: COMPANY_B }],
  briefing_instructors: [instructor('i-a', COMPANY_A), instructor('i-b', COMPANY_B), instructor('i-off', COMPANY_A, { is_active: false })],
  safety_briefings: [], worker_info_summaries: [],
}));
const file = (c = COMPANY_A) => issueUploadPath(c, 'briefings', 'pdf');
const alone = (over = {}) => jsonRequest('/x', 'POST', { worker_id: 'w-a', mode: 'system', occupations: ['tiler', 'earthworks'], language: 'thai', instructor_id: 'i-a', file_url: file(), given_at: today, ...over });
const both = (summary: unknown, over = {}) => jsonRequest('/x', 'POST', { worker_id: 'w-a', mode: 'system', language: 'thai', instructor_id: 'i-a', file_url: file(), briefed_at: today, info_summary: summary, ...over });

describe('with the general briefing', () => {
  it('one request records the two documents, linked', async () => {
    const res = await BRIEF(both({ occupations: ['tiler'], file_url: file() }));
    expect(res.status).toBe(200);
    const b = harness.rows('safety_briefings')[0];
    expect(harness.rows('worker_info_summaries')[0]).toMatchObject({ briefing_id: b.id, company_id: COMPANY_A, worker_id: 'w-a', occupations: ['tiler'], language: 'thai', given_at: today });
    expect((await res.json()).info_summary.occupations).toEqual(['tiler']);
  });
  it('a bad summary is refused before anything is saved', async () => {
    for (const s of [{ occupations: [], file_url: file() }, { occupations: ['tiler'] }, { occupations: ['tiler'], file_url: file(COMPANY_B) }, 'x']) {
      expect((await BRIEF(both(s))).status).toBe(400);
    }
    expect(harness.rows('safety_briefings')).toHaveLength(0);
  });
  it('the summary fails to save → the briefing is not kept', async () => {
    harness.failOn = [{ table: 'worker_info_summaries', op: 'insert' }];
    expect((await BRIEF(both({ occupations: ['tiler'], file_url: file() }))).status).toBe(500);
    expect(harness.rows('safety_briefings')).toHaveLength(0);
  });
});

describe('alone', () => {
  it('records a signed summary and an uploaded one', async () => {
    expect((await POST(alone())).status).toBe(200);
    expect((await POST(alone({ mode: 'external', instructor_id: null }))).status).toBe(200);
    expect(harness.rows('worker_info_summaries')).toHaveLength(2);
  });
  it.each([
    ['no occupations', { occupations: [] }], ['unknown occupation', { occupations: ['x'] }], ['unknown language', { language: 'toString' }],
    ['no instructor', { instructor_id: null }], ['inactive instructor', { instructor_id: 'i-off' }], ['another company’s instructor', { instructor_id: 'i-b' }],
    ['another company’s file', { file_url: issueUploadPath(COMPANY_B, 'briefings', 'pdf') }], ['future date', { given_at: '2999-01-01' }], ['bad mode', { mode: 'x' }],
  ])('refuses %s', async (_l, over) => {
    expect((await POST(alone(over))).status).toBe(400);
    expect(harness.rows('worker_info_summaries')).toHaveLength(0);
  });
  it('another company’s worker → 404; a member → 403; delete is limited to the company', async () => {
    expect((await POST(alone({ worker_id: 'w-b' }))).status).toBe(404);
    harness.tables.worker_info_summaries.push({ id: 's-b', company_id: COMPANY_B, file_url: 'x' });
    await DELETE(jsonRequest('/x', 'DELETE'), idParams('s-b'));
    expect(harness.rows('worker_info_summaries')).toHaveLength(1);
    harness.role = 'member';
    expect((await POST(alone())).status).toBe(403);
    expect((await DELETE(jsonRequest('/x', 'DELETE'), idParams('s-b'))).status).toBe(403);
  });
});
