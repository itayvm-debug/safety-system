/**
 * אישור עבודה בגובה — תוקף עד שנתיים (תקנה 6 לתקנות עבודה בגובה).
 * לפני התיקון POST /api/documents שמר כל תאריך תוקף, למשל 2035, והעובד נחשב "תקין" לשנים.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/auth/company-context', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).companyContextMock());
vi.mock('@/lib/supabase/server', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).supabaseServerMock());

import { harness, COMPANY_A, jsonRequest } from '@/app/api/__tests__/helpers/route-harness';
import { POST } from '../route';
import { heightPermitExpiryError, heightPermitMaxExpiry } from '@/lib/compliance/height-permit';

const OLD_FAR = '2099-01-01'; // נשמר לפני הכלל

function seed() {
  harness.reset({
    workers: [
      { id: 'w-1', company_id: COMPANY_A, is_foreign_worker: false, photo_url: null },
      { id: 'w-2', company_id: COMPANY_A, is_foreign_worker: false, photo_url: null },
    ],
    documents: [
      { id: 'doc-2', company_id: COMPANY_A, worker_id: 'w-2', doc_type: 'height_permit', file_url: null, expiry_date: OLD_FAR, is_required: true },
    ],
  });
  harness.as(COMPANY_A);
}

const post = (body: Record<string, unknown>) => POST(jsonRequest('/api/documents', 'POST', body));
const inYears = (n: number, extraDays = 0) => {
  const d = new Date();
  const t = new Date(Date.UTC(d.getUTCFullYear() + n, d.getUTCMonth(), d.getUTCDate() + extraDays));
  return t.toISOString().slice(0, 10);
};

beforeEach(seed);

describe('heightPermitExpiryError', () => {
  const today = new Date('2026-12-09T10:00:00Z');
  it('allows up to exactly 2 years ahead', () => {
    expect(heightPermitMaxExpiry(today)).toBe('2028-12-09');
    expect(heightPermitExpiryError('2028-12-09', today)).toBeNull();
    expect(heightPermitExpiryError('2027-06-01', today)).toBeNull();
  });
  it('blocks a date beyond 2 years with a Hebrew message', () => {
    expect(heightPermitExpiryError('2028-12-10', today)).toMatch(/שנים לכל היותר/);
  });
  it('rejects a malformed / impossible date', () => {
    expect(heightPermitExpiryError('2027-02-30', today)).toBe('תאריך תוקף לא תקין');
    expect(heightPermitExpiryError('09/12/2027', today)).toBe('תאריך תוקף לא תקין');
  });
  it('no date is not an error (status engine shows "missing")', () => {
    expect(heightPermitExpiryError(null, today)).toBeNull();
    expect(heightPermitExpiryError('', today)).toBeNull();
  });
});

describe('POST /api/documents — height permit expiry cap', () => {
  it('rejects an expiry more than 2 years ahead (400, nothing stored)', async () => {
    const res = await post({ worker_id: 'w-1', doc_type: 'height_permit', expiry_date: inYears(2, 1) });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/שנתיים|שנים לכל היותר/);
    expect(harness.indexOf('upsert', 'documents')).toBe(-1);
  });

  it('accepts an expiry within 2 years', async () => {
    const res = await post({ worker_id: 'w-1', doc_type: 'height_permit', expiry_date: inYears(2) });
    expect(res.status).toBe(200);
  });

  it('re-saving an unchanged pre-rule date (toggle / file swap) is not blocked', async () => {
    const res = await post({ worker_id: 'w-2', doc_type: 'height_permit', expiry_date: OLD_FAR, is_required: false });
    expect(res.status).toBe(200);
  });

  it('other document types are not capped (work visa can run longer)', async () => {
    const res = await post({ worker_id: 'w-1', doc_type: 'work_visa', expiry_date: inYears(4) });
    expect(res.status).toBe(200);
  });
});
