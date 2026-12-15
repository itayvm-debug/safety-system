/**
 * רופא תעסוקתי — עובד מעל 50 וגם חשוף לרעש, אחת לשנה (החלטת בעלים 2026-12-15).
 * בלי שנת לידה / מקצוע — אזהרה צהובה. כלל אחד לסטטוס, ל"דורש טיפול", לבדיקת הכניסה ולמסכים.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('@/lib/auth/company-context', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).companyContextMock());
vi.mock('@/lib/supabase/server', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).supabaseServerMock());

import { harness, COMPANY_A, COMPANY_B, jsonRequest, idParams } from '@/app/api/__tests__/helpers/route-harness';
import { issueUploadPath } from '@/lib/storage/file-paths';
import { todayIsrael } from '@/lib/validation/fields';
import {
  getOccupationalHealthState, occupationalExamExpiry, professionIsNoisy, birthYearError, workerAge,
} from '@/lib/compliance/occupational-health';
import { getWorkerStatus } from '@/lib/documents/status';
import { buildWorkerIssues } from '@/lib/documents/issues';
import { WORKER_COMPLIANCE_EMBED } from '@/lib/compliance/annotate';
import { PATCH as PATCH_FIELDS, POST as ADD_EXAM } from '@/app/api/workers/[id]/occupational-health/route';
import { DELETE as DELETE_EXAM } from '@/app/api/occupational-health-exams/[id]/route';
import type { OccupationalHealthExam, WorkerWithDocuments } from '@/types';

const TODAY = new Date('2026-12-15T09:00:00Z');
const exam = (exam_date: string): OccupationalHealthExam => ({
  id: `e-${exam_date}`, company_id: 'c', worker_id: 'w', exam_date, file_url: 'documents/x.pdf', notes: null, created_at: exam_date, updated_at: exam_date,
});

describe('rule', () => {
  it('age is by birth year; "over 50" = 51+', () => {
    expect(workerAge(1975, TODAY)).toBe(51);
    expect(getOccupationalHealthState({ birth_year: 1976, profession: 'נגר' }, TODAY).reason).toBe('age_under'); // 50
    expect(getOccupationalHealthState({ birth_year: 1975, profession: 'נגר' }, TODAY).status).toBe('missing'); // 51 + noisy
  });

  it('noise exposure: carpenter / metalworker by profession; the manual mark wins', () => {
    expect(professionIsNoisy('נגר')).toBe(true);
    expect(professionIsNoisy('מסגר')).toBe(true);
    expect(professionIsNoisy('צבע')).toBe(false);
    expect(professionIsNoisy('מקצוע אחר')).toBe(false);
    expect(getOccupationalHealthState({ birth_year: 1960, profession: 'צבע' }, TODAY).reason).toBe('not_noise');
    expect(getOccupationalHealthState({ birth_year: 1960, profession: 'צבע', noise_exposed: true }, TODAY).status).toBe('missing');
    expect(getOccupationalHealthState({ birth_year: 1960, profession: 'נגר', noise_exposed: false }, TODAY).reason).toBe('not_noise');
  });

  it('missing data → yellow warning, unless a known answer already rules it out', () => {
    expect(getOccupationalHealthState({}, TODAY)).toMatchObject({ status: 'expiring_soon', reason: 'missing_both' });
    expect(getOccupationalHealthState({ profession: 'נגר' }, TODAY)).toMatchObject({ status: 'expiring_soon', reason: 'missing_birth_year' });
    expect(getOccupationalHealthState({ birth_year: 1960 }, TODAY)).toMatchObject({ status: 'expiring_soon', reason: 'missing_profession' });
    expect(getOccupationalHealthState({ birth_year: 1995 }, TODAY).status).toBe('not_required');
    expect(getOccupationalHealthState({ profession: 'חשמלאי' }, TODAY).status).toBe('not_required');
  });

  it('exam valid a year, warning 30 days before, then expired', () => {
    const w = (d: string) => ({ birth_year: 1960, profession: 'מסגר', occupational_health_exams: [exam(d)] });
    expect(occupationalExamExpiry('2026-03-01')).toBe('2027-03-01');
    expect(getOccupationalHealthState(w('2026-06-01'), TODAY).status).toBe('valid');
    expect(getOccupationalHealthState(w('2026-01-01'), TODAY).status).toBe('expiring_soon');
    expect(getOccupationalHealthState(w('2025-11-01'), TODAY).status).toBe('expired');
    // the latest exam counts
    expect(getOccupationalHealthState({ ...w('2025-01-01'), occupational_health_exams: [exam('2025-01-01'), exam('2026-06-01')] }, TODAY).status).toBe('valid');
  });

  it('birth year validation', () => {
    expect(birthYearError(1970, TODAY)).toBeNull();
    expect(birthYearError(null, TODAY)).toBeNull();
    expect(birthYearError(2020, TODAY)).toMatch(/שנת לידה לא תקינה/);
    expect(birthYearError(1900, TODAY)).toMatch(/שנת לידה לא תקינה/);
    expect(birthYearError('abc', TODAY)).toMatch(/שנת לידה לא תקינה/);
  });
});

describe('shared engine', () => {
  const base = (over: Partial<WorkerWithDocuments>): WorkerWithDocuments => ({
    id: 'w', company_id: 'c', full_name: 'עובד', is_foreign_worker: false, national_id: null, passport_number: null, id_number: null,
    phone: null, notes: null, photo_url: null, is_active: true, is_crane_operator: false, is_responsible_site_manager: false,
    responsible_manager_id: null, project_name: null, subcontractor_id: null, father_name: null, birth_year: null, profession: null,
    address: null, is_archived: false, archived_at: null, archived_by: null, created_at: '', updated_at: '',
    documents: [], safety_briefings: [], height_restrictions: [], lifting_machine_appointments: [],
    ...over,
  });

  it('the issue and the worker status come from the same rule', () => {
    const noData = base({});
    expect(buildWorkerIssues(noData).find((i) => i.id === 'w-occupational-health')).toBeUndefined(); // id is worker-<id>-…
    const issue = buildWorkerIssues(noData).find((i) => i.id === 'worker-w-occupational-health');
    expect(issue).toMatchObject({ status: 'expiring_soon' });
    expect(issue?.problem).toMatch(/שנת לידה ומקצוע/);

    const required = base({ birth_year: 1950, profession: 'נגר' });
    expect(buildWorkerIssues(required).find((i) => i.id === 'worker-w-occupational-health')).toMatchObject({ status: 'missing' });
    expect(getWorkerStatus(required)).toBe('missing');

    const young = base({ birth_year: 1995, profession: 'נגר' });
    expect(buildWorkerIssues(young).find((i) => i.id === 'worker-w-occupational-health')).toBeUndefined();
  });

  it('every full-worker loader embeds the exams', () => {
    expect(WORKER_COMPLIANCE_EMBED).toMatch(/occupational_health_exams\(/);
    const root = join(__dirname, '..', '..', '..');
    for (const f of ['app/api/workers/route.ts', 'app/api/alerts/route.ts', 'app/api/reports/weekly-status/route.ts', 'app/workers/[id]/page.tsx', 'lib/documents/issue-data.ts']) {
      expect(readFileSync(join(root, f), 'utf8'), f).toMatch(/WORKER_COMPLIANCE_EMBED/);
    }
  });

  it('exam certificates are reachable through the storage authorization and reference list', () => {
    const root = join(__dirname, '..', '..', '..');
    expect(readFileSync(join(root, 'lib/storage/authorize.ts'), 'utf8')).toMatch(/from\('occupational_health_exams'\)/);
    expect(readFileSync(join(root, 'lib/storage/file-paths.ts'), 'utf8')).toMatch(/table: 'occupational_health_exams'/);
  });
});

describe('routes', () => {
  const today = todayIsrael();
  beforeEach(() => {
    harness.role = 'admin';
    harness.reset({
      workers: [
        { id: 'w-a', company_id: COMPANY_A, birth_year: null, profession: null, noise_exposed: null },
        { id: 'w-b', company_id: COMPANY_B, birth_year: null, profession: null, noise_exposed: null },
      ],
      occupational_health_exams: [
        { id: 'ex-b', company_id: COMPANY_B, worker_id: 'w-b', exam_date: '2026-01-01', file_url: 'documents/b.pdf' },
      ],
    });
  });
  const validExam = () => ({ exam_date: today, file_url: issueUploadPath(COMPANY_A, 'documents', 'pdf') });

  it('saves birth year, profession and the manual noise mark', async () => {
    const res = await PATCH_FIELDS(jsonRequest('/x', 'PATCH', { birth_year: 1970, profession: 'מסגר', noise_exposed: true }), idParams('w-a'));
    expect(res.status).toBe(200);
    expect(harness.rows('workers').find((w) => w.id === 'w-a')).toMatchObject({ birth_year: 1970, profession: 'מסגר', noise_exposed: true });
  });

  it.each([
    ['impossible birth year', { birth_year: 2024 }],
    ['non-boolean noise mark', { noise_exposed: 'yes' }],
    ['nothing to save', {}],
  ])('rejects %s (400)', async (_l, body) => {
    expect((await PATCH_FIELDS(jsonRequest('/x', 'PATCH', body), idParams('w-a'))).status).toBe(400);
  });

  it('records an exam with a fresh certificate', async () => {
    const res = await ADD_EXAM(jsonRequest('/x', 'POST', validExam()), idParams('w-a'));
    expect(res.status).toBe(200);
    expect(harness.rows('occupational_health_exams').at(-1)).toMatchObject({ company_id: COMPANY_A, worker_id: 'w-a', exam_date: today });
  });

  it.each([
    ['future date', () => ({ exam_date: '2999-01-01' })],
    ['no file', () => ({ file_url: undefined })],
    ['another company’s receipt', () => ({ file_url: issueUploadPath(COMPANY_B, 'documents', 'pdf') })],
  ])('refuses an exam with %s (400)', async (_l, over) => {
    expect((await ADD_EXAM(jsonRequest('/x', 'POST', { ...validExam(), ...over() }), idParams('w-a'))).status).toBe(400);
  });

  it('company isolation: another company’s worker / exam → 404, nothing changes', async () => {
    expect((await PATCH_FIELDS(jsonRequest('/x', 'PATCH', { birth_year: 1970 }), idParams('w-b'))).status).toBe(404);
    expect((await ADD_EXAM(jsonRequest('/x', 'POST', validExam()), idParams('w-b'))).status).toBe(404);
    expect((await DELETE_EXAM(jsonRequest('/x', 'DELETE'), idParams('ex-b'))).status).toBe(404);
    expect(harness.rows('occupational_health_exams')).toHaveLength(1);
  });

  it('a member cannot change anything', async () => {
    harness.role = 'member';
    expect((await PATCH_FIELDS(jsonRequest('/x', 'PATCH', { birth_year: 1970 }), idParams('w-a'))).status).toBe(403);
    expect((await ADD_EXAM(jsonRequest('/x', 'POST', validExam()), idParams('w-a'))).status).toBe(403);
  });
});
