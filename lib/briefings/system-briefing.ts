/**
 * "Briefing from the system": the company's template PDF + the worker's signature and the briefing
 * details → uploaded to briefings/ → safety_briefings row.
 *
 * A4 templates (owner request 2026-12-15, layout in briefing-layout.json, marked in the PDF
 * keywords): the worker's signature goes into the signature box of every page but the last, and the details
 * (name, ID, date, validity, instructor) and the signature into the table on the last page.
 * Older templates without the marker keep the footer block on the last page.
 * Other languages: the Hebrew copy is appended after the signed pages (hebrew-copy.ts, reg. 7(b)).
 *
 * Browser only (canvas, pdf-lib). Shared by the single-worker flow (SafetyBriefingCard) and the
 * group briefing (2026-11-20) so both produce exactly the same signed document.
 */
import type { BriefingInstructor, BriefingLanguage, SafetyBriefing, WorkerInfoSummary, WorkerWithDocuments } from '@/types';
import { fitInBox } from '@/lib/documents/signature-fit';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';
import { uploadGeneratedPdf, UploadError } from '@/lib/uploads/client-upload';
import { formatDateIL } from '@/lib/utils/date';
import { briefingExpiryDate } from './expiry';
import { instructorLine } from './instructors';
import { appendHebrewCopy } from './hebrew-copy';
import layout from './briefing-layout.json';
import type { PDFDocument as PDFDocumentType } from 'pdf-lib';

/** Box in template points, origin top-left (as in briefing-layout.json). */
export interface LayoutBox { x: number; top: number; w: number; h: number }
export type DetailField = 'name' | 'id' | 'date' | 'expiry' | 'instructor';

export const BRIEFING_LAYOUT = layout;
const RTL_LANGUAGES: readonly BriefingLanguage[] = ['hebrew', 'arabic'];

/** The template was built with the A4 layout (signature box on every page + details table). */
export function hasBriefingLayout(keywords: string | undefined): boolean {
  return (keywords ?? '').split(/[\s,;]+/).includes(layout.marker);
}

/** Layout box → pdf-lib rectangle (origin bottom-left) on a page of the given height. */
export function toPdfRect(box: LayoutBox, pageHeight: number): { x: number; y: number; width: number; height: number } {
  return { x: box.x, y: pageHeight - box.top - box.h, width: box.w, height: box.h };
}

const CELL_PAD = 3;

/** Where the worker's signature goes on every page, and the details on the last page. */
export function briefingBoxes(language: BriefingLanguage): {
  pageSignature: LayoutBox;
  details: Record<DetailField, LayoutBox>;
  detailsSignature: LayoutBox;
} {
  const dir = RTL_LANGUAGES.includes(language) ? 'rtl' : 'ltr';
  const value = layout.details.value[dir];
  const cell = (f: { top: number; h: number }): LayoutBox => ({
    x: value.x + CELL_PAD, top: f.top + CELL_PAD, w: value.w - 2 * CELL_PAD, h: f.h - 2 * CELL_PAD,
  });
  const byKey = Object.fromEntries(layout.details.fields.map((f) => [f.key, cell(f)]));
  return {
    pageSignature: layout.pageSignature[dir],
    details: {
      name: byKey.name, id: byKey.id, date: byKey.date, expiry: byKey.expiry, instructor: byKey.instructor,
    },
    detailsSignature: byKey.signature,
  };
}

/** The values printed in the details table. */
export function briefingDetailValues(worker: BriefingWorker, conductedBy: string, briefedAt: string): Record<DetailField, string> {
  const dates = briefingFooterDates(briefedAt);
  return { name: worker.full_name, id: footerIdText(worker), date: dates.date, expiry: dates.expiry, instructor: conductedBy };
}

/**
 * Draws the signature (PNG) into the signature box of every page and into the details table, and
 * the detail values (one PNG per field, already rendered) into their cells on the last page.
 * Pure pdf-lib, so it is tested without a browser.
 */
