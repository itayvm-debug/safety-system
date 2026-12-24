/**
 * Compliance 2026 (owner request 2026-12-08, risk-management review): 3א foreign-worker training with a
 * temporary company exemption (Eilat), foreman registry (5 years), inspection interval by equipment
 * type (6/14/26 months), site-level checks, and the training register (reg. 6). Fake data only.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { addDays, format } from 'date-fns';
import {
  foreignTrainingRequirement, getForeignTrainingState, foreignTrainingProblem, FT_LABEL,
} from '@/lib/compliance/foreign-training';
import {
  validateInspectionWrite, inspectionExpiryError, inspectionRequired, INSPECTION_CLASSES,
} from '@/lib/compliance/inspection-classes';
import { siteCheckExpiry, siteCheckStates, SITE_CHECK_TYPES } from '@/lib/compliance/site-checks';
import { foremanRegistryExpiryError, FOREMAN_REGISTRY_TYPE } from '@/lib/compliance/foreman';
import { annotateWorkers } from '@/lib/compliance/annotate';
import {
  getWorkerStatus, getDocumentStatus, getEquipmentInspectionStatus, getSiteStatus, getHeavyEquipmentStatus,
} from '@/lib/documents/status';
import { buildWorkerIssues, buildSiteIssues, buildHeavyEquipmentIssues, buildAllIssues } from '@/lib/documents/issues';
import {
  validateRegisterRange, registerIdNumber, briefingInstructorLabel, type RegisterData,
} from '@/lib/briefings/register';
import { registerTables } from '@/lib/briefings/register-pdf';
import type {
  Document, DocumentType, ForeignWorkerTraining, HeavyEquipment, ManagerLicense, SafetyBriefing, Site, SiteCheck, WorkerWithDocuments,
} from '@/types';

const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
const inDays = (n: number) => ymd(addDays(new Date(), n));
const D = (s: string) => new Date(`${s}T12:00:00`);

function doc(doc_type: DocumentType): Document {
  return {
    id: `d-${doc_type}`, company_id: 'c', worker_id: 'w', doc_type, license_name: null,
    file_url: `documents/${doc_type}.pdf`, expiry_date: doc_type === 'id_document' ? null : inDays(300),
    is_required: true, uploaded_at: '', updated_at: '',
  };
}
const briefing: SafetyBriefing = {
  id: 'b', worker_id: 'w', mode: 'system', language: 'hebrew', conducted_by: null,
  instructor_id: 'instructor-1', signature_url: null, file_url: 'briefings/b.pdf', briefed_at: inDays(-10), expires_at: inDays(355), created_at: '',
};
function worker(over: Partial<WorkerWithDocuments> = {}): WorkerWithDocuments {
  return {
    id: 'w', company_id: 'c', full_name: 'עובד בדיקה', is_foreign_worker: false, national_id: '000000018', passport_number: null,
    id_number: null, phone: null, notes: null, photo_url: null, is_active: true, is_crane_operator: false,
    is_responsible_site_manager: false, responsible_manager_id: null, project_name: null, subcontractor_id: null,
    father_name: null, birth_year: 1990, profession: null, address: null, is_archived: false, archived_at: null,
    archived_by: null, created_at: inDays(-400), updated_at: '',
    documents: [doc('id_document'), doc('height_permit')],
    worker_info_summaries: [{ id: 'is1', company_id: 'c', worker_id: 'w', briefing_id: null, mode: 'system', occupations: ['labourer'], language: 'hebrew', instructor_id: 'i', conducted_by: null, file_url: 'briefings/s.pdf', given_at: new Date().toISOString().slice(0, 10), created_at: '2026-01-01T00:00:00Z' }],
    safety_briefings: [briefing], height_restrictions: [], lifting_machine_appointments: [],
    professional_licenses: [], manager_licenses: [], vehicles: [],
    ...over,
  };
}
const foreign = (over: Partial<WorkerWithDocuments> = {}) => worker({
  is_foreign_worker: true, national_id: null, passport_number: 'P0000000',
  documents: [doc('id_document'), doc('height_permit'), doc('work_visa')], ...over,
});
const training = (over: Partial<ForeignWorkerTraining> = {}): ForeignWorkerTraining => ({
  id: 't', company_id: 'c', worker_id: 'w', training_date: inDays(-5), institution: 'מוסד בדיקה', hours: 8,
  language: 'תאית', file_url: 'documents/t.pdf', created_at: '', updated_at: '', ...over,
});

// ── 3א foreign-worker training ───────────────────────────────────────────────

describe('foreignTrainingRequirement (תקנה 3א, transition rules)', () => {
  it.each([
    ['employed before 16.10.2026, 18 months in Israel by 14.7.2026 → exempt', '2024-01-01', '2026-09-01', { kind: 'exempt_veteran' }],
    ['employed before 16.10.2026, newer → 16.1.2027', '2025-06-01', '2026-09-01', { kind: 'deadline', deadline: '2027-01-16' }],
    ['started in the 3-month window, entry+3m later than 16.1.2027', '2026-10-20', '2026-11-01', { kind: 'deadline', deadline: '2027-01-20' }],
    ['started in the 3-month window, entry+3m earlier → 16.1.2027', '2026-08-01', '2026-11-01', { kind: 'deadline', deadline: '2027-01-16' }],
    ['started in the window but over 18 months in Israel → entry + 1 month', '2024-01-01', '2026-11-01', { kind: 'deadline', deadline: '2024-02-01' }],
    ['started after the window → entry + 1 month', '2027-02-15', '2027-03-01', { kind: 'deadline', deadline: '2027-03-15' }],
  ])('%s', (_l, entry, started, expected) => {
    expect(foreignTrainingRequirement(entry, started)).toEqual(expected);
  });
});

describe('getForeignTrainingState', () => {
  const base = { is_foreign_worker: true, created_at: '2027-03-01T08:00:00Z', first_entry_date: '2027-02-15' };

  it('Israeli worker — not required', () => {
    expect(getForeignTrainingState({ ...base, is_foreign_worker: false }).status).toBe('not_required');
  });
  it('company exemption wins even with no data (Eilat)', () => {
    const s = getForeignTrainingState({ ...base, first_entry_date: null, foreign_training_exempt: true }, D('2027-06-01'));
    expect(s).toMatchObject({ status: 'not_required', reason: 'company_exempt' });
  });
  it('a recorded training with a certificate → valid', () => {
    expect(getForeignTrainingState({ ...base, foreign_worker_trainings: [training()] }, D('2027-06-01')).reason).toBe('done');
  });
  it('no first-entry date → missing (fail-visible)', () => {
    expect(getForeignTrainingState({ ...base, first_entry_date: null }, D('2027-03-02')).status).toBe('missing');
  });
  it('deadline far → valid; within 30 days → expiring; past → expired', () => {
    const w = { ...base, first_entry_date: '2027-02-15' }; // deadline 2027-03-15
    expect(getForeignTrainingState(w, D('2027-01-01')).status).toBe('valid');
    expect(getForeignTrainingState(w, D('2027-03-01')).status).toBe('expiring_soon');
    const late = getForeignTrainingState(w, D('2027-03-16'));
    expect(late).toMatchObject({ status: 'expired', reason: 'overdue', deadline: '2027-03-15' });
    expect(foreignTrainingProblem(late, (d) => d)).toBe(`${FT_LABEL} — עד 2027-03-15`);
  });
  it('after the temporary order ends (15.10.2028) → not required', () => {
    expect(getForeignTrainingState({ ...base, first_entry_date: null }, D('2028-10-16')).reason).toBe('rule_ended');
  });
});

describe('engine: the 3א training is part of the worker status, issues, and the exemption flag', () => {
  it('non-exempt foreign worker with no entry date → missing + an issue', () => {
    const w = foreign();
    expect(getWorkerStatus(w)).toBe('missing');
    expect(buildWorkerIssues(w).map((i) => i.id)).toContain('worker-w-foreign-training');
  });
  it('exempt company → no issue, status from the other documents', () => {
    const [w] = annotateWorkers([foreign()], { foreign_training_exempt: true, foreign_training_exempt_reason: 'אילת' });
    expect(w.foreign_training_exempt).toBe(true);
    expect(buildWorkerIssues(w).map((i) => i.id)).not.toContain('worker-w-foreign-training');
    expect(getWorkerStatus(w)).toBe('valid');
  });
  it('Israeli worker never gets the issue', () => {
    expect(buildWorkerIssues(worker()).map((i) => i.id)).not.toContain('worker-w-foreign-training');
  });
});

// ── Foreman registry ─────────────────────────────────────────────────────────

describe('foreman registry (5 years)', () => {
  const reg = (expiry: string | null, file: string | null = 'documents/r.pdf'): ManagerLicense =>
    ({ id: 'r', worker_id: 'w', license_type: FOREMAN_REGISTRY_TYPE, file_url: file, expiry_date: expiry } as unknown as ManagerLicense);

  it('expiry is required and at most 5 years ahead', () => {
    const today = D('2026-12-08');
    expect(foremanRegistryExpiryError('', today)).toContain('תאריך התוקף');
    expect(foremanRegistryExpiryError('2031-12-08', today)).toBeNull();
    expect(foremanRegistryExpiryError('2031-12-09', today)).toContain('5 שנים');
    expect(foremanRegistryExpiryError('2026-02-30', today)).toBe('תאריך תוקף לא תקין');
  });
  it('a site manager without the registry gets an issue; with a valid one — none', () => {
    const m = worker({ is_responsible_site_manager: true });
    expect(buildWorkerIssues(m).map((i) => i.id)).toContain('worker-w-foreman-registry');
    const ok = worker({ is_responsible_site_manager: true, manager_licenses: [reg(inDays(900))] });
    expect(buildWorkerIssues(ok).map((i) => i.id)).not.toContain('worker-w-foreman-registry');
    expect(buildWorkerIssues(worker()).map((i) => i.id)).not.toContain('worker-w-foreman-registry');
  });
  it('an expired registry is an issue', () => {
    const m = worker({ is_responsible_site_manager: true, manager_licenses: [reg(inDays(-1))] });
    expect(buildWorkerIssues(m).find((i) => i.id === 'worker-w-foreman-registry')?.status).toBe('expired');
  });
});

// ── Inspection interval by type ──────────────────────────────────────────────

describe('inspection classes (6/14/26 months)', () => {
  const today = D('2026-12-08');
  it('the interval table', () => {
    const months = Object.fromEntries(INSPECTION_CLASSES.map((c) => [c.code, c.months]));
    expect(months).toMatchObject({ accessory: 6, tower_crane: 6, mobile_crane: 14, forklift: 14, air_receiver: 26, none: null });
    expect(inspectionRequired('none')).toBe(false);
    expect(inspectionRequired(null)).toBe(false);
    expect(inspectionRequired('forklift')).toBe(true);
  });
  it('expiry beyond the interval is refused', () => {
    expect(inspectionExpiryError('tower_crane', '2027-06-08', today)).toBeNull();
    expect(inspectionExpiryError('tower_crane', '2027-06-09', today)).toContain('6 חודשים');
    expect(inspectionExpiryError(null, '2030-01-01', today)).toBeNull();
  });
  it('validateInspectionWrite: unknown code refused; existing class applies to a new expiry', () => {
    expect(validateInspectionWrite({ inspection_class: 'rocket' }, null, today).ok).toBe(false);
    expect(validateInspectionWrite({ inspection_class: '' }, 'forklift', today)).toEqual({ ok: true, inspectionClass: null });
    expect(validateInspectionWrite({ inspection_expiry: '2028-12-08' }, 'forklift', today).ok).toBe(false);
    expect(validateInspectionWrite({ inspection_expiry: '2028-12-08', inspection_class: 'air_receiver' }, 'forklift', today).ok).toBe(true);
    expect(validateInspectionWrite({}, null, today)).toEqual({ ok: true, inspectionClass: undefined });
  });
  it('a stored expiry longer than the type allows is not "valid"', () => {
    const eq = { inspection_file_url: 'documents/i.pdf', inspection_expiry: inDays(300), inspection_class: 'tower_crane' };
    expect(getEquipmentInspectionStatus(eq)).toBe('missing');
    expect(getEquipmentInspectionStatus({ ...eq, inspection_expiry: inDays(100) })).toBe('valid');
    expect(getEquipmentInspectionStatus({ ...eq, inspection_class: null })).toBe('valid');
  });
  it('heavy equipment: the inspection counts only once a class that requires it is chosen', () => {
    const he = { id: 'h', name: 'מלגזה', is_active: true, inspection_file_url: null, inspection_expiry: null } as unknown as HeavyEquipment;
    expect(buildHeavyEquipmentIssues(he).some((i) => i.id.endsWith('-inspection'))).toBe(false);
    const withClass = { ...he, inspection_class: 'forklift' } as HeavyEquipment;
    expect(buildHeavyEquipmentIssues(withClass).some((i) => i.id.endsWith('-inspection'))).toBe(true);
    expect(getHeavyEquipmentStatus(withClass)).toBe('missing');
  });
});

// ── Sites ────────────────────────────────────────────────────────────────────

describe('site checks', () => {
  const check = (check_type: string, over: Partial<SiteCheck> = {}): SiteCheck => ({
    id: `c-${check_type}`, company_id: 'c', site_id: 's', check_type, performed_at: inDays(-1),
    expiry_date: siteCheckExpiry(check_type, inDays(-1)), file_url: 'documents/c.pdf', notes: null, created_at: '', ...over,
  });
  const site = (checks: SiteCheck[], over: Partial<Site> = {}): Site => ({
    id: 's', company_id: 'c', name: 'אתר בדיקה', address: null, manager_id: null, is_active: true,
    created_at: '', updated_at: '', site_checks: checks, manager: null, ...over,
  });
  const allRequired = () => SITE_CHECK_TYPES.filter((t) => t.required && !t.itemKind).map((t) => check(t.code));

  it('expiry computed from the type interval; one-off documents have none', () => {
    expect(siteCheckExpiry('controller_visit', '2026-01-31')).toBe('2026-04-30');
    expect(siteCheckExpiry('temp_electric', '2026-12-08')).toBe('2027-12-08');
    expect(siteCheckExpiry('safety_plan', '2026-12-08')).toBeNull();
  });
  it('a new site lacks every required item; optional ones are not demanded', () => {
    const issues = buildSiteIssues(site([]));
    expect(issues).toHaveLength(SITE_CHECK_TYPES.filter((t) => t.required && !t.itemKind).length);
    expect(issues.map((i) => i.id)).not.toContain('site-s-noise_survey');
    expect(issues[0].href).toBe('/sites/s');
    expect(getSiteStatus(site([]))).toBe('missing');
  });
  it('all required present → valid; an optional one recorded and expired → counted', () => {
    expect(getSiteStatus(site(allRequired()))).toBe('valid');
    const noise = check('noise_survey', { performed_at: inDays(-800), expiry_date: inDays(-70) });
    expect(buildSiteIssues(site([...allRequired(), noise])).map((i) => i.id)).toEqual(['site-s-noise_survey']);
  });
  it('the latest record decides (an old expired visit does not hide a new one)', () => {
    const old = check('controller_visit', { id: 'old', performed_at: inDays(-200), expiry_date: inDays(-110) });
    const states = siteCheckStates(site([...allRequired(), old]), getDocumentStatus);
    expect(states.find((s) => s.type.code === 'controller_visit')?.status).toBe('valid');
  });
  it('inactive site → no issues; buildAllIssues includes sites', () => {
    expect(buildSiteIssues(site([], { is_active: false }))).toEqual([]);
    expect(buildAllIssues([], [], [], [], [site([])]).every((i) => i.entityType === 'site')).toBe(true);
  });
});

// ── Training register (reg. 6) ───────────────────────────────────────────────

describe('training register', () => {
  it('range validation', () => {
    expect(validateRegisterRange('2026-01-01', '2026-12-08')).toEqual({ ok: true, from: '2026-01-01', to: '2026-12-08' });
    expect(validateRegisterRange('2026-12-09', '2026-12-08').ok).toBe(false);
    expect(validateRegisterRange('', '2026-12-08').ok).toBe(false);
    expect(validateRegisterRange('2020-01-01', '2026-12-08').ok).toBe(false);
    expect(validateRegisterRange('2026-02-30', '2026-12-08').ok).toBe(false);
  });
  it('identity: ת"ז for an Israeli, passport for a foreign worker', () => {
    expect(registerIdNumber({ is_foreign_worker: false, national_id: '000000018', passport_number: 'P1' })).toBe('000000018');
    expect(registerIdNumber({ is_foreign_worker: true, national_id: null, passport_number: 'P1' })).toBe('P1');
    expect(registerIdNumber({ is_foreign_worker: true })).toBe('—');
  });
  it('instructor column: declared instructor, else the old free text', () => {
    expect(briefingInstructorLabel({ instructor_name: 'מדריך', instructor_id_number: '1', conducted_by: 'x' })).toBe('מדריך (1)');
    expect(briefingInstructorLabel({ instructor_name: null, instructor_id_number: null, conducted_by: 'ישן' })).toBe('ישן');
  });
  it('tables carry every row with the regulation columns', () => {
    const d: RegisterData = {
      company: { name: 'חברה', registration: null, address: null }, from: '2026-01-01', to: '2026-12-31',
      briefings: [{ briefed_at: '2026-11-01', mode: 'system', language: 'thai', conducted_by: null, worker_name: 'עובד', worker_id_number: 'P1', instructor_name: 'מדריך', instructor_id_number: '1' }],
      foreignTrainings: [{ training_date: '2026-11-02', worker_name: 'עובד', passport: 'P1', citizenship: 'תאילנד', first_entry_date: '2026-10-01', institution: 'מוסד', hours: 8, language: 'תאית' }],
      instructors: [{ id: 'i', full_name: 'מדריך', id_number: '1', role: 'ממונה', declaration_pdf_url: 'briefings/d.pdf' }],
    };
    const t = registerTables(d);
    expect(t.briefings.rows[0]).toEqual(['1', '01.11.2026', 'עובד', 'P1', 'תאילנדית', 'במערכת (חתימה דיגיטלית)', 'מדריך (1)']);
    expect(t.foreign.rows[0]).toContain('תאילנד');
    expect(t.foreign.columns.map((c) => c.label)).toContain('כניסה ראשונה');
    expect(t.instructors.rows[0].at(-1)).toBe('מצורפת בסוף הפנקס');
  });
});

// ── Wiring: every worker loader carries the company exemption ────────────────

describe('every server loader of full workers annotates the company exemption', () => {
  const ROOT = join(__dirname, '..', '..', '..');
  function files(dir: string): string[] {
    return readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) return n === '__tests__' || n === 'node_modules' ? [] : files(p);
      return /\.(ts|tsx)$/.test(n) ? [p] : [];
    });
  }
  it('selects of workers with safety_briefings(...) go through annotateWorkers / withCompanyCompliance', () => {
    const offenders = [...files(join(ROOT, 'app')), ...files(join(ROOT, 'lib'))].filter((f) => {
      const src = readFileSync(f, 'utf8');
      if (!/safety_briefings\(/.test(src) || !/WORKER_COMPLIANCE_EMBED/.test(src)) return false;
      return !/annotateWorkers|withCompanyCompliance/.test(src);
    });
    expect(offenders).toEqual([]);
  });
  it('every select of workers with safety_briefings(...) also embeds the foreign trainings and occupational exams', () => {
    const offenders = [...files(join(ROOT, 'app')), ...files(join(ROOT, 'lib'))].filter((f) => {
      const src = readFileSync(f, 'utf8');
      return /\.from\('workers'\)/.test(src) && /safety_briefings\(\*|safety_briefings\(id/.test(src) && !/WORKER_COMPLIANCE_EMBED/.test(src);
    });
    expect(offenders).toEqual([]);
  });
});

// ── Wording: "אחת לחודש", not "אחת ל-חודש" (live check 2026-12-09) ─────────────
import { intervalLabel } from '@/lib/compliance/interval-label';

describe('interval wording', () => {
  it('one month reads "אחת לחודש"', () => {
    expect(intervalLabel(1)).toBe('אחת לחודש');
    expect(intervalLabel(3)).toBe('אחת ל-3 חודשים');
  });
  it('no screen or message builds "אחת ל-${…}" by hand', () => {
    const ROOT = join(__dirname, '..', '..', '..');
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) return n === '__tests__' || n === 'node_modules' ? [] : walk(p);
      return /\.(ts|tsx)$/.test(n) ? [p] : [];
    });
    const offenders = ['app', 'lib', 'components'].flatMap((d) => walk(join(ROOT, d)))
      .filter((f) => !f.endsWith('interval-label.ts') && /אחת ל-\$\{/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
