/**
 * בעל מקצוע מתאים (תקנה 3(א3), תיקון 2026) — owner decisions 2026-12-08: a briefing without a
 * declared instructor is blocked; the declaration is signed digitally in the app only.
 * Fake data only.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/auth/company-context', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).companyContextMock());
vi.mock('@/lib/supabase/server', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).supabaseServerMock());

import { harness, COMPANY_A, COMPANY_B, jsonRequest, idParams } from '@/app/api/__tests__/helpers/route-harness';
import { issueUploadPath } from '@/lib/storage/file-paths';
import { GET, POST } from '../route';
import { PATCH, DELETE } from '../[id]/route';
import { POST as SIGN } from '../[id]/declaration/route';
import { validateInstructorInput, isInstructorQualified, briefingRequiresInstructor } from '@/lib/briefings/instructors';
import { INSTRUCTOR_TOPICS, instructorTopicLabels } from '@/lib/briefings/instructor-topics';

const VALID = {
  full_name: 'מדריך בדיקה', id_number: '000000018', role: 'ממונה בטיחות',
  experience: '10 שנים באתרי בנייה', training: 'קורס ממוני בטיחות', phone: '050-0000000',
  email: 'test@example.com', topics: ['work_at_height', 'electricity', 'not-a-topic'],
};

const draft = { id: 'ins-1', company_id: COMPANY_A, ...VALID, topics: ['electricity'], signed_at: null, declaration_pdf_url: null, signature_url: null, is_active: true };

beforeEach(() => {
  harness.reset({
    companies: [{ id: COMPANY_A, name: 'חברה א', address: 'כתובת', registration: '510000000' }],
    briefing_instructors: [{ ...draft }],
  });
});

describe('validateInstructorInput', () => {
  it('keeps only known topics, normalises phone and ID', () => {
    const r = validateInstructorInput({ ...VALID, id_number: ' 0000 00018 ' });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.values.topics).toEqual(['work_at_height', 'electricity']);
      expect(r.values.phone).toBe('0500000000');
      expect(r.values.id_number).toBe('000000018');
    }
  });

  it.each([
    ['full_name', '', 'שם מלא'],
    ['id_number', '12', 'זהות'],
    ['role', '', 'תפקיד'],
    ['experience', '', 'ניסיון'],
    ['training', '', 'הכשרה'],
    ['phone', '123', 'טלפון'],
    ['email', 'not-mail', 'דואר'],
    ['topics', [], 'נושא'],
  ])('rejects missing/invalid %s with a Hebrew message', (field, value, word) => {
    const r = validateInstructorInput({ ...VALID, [field]: value });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(word);
  });

  it('free-text topics alone are enough', () => {
    expect(validateInstructorInput({ ...VALID, topics: [], other_topics: 'עבודה במקום מוקף' }).ok).toBe(true);
  });
});

describe('rules', () => {
  it('qualified = active + signed declaration', () => {
    const signed = { is_active: true, signed_at: 'x', declaration_pdf_url: 'p', signature_url: 's' };
    expect(isInstructorQualified(signed)).toBe(true);
    expect(isInstructorQualified({ ...signed, is_active: false })).toBe(false);
    expect(isInstructorQualified({ ...signed, signed_at: null })).toBe(false);
    expect(isInstructorQualified(null)).toBe(false);
  });

  it('required from the amendment date 16.10.2026', () => {
    expect(briefingRequiresInstructor('2026-10-15')).toBe(false);
    expect(briefingRequiresInstructor('2026-10-16')).toBe(true);
  });

  it('topics list covers the 3א foreign-worker topics and the safety-institute chapters', () => {
    const codes = INSTRUCTOR_TOPICS.map((t) => t.code);
    for (const c of ['electricity', 'tools', 'work_at_height', 'hygiene', 'excavation', 'ppe', 'first_aid', 'lifting']) expect(codes).toContain(c);
    expect(instructorTopicLabels(['electricity'], 'נושא נוסף')).toEqual(['חשמל', 'נושא נוסף']);
  });
});

describe('API', () => {
  it('GET returns only this company’s instructors plus the workplace details', async () => {
    harness.tables.briefing_instructors.push({ ...draft, id: 'ins-b', company_id: COMPANY_B });
    const body = await (await GET()).json();
    expect(body.instructors.map((i: { id: string }) => i.id)).toEqual(['ins-1']);
    expect(body.company.registration).toBe('510000000');
  });

  it('POST creates an unsigned instructor of the caller’s company', async () => {
    const res = await POST(jsonRequest('/api/briefing-instructors', 'POST', { ...VALID, company_id: COMPANY_B }));
    expect(res.status).toBe(200);
    const row = harness.rows('briefing_instructors').at(-1)!;
    expect(row.company_id).toBe(COMPANY_A);
    expect(row.signed_at ?? null).toBeNull();
  });

  it('POST rejects invalid details (400)', async () => {
    const res = await POST(jsonRequest('/api/briefing-instructors', 'POST', { ...VALID, topics: [] }));
    expect(res.status).toBe(400);
  });

  it('signing needs fresh uploads issued to this company, then locks the details', async () => {
    const pdf = issueUploadPath(COMPANY_A, 'briefings', 'pdf');
    const sig = issueUploadPath(COMPANY_A, 'signatures', 'png');
    const res = await SIGN(jsonRequest('/x', 'POST', { declaration_pdf_url: pdf, signature_url: sig }), idParams('ins-1'));
    expect(res.status).toBe(200);
    const row = harness.rows('briefing_instructors')[0];
    expect(row.signed_at).toBeTruthy();
    expect(row.declaration_pdf_url).toBe(pdf);

    // signed once
    const again = await SIGN(jsonRequest('/x', 'POST', { declaration_pdf_url: pdf, signature_url: sig }), idParams('ins-1'));
    expect(again.status).toBe(409);
    // details locked; deactivate allowed; delete refused
    expect((await PATCH(jsonRequest('/x', 'PATCH', { ...VALID }), idParams('ins-1'))).status).toBe(409);
    expect((await PATCH(jsonRequest('/x', 'PATCH', { is_active: false }), idParams('ins-1'))).status).toBe(200);
    expect(harness.rows('briefing_instructors')[0].is_active).toBe(false);
    expect((await DELETE(jsonRequest('/x', 'DELETE'), idParams('ins-1'))).status).toBe(409);
    expect(harness.rows('briefing_instructors')).toHaveLength(1);
  });

  it.each([
    ['another company’s receipt', () => ({ declaration_pdf_url: issueUploadPath(COMPANY_B, 'briefings', 'pdf'), signature_url: issueUploadPath(COMPANY_A, 'signatures', 'png') })],
    ['a PDF in the wrong folder', () => ({ declaration_pdf_url: issueUploadPath(COMPANY_A, 'documents', 'pdf'), signature_url: issueUploadPath(COMPANY_A, 'signatures', 'png') })],
    ['an image as the declaration', () => ({ declaration_pdf_url: issueUploadPath(COMPANY_A, 'briefings', 'png'), signature_url: issueUploadPath(COMPANY_A, 'signatures', 'png') })],
    ['a made-up path', () => ({ declaration_pdf_url: 'briefings/1-abc.pdf', signature_url: 'signatures/1-abc.png' })],
  ])('signing rejects %s (400)', async (_label, files) => {
    const res = await SIGN(jsonRequest('/x', 'POST', files()), idParams('ins-1'));
    expect(res.status).toBe(400);
    expect(harness.rows('briefing_instructors')[0].signed_at).toBeNull();
  });

  it('another company cannot sign, edit or delete the instructor (404)', async () => {
    harness.as(COMPANY_B);
    const pdf = issueUploadPath(COMPANY_B, 'briefings', 'pdf');
    const sig = issueUploadPath(COMPANY_B, 'signatures', 'png');
    expect((await SIGN(jsonRequest('/x', 'POST', { declaration_pdf_url: pdf, signature_url: sig }), idParams('ins-1'))).status).toBe(404);
    expect((await PATCH(jsonRequest('/x', 'PATCH', { is_active: false }), idParams('ins-1'))).status).toBe(404);
    expect((await DELETE(jsonRequest('/x', 'DELETE'), idParams('ins-1'))).status).toBe(404);
  });

  it('an unsigned draft can be edited and deleted', async () => {
    expect((await PATCH(jsonRequest('/x', 'PATCH', { ...VALID, role: 'מנהל עבודה' }), idParams('ins-1'))).status).toBe(200);
    expect(harness.rows('briefing_instructors')[0].role).toBe('מנהל עבודה');
    expect((await DELETE(jsonRequest('/x', 'DELETE'), idParams('ins-1'))).status).toBe(200);
    expect(harness.rows('briefing_instructors')).toHaveLength(0);
  });
});