export async function stampBriefingLayout(
  pdfDoc: PDFDocumentType,
  { language, signaturePng, signatureSize, valuePngs }: {
    language: BriefingLanguage;
    signaturePng: Uint8Array | null;
    signatureSize: { w: number; h: number };
    valuePngs: Partial<Record<DetailField, Uint8Array>>;
  },
): Promise<void> {
  const boxes = briefingBoxes(language);
  const pages = pdfDoc.getPages();
  const last = pages[pages.length - 1];
  const sig = signaturePng ? await pdfDoc.embedPng(signaturePng) : null;
  const drawSignature = (page: typeof last, box: LayoutBox) => {
    if (!sig) return;
    const r = toPdfRect(box, page.getSize().height);
    const fit = fitInBox(signatureSize.w, signatureSize.h, { x: r.x, y: r.y, w: r.width, h: r.height });
    page.drawImage(sig, { x: fit.x, y: fit.y, width: fit.w, height: fit.h });
  };
  // Every page but the last: its signature box. The last page is signed once, in the details table
  // (owner, 2026-12-16: two signatures there were redundant).
  for (const page of pages.slice(0, -1)) drawSignature(page, boxes.pageSignature);
  drawSignature(last, boxes.detailsSignature);
  for (const key of Object.keys(boxes.details) as DetailField[]) {
    const png = valuePngs[key];
    if (!png) continue;
    const img = await pdfDoc.embedPng(png);
    last.drawImage(img, toPdfRect(boxes.details[key], last.getSize().height));
  }
}

/** One detail value as a transparent PNG the size of its cell (the browser shapes RTL text). */
function renderValuePng(text: string, box: LayoutBox, rtl: boolean): Uint8Array {
  const SCALE = 4; // px per point — sharp when printed
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(box.w * SCALE);
  canvas.height = Math.round(box.h * SCALE);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);
  let size = 11;
  ctx.font = `${size}px Arial`;
  while (size > 6 && ctx.measureText(text).width > box.w - 6) {
    size -= 0.5;
    ctx.font = `${size}px Arial`;
  }
  ctx.fillStyle = '#111827';
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, rtl ? box.w - 3 : 3, box.h / 2);
  return dataUrlBytes(canvas.toDataURL('image/png'));
}

function dataUrlBytes(dataUrl: string): Uint8Array {
  return Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
}

async function imageSize(dataUrl: string): Promise<{ w: number; h: number }> {
  const img = new Image();
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = rej;
    img.src = dataUrl;
  });
  return { w: img.naturalWidth, h: img.naturalHeight };
}

type BriefingWorker = Pick<WorkerWithDocuments, 'id' | 'full_name' | 'id_number'>
  & Partial<Pick<WorkerWithDocuments, 'national_id' | 'passport_number'>>;

/** ID / passport printed in the footer; never the text "null" (seen 2026-11-20 on a worker without one). */
export function footerIdText(worker: BriefingWorker): string {
  return (worker.id_number || worker.national_id || worker.passport_number || '').trim() || '—';
}

/**
 * Dates printed in the footer: dd.mm.yyyy with leading zeros (08.12.2026, owner request 2026-12-08).
 * Validity = the same calendar rule as the stored expires_at (Feb 29 → Feb 28).
 */
export function briefingFooterDates(briefedAt: string): { date: string; expiry: string } {
  return { date: formatDateIL(briefedAt), expiry: formatDateIL(briefingExpiryDate(briefedAt)) };
}

/** Template for the language as configured for the active company (/api/briefing-template). */
export async function fetchBriefingTemplateUrl(language: BriefingLanguage): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`/api/briefing-template?language=${language}`);
  } catch {
    throw new Error(connectionErrorMessage());
  }
  const d = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !d.url) throw new Error(toUserMessage(d.error, 'שגיאה בטעינת תבנית התדריך — נסה שוב.'));
  return d.url;
}

