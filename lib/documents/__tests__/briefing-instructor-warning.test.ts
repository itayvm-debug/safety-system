/**
 * A worker's current briefing given on/after 16.10.2026 with no declared instructor (בעל מקצוע מתאים,
 * reg. 3(א3)) is a yellow warning in "דורש טיפול" — owner decision 2026-12-09: not blocking; the fix is
 * a repeat briefing by a signed instructor. Before this, such briefings counted as fully valid.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  getWorkerStatus, briefingLacksInstructor, BRIEFING_NO_INSTRUCTOR_PROBLEM,
} from '@/lib/documents/status';
import { buildWorkerIssues } from '@/lib/documents/issues';
import { checkEntry } from '@/lib/workers/entry-check';
import type { Document, DocumentType, SafetyBriefing, WorkerWithDocuments } from '@/types';

function doc(doc_type: DocumentType): Document {
  return {
    id: `d-${doc_type}`, company_id: 'c', worker_id: 'w', doc_type, license_name: null,
    file_url: `documents/${doc_type}.pdf`, expiry_date: doc_type === 'id_document' ? null : '2099-01-01',
    is_required: true, uploaded_at: '', updated_at: '',
  };
}

function briefing(briefed_at: string, instructor_id: string | null, expires_at = '2099-01-01'): SafetyBriefing {
  return {
    id: `b-${briefed_at}`, worker_id: 'w', mode: 'system', language: 'hebrew', conducted_by: 'מישהו',
    instructor_id, signature_url: null, file_url: 'briefings/b.pdf', briefed_at, expires_at, created_at: '',
  };
}

function worker(briefings: SafetyBriefing[]): WorkerWithDocuments {
  return {
    id: 'w', company_id: 'c', full_name: 'עובד', is_foreign_worker: false, national_id: null, passport_number: null,
    id_number: null, phone: null, notes: null, photo_url: null, is_active: true, is_crane_operator: false,
    is_responsible_site_manager: false, responsible_manager_id: null, project_name: null, subcontractor_id: null,
    father_name: null, birth_year: 1990, profession: null, address: null, is_archived: false, archived_at: null,
    archived_by: null, created_at: '', updated_at: '',
    documents: [doc('id_document'), doc('height_permit')],
    worker_info_summaries: [{ id: 'is1', company_id: 'c', worker_id: 'w', briefing_id: null, mode: 'system', occupations: ['labourer'], language: 'hebrew', instructor_id: 'i', conducted_by: null, file_url: 'briefings/s.pdf', given_at: new Date().toISOString().slice(0, 10), created_at: '2026-01-01T00:00:00Z' }],
    safety_briefings: briefings, height_restrictions: [], lifting_machine_appointments: [],
    professional_licenses: [], manager_licenses: [], vehicles: [],
  };
}

const instructorIssue = (w: WorkerWithDocuments) => buildWorkerIssues(w).find((i) => i.id.endsWith('-briefing-instructor'));

describe('briefing without a declared instructor', () => {
  it('on/after 16.10.2026 without instructor → yellow issue, worker "expiring_soon", entry allowed with a note', () => {
    const w = worker([briefing('2026-11-20', null)]);
    expect(briefingLacksInstructor(w.safety_briefings[0])).toBe(true);
    expect(instructorIssue(w)).toMatchObject({ status: 'expiring_soon', problem: BRIEFING_NO_INSTRUCTOR_PROBLEM });
    expect(getWorkerStatus(w)).toBe('expiring_soon');
    const entry = checkEntry(w);
    expect(entry.verdict).toBe('allowed_expiring');
    expect(entry.expiring).toContain(BRIEFING_NO_INSTRUCTOR_PROBLEM);
  });

  it('16.10.2026 itself counts (the amendment\'s first day)', () => {
    expect(briefingLacksInstructor(briefing('2026-10-16', null))).toBe(true);
    expect(briefingLacksInstructor(briefing('2026-10-15', null))).toBe(false);
  });

  it('with a signed instructor → no issue, worker valid', () => {
    const w = worker([briefing('2026-11-20', 'instructor-1')]);
    expect(instructorIssue(w)).toBeUndefined();
    expect(getWorkerStatus(w)).toBe('valid');
  });

  it('before 16.10.2026 → no issue (the rule did not apply yet)', () => {
    const w = worker([briefing('2026-09-01', null)]);
    expect(instructorIssue(w)).toBeUndefined();
    expect(getWorkerStatus(w)).toBe('valid');
  });

  it('only the current briefing counts: a newer briefing with an instructor clears an older one without', () => {
    const w = worker([briefing('2026-10-20', null), briefing('2026-12-01', 'instructor-1')]);
    expect(instructorIssue(w)).toBeUndefined();
  });

  it('an expired briefing raises only "expired", not the instructor warning', () => {
    const b = briefing('2026-10-20', null, '2026-11-01');
    expect(briefingLacksInstructor(b)).toBe(false);
  });
});

describe('every loader that names briefing columns also loads instructor_id', () => {
  // A missing column would read as "no instructor" and flag every worker.
  function files(dir: string): string[] {
    return readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      if (n === 'node_modules' || n === '__tests__' || n.startsWith('.')) return [];
      return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
    });
  }
  it('safety_briefings(<columns>) always includes instructor_id', () => {
    const root = join(__dirname, '..', '..', '..');
    const bad = ['app', 'lib', 'components'].flatMap((d) => files(join(root, d))).flatMap((f) => {
      const src = readFileSync(f, 'utf8');
      return [...src.matchAll(/safety_briefings\(([^)*]*)\)/g)]
        .filter((m) => /briefed_at|expires_at/.test(m[1]) && !/instructor_id/.test(m[1]))
        .map((m) => `${f}: ${m[0]}`);
    });
    expect(bad).toEqual([]);
  });
});
