import { describe, expect, it } from 'vitest';
import { getShabakPermitStatus, shabakPermitProblem } from '../shabak-permit';
import { buildWorkerIssues } from '@/lib/documents/issues';
import { getWorkerStatus } from '@/lib/documents/status';
import { checkEntry } from '@/lib/workers/entry-check';
import type { WorkerWithDocuments } from '@/types';

const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const permit = (days: number | null, file: string | null = 'documents/x.pdf', is_required = true) =>
  ({ doc_type: 'shabak_permit', file_url: file, expiry_date: days === null ? null : day(days), is_required });

/** Everything else is in order, so only the permit decides. */
const worker = (doc?: ReturnType<typeof permit>) => ({
  id: 'w', company_id: 'c', full_name: 'בדיקה', is_foreign_worker: false, is_active: true, national_id: '012345678',
  birth_year: 1995, profession: null, foreign_training_exempt: true,
  documents: [
    { doc_type: 'id_document', file_url: 'a.pdf', expiry_date: null, is_required: true },
    { doc_type: 'height_permit', file_url: 'b.pdf', expiry_date: day(300), is_required: true },
    ...(doc ? [doc] : []),
  ],
  safety_briefings: [{ id: 'b', briefed_at: day(-1), expires_at: day(300), created_at: day(-1), instructor_id: 'i' }],
  worker_info_summaries: [{ id: 's', mode: 'external', occupations: ['labourer'], given_at: day(-1), created_at: day(-1), file_url: 's.pdf' }],
}) as unknown as WorkerWithDocuments;
const shabak = (w: WorkerWithDocuments) => buildWorkerIssues(w).filter((i) => i.id.endsWith('-shabak_permit'));

describe('אישור שב"כ', () => {
  it('עובד בלי רשומה, או שסומן "לא נדרש", אינו ליקוי', () => {
    expect(getShabakPermitStatus(undefined)).toBe('not_required');
    expect(getShabakPermitStatus(permit(-10, null, false))).toBe('not_required');
    expect(shabak(worker())).toEqual([]);
  });

  it('לפי התאריך: בתוקף, עומד לפוג, פג (גם בלי קובץ), בלי תאריך = חסר', () => {
    expect(getShabakPermitStatus(permit(100))).toBe('valid');
    expect(getShabakPermitStatus(permit(10))).toBe('expiring_soon');
    expect(getShabakPermitStatus(permit(-2))).toBe('expired');
    expect(getShabakPermitStatus(permit(-2, null))).toBe('expired');
    expect(getShabakPermitStatus(permit(null))).toBe('missing');
  });

  it('בתוקף בלי קובץ = אזהרה שאומרת מה חסר', () => {
    expect(getShabakPermitStatus(permit(100, null))).toBe('expiring_soon');
    expect(shabakPermitProblem(permit(100, null))).toContain('חסר קובץ');
    expect(shabakPermitProblem(permit(10, null))).toBe('אישור שב"כ');
  });

  it('סטטוס העובד, רשימת הליקויים ובדיקת הכניסה מסכימים', () => {
    const base = getWorkerStatus(worker());
    const expired = worker(permit(-2));
    expect(shabak(expired)).toMatchObject([{ status: 'expired', problem: 'אישור שב"כ' }]);
    expect(getWorkerStatus(expired)).toBe('expired');
    expect(checkEntry(expired).verdict).toBe('not_allowed');
    expect(getWorkerStatus(worker(permit(100)))).toBe(base);
    expect(checkEntry(worker(permit(100, null))).verdict).toBe('allowed_expiring');
  });
});