// ─── footer canvas (the browser handles RTL / Hebrew / Arabic) ───────────────
export async function renderFooterCanvas({
  worker, language, conductedBy, briefedAt, signatureDataUrl,
}: {
  worker: BriefingWorker;
  language: BriefingLanguage;
  conductedBy: string;
  briefedAt: string;
  signatureDataUrl: string;
}): Promise<HTMLCanvasElement> {
  const isRTL = language === 'hebrew' || language === 'arabic';
  const SCALE = 2;
  const W = 900, H = 200;

  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);

  // No background: the block must never hide anything printed on the template (2026-11-20).

  // קו כתום עליון
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 0, W, 3);

  ctx.direction = isRTL ? 'rtl' : 'ltr';
  ctx.textAlign = isRTL ? 'right' : 'left';
  const AX = isRTL ? W - 12 : 12;

  // פרטי עובד (שדות דינמיים בלבד)
  const dates = briefingFooterDates(briefedAt);

  ctx.font = '13px Arial';
  ctx.fillStyle = '#374151';

  if (isRTL) {
    ctx.fillText(`שם: ${worker.full_name}    ת.ז.: ${footerIdText(worker)}`, AX, 26);
    ctx.fillText(`תאריך: ${dates.date}    תוקף: ${dates.expiry}`, AX, 48);
    ctx.fillText(`מדריך: ${conductedBy}`, AX, 70);
  } else {
    ctx.fillText(`Name: ${worker.full_name}    ID: ${footerIdText(worker)}`, AX, 26);
    ctx.fillText(`Date: ${dates.date}    Valid until: ${dates.expiry}`, AX, 48);
    ctx.fillText(`Instructor: ${conductedBy}`, AX, 70);
  }

  // קו הפרדה
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(12, 84); ctx.lineTo(W - 12, 84); ctx.stroke();

  // חתימה — מרוכזת מתחת לקו ההפרדה
  if (signatureDataUrl) {
    const sigImg = new Image();
    await new Promise<void>((res, rej) => {
      sigImg.onload = () => res();
      sigImg.onerror = rej;
      sigImg.src = signatureDataUrl;
    });
    const sigW = 220, sigH = 80;
    const SX = Math.round((W - sigW) / 2);
    const fit = fitInBox(sigImg.naturalWidth, sigImg.naturalHeight, { x: SX, y: 92, w: sigW, h: sigH });
    ctx.drawImage(sigImg, fit.x, fit.y, fit.w, fit.h);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(SX, 176); ctx.lineTo(SX + sigW, 176); ctx.stroke();
    ctx.font = '11px Arial';
    ctx.fillStyle = '#6b7280';
    ctx.textAlign = 'center';
    ctx.fillText(isRTL ? 'חתימת העובד' : 'Worker Signature', W / 2, 191);
  }

  return canvas;
}

// ─── PDF: the template + the footer on the last page ─────────────────────────
export async function generateBriefingPDF({
  worker, language, conductedBy, signatureDataUrl, briefedAt, templateUrl,
}: {
  worker: BriefingWorker;
  language: BriefingLanguage;
  conductedBy: string;
  signatureDataUrl: string;
  briefedAt: string;
  templateUrl: string;
}): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');

  const templateRes = await fetch(templateUrl);
  if (!templateRes.ok) {
    console.error('[briefing] template fetch failed:', templateRes.status);
    throw new Error(`קובץ תבנית התדריך לא נמצא (קוד ${templateRes.status}) — פנה למנהל המערכת.`);
  }
  const templateBytes = await templateRes.arrayBuffer();

  const pdfDoc = await PDFDocument.load(templateBytes);

  if (hasBriefingLayout(pdfDoc.getKeywords())) {
    const rtl = RTL_LANGUAGES.includes(language);
    const { details } = briefingBoxes(language);
    const values = briefingDetailValues(worker, conductedBy, briefedAt);
    const valuePngs = Object.fromEntries(
      (Object.keys(details) as DetailField[]).map((k) => [k, renderValuePng(values[k], details[k], rtl)]),
    );
    await stampBriefingLayout(pdfDoc, {
      language,
      signaturePng: signatureDataUrl ? dataUrlBytes(signatureDataUrl) : null,
      signatureSize: signatureDataUrl ? await imageSize(signatureDataUrl) : { w: 1, h: 1 },
      valuePngs,
    });
    // Regulation 7(b): a briefing in another language also carries the Hebrew text (2026-12-16).
    if (language !== 'hebrew') await appendHebrewCopy(pdfDoc, templateUrl);
    const bytes = await pdfDoc.save();
    return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  }

  // Older template (no layout marker): details + signature block on the last page.
  const lastPage = pdfDoc.getPages().at(-1)!;
  const { width } = lastPage.getSize();

  const footerCanvas = await renderFooterCanvas({ worker, language, conductedBy, briefedAt, signatureDataUrl });

  const dataUrl = footerCanvas.toDataURL('image/png');
  const pngBytes = Uint8Array.from(atob(dataUrl.slice('data:image/png;base64,'.length)), (c) => c.charCodeAt(0));

  const footerImg = await pdfDoc.embedPng(pngBytes);
  const margin = 30;
  // Above the template's own page footer (logo / page number, up to 97pt high in the company
  // templates) and below the body text (ends ≥275pt from the bottom). Checked for every template
  // by scripts/check-briefing-signature-zone.py → lib/briefings/signature-zone-check.json.
  const drawW = width - margin * 2;
  const drawH = drawW * (footerCanvas.height / footerCanvas.width);
  lastPage.drawImage(footerImg, { x: margin, y: SIGNATURE_BLOCK_BOTTOM_PT, width: drawW, height: drawH });

  const bytes = await pdfDoc.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}

