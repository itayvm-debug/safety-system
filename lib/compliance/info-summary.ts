/**
 * תמצית מידע לעובד — מצב הליקוי. תקנה 7(א): תמצית בכתב לא יאוחר מיום העבודה הראשון, על הסיכונים בתפקיד
 * ובמקום העבודה; 7(ג): שינוי תפקיד או תחנת עבודה = תמצית חדשה. החלטת בעלים 2026-12-23: עובד בלי תמצית = ליקוי.
 * התקנה לא קובעת תוקף, ולכן אין תאריך פקיעה; בתדריך השנתי נמסרת תמצית חדשה יחד איתו.
 */
import type { DocumentStatus, WorkerInfoSummary } from '@/types';
import { MAX_OCCUPATIONS, professionOccupation, occupationLabel } from '@/lib/briefings/info-summary/catalog';

export interface InfoSummaryWorker {
  profession?: string | null;
  worker_info_summaries?: WorkerInfoSummary[] | null;
}

export interface InfoSummaryState {
  status: DocumentStatus;
  reason: 'missing' | 'profession_changed' | 'valid';
  summary: WorkerInfoSummary | null;
}

/** Latest summary with a stored document. */
export function latestInfoSummary(list: WorkerInfoSummary[] | null | undefined): WorkerInfoSummary | null {
  return (list ?? [])
    .filter((s) => !!s.file_url)
    .sort((a, b) => b.given_at.localeCompare(a.given_at) || b.created_at.localeCompare(a.created_at))[0] ?? null;
}

export function getInfoSummaryState(worker: InfoSummaryWorker): InfoSummaryState {
  const summary = latestInfoSummary(worker.worker_info_summaries);
  if (!summary) return { status: 'missing', reason: 'missing', summary: null };
  const current = professionOccupation(worker.profession);
  if (current && !summary.occupations.includes(current)) return { status: 'missing', reason: 'profession_changed', summary };
  return { status: 'valid', reason: 'valid', summary };
}

export const INFO_SUMMARY_LABEL = 'תמצית מידע לעובד';

export function infoSummaryProblem(state: InfoSummaryState, profession?: string | null): string {
  if (state.reason === 'profession_changed') {
    const code = professionOccupation(profession);
    return `${INFO_SUMMARY_LABEL}: חסר העיסוק "${code ? occupationLabel(code) : profession}" (תקנה 7(ג))`;
  }
  return INFO_SUMMARY_LABEL;
}

/** Occupations to pre-select: the last summary's, plus the worker's recorded profession. */
export function suggestedOccupations(worker: InfoSummaryWorker): string[] {
  const last = latestInfoSummary(worker.worker_info_summaries)?.occupations ?? [];
  const p = professionOccupation(worker.profession);
  return (p && !last.includes(p) ? [p, ...last] : [...last]).slice(0, MAX_OCCUPATIONS);
}
