/**
 * The signed summary as a PDF (browser only): pages in the worker's language with the details and the
 * signature, then — for any other language — the Hebrew text (regulation 7(b): Hebrew and another
 * language the worker understands). Same pattern as the general briefing (lib/briefings/hebrew-copy.ts).
 */
import type { BriefingInstructor, BriefingLanguage, WorkerInfoSummary, WorkerWithDocuments } from '@/types';
import { CanvasDoc, canvasesToPdf } from '@/lib/documents/canvas-doc';
import { formatDateIL } from '@/lib/utils/date';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';
import { uploadGeneratedPdf, UploadError } from '@/lib/uploads/client-upload';
import { briefingDateToday, footerIdText, RateLimitedError } from '@/lib/briefings/system-briefing';
import { instructorLine } from '@/lib/briefings/instructors';
import { isRtlLanguage, loadSummaryModel, SUMMARY_LOCALE, type SummaryModel } from './content';

type SummaryWorker = Pick<WorkerWithDocuments, 'id' | 'full_name' | 'id_number'>
  & Partial<Pick<WorkerWithDocuments, 'national_id' | 'passport_number'>>;

export interface SummaryDetails { worker: SummaryWorker; instructor: string; date: string; company: string }

async function drawSummary(m: SummaryModel, d: SummaryDetails, signature: string | null): Promise<HTMLCanvasElement[]> {
  const { ui } = m;
  const doc = new CanvasDoc(isRtlLanguage(m.language), SUMMARY_LOCALE[m.language]);
  doc.text(ui.title, { size: 19, bold: true, gap: 2 });
  if (!signature && ui.copy) doc.text(ui.copy, { size: 10, bold: true, color: '#9a3412' });
  doc.text(ui.basis, { size: 9, color: '#4b5563' });
  doc.table([
    ...(d.company ? [[ui.company, d.company]] : []),
    [ui.name, d.worker.full_name],
    [ui.id, footerIdText(d.worker)],
    [ui.occupations, m.trades.map((t) => t.title).join(' · ')],
    [ui.date, formatDateIL(d.date)],
    [ui.instructor, d.instructor],
  ], [0.27, 0.73]);
  doc.text(ui.intro, { size: 10.5 });

  doc.heading(ui.trade_risks, 14, 130);
  for (const t of m.trades) {
    doc.heading(t.title, 12, 90);
    doc.table(t.rows, [0.32, 0.68], [ui.hazard, ui.control]);
    doc.text(`${ui.ppe}: ${ui.ppe_base}${t.ppe ? `; ${t.ppe}` : ''}`, { size: 10, bold: true, gap: 6 });
  }

  doc.heading(ui.more, 14, 110);
  for (const t of m.topics) {
    doc.heading(t.title, 11.5, 65);
    doc.text(`${ui.danger} ${t.risks}`, { size: 10, bold: true, color: '#b91c1c' });
    for (const line of t.do) doc.bullet(line, '•', { size: 10 });
    for (const line of t.dont) doc.bullet(line, '✕', { size: 10, color: '#b91c1c' });
  }

  doc.space(6);
  doc.text(ui.stop, { size: 11, bold: true });
  if (signature) {
    doc.heading(ui.ack_title, 13, 150);
    doc.text(ui.ack, { size: 11, gap: 8 });
    await doc.signature(signature, `${ui.signature}: ${d.worker.full_name} · ${formatDateIL(d.date)}`);
  }
  doc.numberPages(ui.page);
  return doc.pages;
}

export async function generateInfoSummaryPdf(
  language: BriefingLanguage, occupations: readonly string[], details: SummaryDetails, signatureDataUrl: string,
): Promise<Blob> {
  const pages = await drawSummary(await loadSummaryModel(language, occupations), details, signatureDataUrl);
  if (language !== 'hebrew') pages.push(...await drawSummary(await loadSummaryModel('hebrew', occupations), details, null));
  return canvasesToPdf(pages, 'תמצית מידע לעובד');
}

/** The employer's name for the document; an empty string (no line) when it cannot be loaded. */
function loadCompanyName(): Promise<string> {
  return fetch('/api/briefing-instructors')
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { company?: { name?: string } } | null) => d?.company?.name ?? '')
    .catch(() => '');
}

/** PDF → upload. Returns the stored path. */
export async function uploadInfoSummary({
  worker, language, occupations, instructor, signatureDataUrl, date = briefingDateToday(),
}: {
  worker: SummaryWorker;
  language: BriefingLanguage;
  occupations: readonly string[];
  instructor: Pick<BriefingInstructor, 'id' | 'full_name' | 'id_number' | 'role'>;
  signatureDataUrl: string;
  date?: string;
}): Promise<string> {
  let pdf: Blob;
  try {
    pdf = await generateInfoSummaryPdf(language, occupations, {
      worker, instructor: instructorLine(instructor), date, company: await loadCompanyName(),
    }, signatureDataUrl);
  } catch (e) {
    console.error('[info-summary] PDF generation failed:', e);
    throw new Error(toUserMessage(e, 'יצירת קובץ תמצית המידע נכשלה — נסה שוב.'));
  }
  try {
    return await uploadGeneratedPdf(pdf, 'briefings', 'info-summary.pdf');
  } catch (e) {
    if (e instanceof UploadError && e.status === 429) throw new RateLimitedError(e.retryAfterSeconds || 60, e.message);
    throw new Error(toUserMessage(e, 'העלאת תמצית המידע נכשלה — נסה שוב.'));
  }
}

/** Records a summary given on its own (without a new general briefing), signed here or uploaded. */
export async function recordInfoSummary(body: {
  worker_id: string; mode: 'system' | 'external'; occupations: readonly string[]; language: BriefingLanguage;
  instructor_id: string | null; file_url: string; given_at: string;
}): Promise<WorkerInfoSummary> {
  let res: Response;
  try {
    res = await fetch('/api/info-summaries', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
  } catch {
    throw new Error(connectionErrorMessage());
  }
  const d = (await res.json().catch(() => ({}))) as WorkerInfoSummary & { error?: string };
  if (!res.ok) throw new Error(toUserMessage(d.error, 'שמירת תמצית המידע נכשלה — נסה שוב.'));
  return d;
}

/** Summary only, signed on this device. */
export async function saveSignedInfoSummary(
  p: Parameters<typeof uploadInfoSummary>[0], onStatus: (s: string) => void = () => {},
): Promise<WorkerInfoSummary> {
  const date = p.date ?? briefingDateToday();
  onStatus('מייצר את תמצית המידע...');
  const file_url = await uploadInfoSummary({ ...p, date });
  onStatus('שומר...');
  return recordInfoSummary({
    worker_id: p.worker.id, mode: 'system', occupations: p.occupations, language: p.language,
    instructor_id: p.instructor.id, file_url, given_at: date,
  });
}