/**
 * Bottom of the signature block on the template's last page, in PDF points. Until 2026-11-20 it
 * was 30pt with a white background, which hid the logo of the templates' page footer.
 */
export const SIGNATURE_BLOCK_BOTTOM_PT = 105;

/** The upload limit (60 per 10 minutes per user) was reached; nothing was recorded. */
export class RateLimitedError extends Error {
  constructor(public readonly retryAfterSec: number, message: string) {
    super(message);
    this.name = 'RateLimitedError';
  }
}

/** Date of a briefing done now — as the single-worker flow has always recorded it. */
export function briefingDateToday(): string {
  return new Date().toISOString().split('T')[0];
}

/**
 * PDF → upload → record. The information summary for the worker's occupations is a second document
 * signed with the same signature and recorded in the same request (owner, 2026-12-23). Throws an Error with a Hebrew message at the step that failed;
 * nothing is recorded unless both PDFs were generated and uploaded.
 */
/** The briefing PDF of an unfinished save, reused when the same signature is saved again (rate limit, retry). */
let pending: { key: string; path: string } | null = null;

export async function saveSystemBriefing(
  {
    worker, language, instructor, signatureDataUrl, templateUrl, occupations, briefedAt = briefingDateToday(),
  }: {
    worker: BriefingWorker;
    language: BriefingLanguage;
    /** The declared instructor (בעל מקצוע מתאים) — required (תקנה 3(א3), תיקון 2026). */
    instructor: Pick<BriefingInstructor, 'id' | 'full_name' | 'id_number' | 'role'>;
    signatureDataUrl: string;
    templateUrl: string;
    /** What the worker does on site (lib/briefings/info-summary/catalog.ts). */
    occupations: readonly string[];
    briefedAt?: string;
  },
  onStatus: (status: string) => void = () => {},
): Promise<SafetyBriefing & { info_summary: WorkerInfoSummary }> {
  const conductedBy = instructorLine(instructor);
  const key = [worker.id, language, instructor.id, briefedAt, templateUrl, signatureDataUrl].join('|');
  onStatus('מייצר PDF...');
  let pdfBlob: Blob | null = null;
  if (pending?.key !== key) try {
    pdfBlob = await generateBriefingPDF({ worker, language, conductedBy, signatureDataUrl, briefedAt, templateUrl });
  } catch (e) {
    console.error('[briefing] PDF generation failed:', e);
    throw new Error(toUserMessage(e, 'יצירת קובץ ה-PDF של התדריך נכשלה — נסה שוב.'));
  }

  onStatus('מעלה PDF...');
  let filePath: string;
  try {
    filePath = pdfBlob ? await uploadGeneratedPdf(pdfBlob, 'briefings', 'briefing.pdf') : pending!.path;
    pending = { key, path: filePath };
  } catch (e) {
    if (e instanceof UploadError && e.status === 429) throw new RateLimitedError(e.retryAfterSeconds || 60, e.message);
    throw new Error(toUserMessage(e, 'העלאת התדריך נכשלה — נסה שוב.'));
  }

  onStatus('מייצר את תמצית המידע...');
  const { uploadInfoSummary } = await import('./info-summary/document');
  const summaryPath = await uploadInfoSummary({ worker, language, occupations, instructor, signatureDataUrl, date: briefedAt });

  onStatus('שומר...');
  const res = await fetch('/api/safety-briefings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      worker_id: worker.id,
      mode: 'system',
      language,
      instructor_id: instructor.id,
      file_url: filePath,
      briefed_at: briefedAt,
      info_summary: { occupations, file_url: summaryPath },
    }),
  });
  const saved = (await res.json().catch(() => ({}))) as SafetyBriefing & { info_summary: WorkerInfoSummary; error?: string };
  pending = null; // the server may have used or removed the file
  if (!res.ok) throw new Error(toUserMessage(saved.error, 'שמירת התדריך נכשלה — נסה שוב.'));
  return saved;
}
