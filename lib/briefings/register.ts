/**
 * פנקס הדרכה — the training register an employer keeps under reg. 6 of the
 * "מסירת מידע והדרכת עובדים" regulations (and, from 16.10.2026, the 3א foreign-worker training).
 * Pure helpers shared by /api/briefing-register and the PDF built in the browser.
 */
import { BRIEFING_LANGUAGE_LABELS, type BriefingLanguage } from '@/types';
import { dateField } from '@/lib/validation/fields';

/** A register covers at most this many days (keeps the query and the PDF bounded). */
export const REGISTER_MAX_DAYS = 366 * 3;

export interface RegisterBriefing {
  briefed_at: string;
  mode: 'system' | 'external';
  language: BriefingLanguage | null;
  conducted_by: string | null;
  worker_name: string;
  worker_id_number: string;
  instructor_name: string | null;
  instructor_id_number: string | null;
}

export interface RegisterForeignTraining {
  training_date: string;
  worker_name: string;
  passport: string;
  citizenship: string | null;
  first_entry_date: string | null;
  institution: string;
  hours: number;
  language: string | null;
}

export interface RegisterInstructor {
  id: string;
  full_name: string;
  id_number: string;
  role: string;
  declaration_pdf_url: string | null;
}

export interface RegisterData {
  company: { name: string; registration: string | null; address: string | null };
  from: string;
  to: string;
  briefings: RegisterBriefing[];
  foreignTrainings: RegisterForeignTraining[];
  instructors: RegisterInstructor[];
}

export type RangeResult = { ok: true; from: string; to: string } | { ok: false; error: string };

/** from/to (YYYY-MM-DD, both required, from ≤ to, at most REGISTER_MAX_DAYS). */
export function validateRegisterRange(from: unknown, to: unknown): RangeResult {
  const f = dateField(from, 'מתאריך', { required: true, notBefore: '2000-01-01' });
  if (!f.ok) return f;
  const t = dateField(to, 'עד תאריך', { required: true, notBefore: '2000-01-01' });
  if (!t.ok) return t;
  const fv = f.value as string, tv = t.value as string;
  if (fv > tv) return { ok: false, error: 'תאריך ההתחלה מאוחר מתאריך הסיום' };
  const days = (Date.parse(`${tv}T00:00:00Z`) - Date.parse(`${fv}T00:00:00Z`)) / 86_400_000;
  if (days > REGISTER_MAX_DAYS) return { ok: false, error: 'אפשר להפיק פנקס לתקופה של עד 3 שנים' };
  return { ok: true, from: fv, to: tv };
}

/** Worker's identity number for the register: ת"ז for an Israeli, passport for a foreign worker. */
export function registerIdNumber(w: { is_foreign_worker?: boolean | null; national_id?: string | null; passport_number?: string | null; id_number?: string | null }): string {
  const v = w.is_foreign_worker ? (w.passport_number || w.id_number) : (w.national_id || w.id_number);
  return (v && v.trim()) || '—';
}

export function briefingModeLabel(mode: string): string {
  return mode === 'system' ? 'במערכת (חתימה דיגיטלית)' : 'חיצוני (טופס סרוק)';
}

export function briefingLanguageLabel(language: string | null): string {
  return (language && BRIEFING_LANGUAGE_LABELS[language as BriefingLanguage]) || '—';
}

/** The instructor column: the declared instructor; for older briefings, the free-text "conducted by". */
export function briefingInstructorLabel(b: Pick<RegisterBriefing, 'instructor_name' | 'instructor_id_number' | 'conducted_by'>): string {
  if (b.instructor_name) return b.instructor_id_number ? `${b.instructor_name} (${b.instructor_id_number})` : b.instructor_name;
  return (b.conducted_by && b.conducted_by.trim()) || '—';
}
