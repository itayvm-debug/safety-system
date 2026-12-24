/**
 * The signed summary as a PDF (browser only): pages in the worker's language, each signed, with the full
 * details, validity and signature on the last one (owner, 2026-12-24, as in the general briefing), then — for any other language — the Hebrew text (regulation 7(b): Hebrew and another
 * language the worker understands). Same pattern as the general briefing (lib/briefings/hebrew-copy.ts).
 */
import type { BriefingInstructor, BriefingLanguage, WorkerInfoSummary, WorkerWithDocuments } from '@/types';
import { IllustratedDoc, illustratedPdf, loadImage, type FinishedDoc } from '@/lib/documents/illustrated-doc';
import { formatDateIL } from '@/lib/utils/date';
import { briefingExpiryDate } from '@/lib/briefings/expiry';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';
import { uploadGeneratedPdf, UploadError } from '@/lib/uploads/client-upload';
import { briefingDateToday, footerIdText, RateLimitedError } from '@/lib/briefings/system-briefing';
import { instructorLine } from '@/lib/briefings/instructors';
import { isRtlLanguage, loadSummaryModel, pictureUrl, SUMMARY_LOCALE, type SummaryModel } from './content';

type SummaryWorker = Pick<WorkerWithDocuments, 'id' | 'full_name' | 'id_number'>
  & Partial<Pick<WorkerWithDocuments, 'national_id' | 'passport_number'>>;

export interface SummaryDetails { worker: SummaryWorker; instructor: string; date: string; company: string }

const NAVY = '#1e3a5f', ORANGE = '#9a3412', RED = '#b91c1c', GREEN = '#15803d';

/** A signed summary, the Hebrew copy of one, or an empty form to print. */
type Signing = { signature: string } | 'copy' | 'form';

const validUntil = (date: string) => formatDateIL(briefingExpiryDate(date)) || '';

/** Details, how to read the pictures, the worker's jobs, emergency numbers, duties and rights. */
function drawCover(doc: IllustratedDoc, m: SummaryModel, d: SummaryDetails, signing: Signing): void {
  const { ui } = m;
  const W = doc.width;
  const titleH = doc.measure(ui.title, W - 32, { size: 22, bold: true });
  const basisH = doc.measure(ui.basis, W - 32, { size: 9 });
  doc.panel(0, 34, W, titleH + basisH + 20, NAVY);
  doc.block(ui.title, 16, 42, W - 32, { size: 22, bold: true, color: '#ffffff' });
  doc.block(ui.basis, 16, 44 + titleH, W - 32, { size: 9, color: '#dbeafe' });
  doc.y = 34 + titleH + basisH + 30;
  if (signing === 'copy' && ui.copy) doc.text(ui.copy, { size: 10, bold: true, color: ORANGE });

  const blank = signing === 'form';
  doc.table([
    ...(d.company || blank ? [[ui.company, d.company]] : []),
    [ui.name, d.worker.full_name],
    [ui.id, blank ? '' : footerIdText(d.worker)],
    [ui.occupations, m.trades.map((t) => t.title).join(' · ')],
    [ui.date, d.date && formatDateIL(d.date)],
    [m.expiry, validUntil(d.date)],
  ], [0.27, 0.73]);
  doc.text(ui.intro, { size: 10.5, gap: 2 });
  doc.text(ui.legend, { size: 10.5, bold: true, gap: 8 });

  const gap = 8;
  const phones: Array<[string, string]> = [['101', ui.ambulance], ['100', ui.police], ['102', ui.fire]];
  const textW = W - 24 - 3 * 78;
  const tileH = 38 + Math.max(...phones.map(([, label]) => doc.measure(label, 68, { size: 8, bold: true })));
  const emergencyH = Math.max(tileH + 16, 18 + doc.measure(ui.emergency_title, textW, { size: 12, bold: true }) + doc.measure(ui.emergency, textW));
  const half = (W - gap) / 2;
  const list = (items: string[]) => items.reduce((sum, t) => sum + doc.measure(t, half - 32) + 2, 0);
  const listH = 30 + Math.max(list(m.duties), list(m.rights));

  // The worker's jobs, a picture for each, as large as the page allows
  const n = m.trades.length;
  const cols = n <= 4 ? n : n <= 6 || n === 9 ? 3 : 4;
  const cardW = n === 1 ? 320 : (W - gap * (cols - 1)) / cols;
  const style = { size: cols >= 3 ? 9 : 12, bold: true };
  const textH = Math.max(...m.trades.map((t) => doc.measure(t.title, cardW - 10, style)));
  const room = (doc.left - emergencyH - listH - 16) / Math.ceil(n / cols) - textH - 8 - gap;
  const picH = Math.max(44, Math.min(cardW * 0.625, room));
  const picW = picH / 0.625;
  const h = picH + textH + 8;
  for (let i = 0; i < n; i += cols) {
    doc.ensure(h + gap);
    m.trades.slice(i, i + cols).forEach((t, k) => {
      const x = n === 1 ? (W - cardW) / 2 : k * (cardW + gap);
      doc.panel(x, doc.y, cardW, h, '#e8eef6', '#c7d2e0', 0);
      doc.picture(`hero-${t.code}`, x + (cardW - picW) / 2, doc.y + 1, picW, picH);
      doc.block(t.title, x + 5, doc.y + picH + 4, cardW - 10, { ...style, color: NAVY, align: 'center' });
    });
    doc.y += h + gap;
  }

  // Emergency
  doc.ensure(emergencyH + 8);
  doc.panel(0, doc.y, W, emergencyH, '#fef2f2', RED);
  const th = doc.block(ui.emergency_title, 12, doc.y + 7, textW, { size: 12, bold: true, color: RED });
  doc.block(ui.emergency, 12, doc.y + 9 + th, textW);
  phones.forEach(([number, label], i) => {
    const x = W - (3 - i) * 78;
    doc.panel(x, doc.y + 8, 70, tileH, RED);
    doc.block(number, x, doc.y + 9, 70, { size: 19, bold: true, color: '#ffffff', align: 'center' });
    doc.block(label, x + 1, doc.y + 36, 68, { size: 8, bold: true, color: '#ffffff', align: 'center' });
  });
  doc.y += emergencyH + 8;

  // Duties and rights side by side
  doc.ensure(listH + 6);
  ([[ui.duties_title, m.duties, '#fff7ed', ORANGE], [ui.rights_title, m.rights, '#f0fdf4', GREEN]] as const).forEach(([title, items, fill, color], i) => {
    const x = i * (half + gap);
    doc.panel(x, doc.y, half, listH, fill, color);
    let y = doc.y + 5;
    y += doc.block(title, x + 10, y, half - 20, { size: 12, bold: true, color });
    for (const t of items) {
      doc.block('•', x + 10, y, 12, { bold: true, color });
      y += doc.block(t, x + 22, y, half - 32) + 2;
    }
  });
  doc.y += listH + 6;
}

const PAIR_GAP = 6;

/** One page for each job: equipment, what to check first, and each risk with a wrong and a right picture. */
function drawTrade(doc: IllustratedDoc, m: SummaryModel, t: SummaryModel['trades'][number]): void {
  const { ui } = m;
  const W = doc.width;
  doc.newPage();
  const top = 34;
  const available = doc.bottom - top;

  /** Lays the page out at a text scale; `paint` draws it, otherwise only the height is returned. */
  const layout = (f: number, picW: number, spare: number, paint: boolean): number => {
    let y = top;
    const title = { size: 20 * Math.min(f, 1), bold: true, color: '#ffffff' };
    const headH = 92;
    if (paint) {
      doc.panel(0, y, W, headH, NAVY);
      doc.picture(`hero-${t.code}`, W - 8 - 121.6, y + 8, 121.6, 76);
      const textW = W - 160;
      const h = doc.measure(ui.trade_risks, textW, { size: 10.5 }) + doc.measure(t.title, textW, title);
      const over = doc.block(ui.trade_risks, 16, y + (headH - h) / 2, textW, { size: 10.5, color: '#dbeafe' });
      doc.block(t.title, 16, y + (headH - h) / 2 + over, textW, title);
    }
    y += headH + 8;

    // Equipment
    const cellW = W / Math.max(t.ppe.length, 6);
    const icon = 34;
    const cap = { size: 8 * Math.min(f, 1), bold: true };
    if (paint) doc.block(ui.ppe, 0, y, W, { size: 11.5 * f, bold: true, color: NAVY });
    y += doc.measure(ui.ppe, W, { size: 11.5 * f, bold: true }) + 2;
    if (paint) t.ppe.forEach((p, i) => {
      doc.picture(`ppe-${p.key}`, i * cellW + (cellW - icon) / 2, y, icon, icon);
      doc.block(p.label, i * cellW + 2, y + icon + 1, cellW - 4, { ...cap, align: 'center' });
    });
    y += icon + 1 + Math.max(...t.ppe.map((p) => doc.measure(p.label, cellW - 4, cap))) + 6;

    // Before you start: two columns
    const half = W / 2;
    const body = { size: 10 * f };
    const itemH = t.checks.map((c) => doc.measure(c, half - 40, body));
    const lines = [Math.max(itemH[0], itemH[1]), Math.max(itemH[2], itemH[3])];
    const headingH = doc.measure(ui.before, W - 20, { size: 11.5 * f, bold: true });
    const boxH = headingH + lines[0] + lines[1] + 14;
    if (paint) {
      doc.panel(0, y, W, boxH, '#fffbeb', '#f59e0b');
      doc.block(ui.before, 10, y + 4, W - 20, { size: 11.5 * f, bold: true, color: ORANGE });
      t.checks.forEach((c, i) => {
        const x = 10 + (i % 2) * half;
        const cy = y + 6 + headingH + (i > 1 ? lines[0] + 3 : 0);
        doc.panel(x, cy + (doc.measure('.', 50, body) - 10) / 2, 10, 10, '#ffffff', '#92400e', 1);
        doc.block(c, x + 16, cy, half - 40, body);
      });
    }
    y += boxH + 8;

    // Risks
    const picH = picW * 0.625;
    const textW = W - 2 * picW - PAIR_GAP - 34;
    const tag = { size: 8.5, bold: true, align: 'center' as const };
    const tagH = doc.measure(ui.wrong, picW, tag);
    t.rows.forEach((r, i) => {
      const hazard = { size: 11 * f, bold: true, color: RED };
      const hh = doc.measure(r.hazard, textW - 20, hazard);
      const ch = doc.measure(r.control, textW, body);
      const h = Math.max(hh + ch + 4, picH + tagH) + 12 + spare;
      if (paint) {
        doc.panel(0, y, W, h, '#ffffff', '#cbd5e1');
        const cy = y + (h - hh - ch - 4) / 2;
        doc.panel(8, cy + (hazard.size * 1.4 - 16) / 2, 16, 16, RED, undefined, 8);
        doc.block(String(i + 1), 8, cy + (hazard.size * 1.4 - 14) / 2, 16, { size: 10, bold: true, color: '#ffffff', align: 'center' });
        doc.block(r.hazard, 28, cy, textW - 20, hazard);
        doc.block(r.control, 8, cy + hh + 4, textW, body);
        const py = y + (h - picH - tagH) / 2;
        const px = W - 2 * picW - PAIR_GAP - 6;
        doc.picture(`${r.scene}-bad`, px, py, picW, picH);
        doc.picture(`${r.scene}-good`, px + picW + PAIR_GAP, py, picW, picH);
        doc.block(ui.wrong, px, py + picH, picW, { ...tag, color: RED });
        doc.block(ui.right, px + picW + PAIR_GAP, py + picH, picW, { ...tag, color: GREEN });
      }
      y += h + 6;
    });
    return y - 6 - top;
  };

  // The largest text and pictures that fit the page
  const options = [[1.1, 158], [1.05, 154], [1, 150], [0.95, 146], [0.9, 142], [0.85, 136], [0.8, 130], [0.74, 120], [0.7, 110]] as const;
  const fitting = options.find(([a, b]) => layout(a, b, 0, false) <= available);
  if (!fitting) console.error(`[info-summary] ${m.language} ${t.code}: the page is too long`);
  const [f, picW] = fitting ?? options[options.length - 1];
  const spare = Math.max(0, Math.min(14, (available - layout(f, picW, 0, false)) / t.rows.length - 0.5));
  doc.y = top + layout(f, picW, spare, true);
}

/** The last page: what the worker confirms, all the details, the validity and the signature. */
function drawConfirmation(doc: IllustratedDoc, m: SummaryModel, d: SummaryDetails, signature: HTMLImageElement | null, stopH: number): void {
  const { ui } = m;
  const form = !signature;
  const labelW = doc.width * 0.3, valueW = doc.width - labelW;
  const label = { size: 10, bold: true }, value = { size: 10 };
  const rows = [
    ...(d.company || form ? [[ui.company, d.company]] : []),
    [ui.name, d.worker.full_name],
    [ui.id, form ? '' : footerIdText(d.worker)],
    [ui.occupations, m.trades.map((t) => t.title).join(' · ')],
    [ui.date, d.date && formatDateIL(d.date)],
    [m.expiry, validUntil(d.date)],
    [ui.instructor, d.instructor],
  ].map(([l, v]) => ({ l, v, h: Math.max(form ? 24 : 0, doc.measure(l, labelW - 12, label), doc.measure(v, valueW - 12, value)) + 8 }));
  const signH = 72;
  const title = { size: 13, bold: true, color: ORANGE }, ack = { size: 11 };
  const titleH = doc.measure(ui.ack_title, doc.width, title), ackH = doc.measure(ui.ack, doc.width, ack);
  doc.ensure(stopH + 6 + titleH + ackH + 12 + rows.reduce((n, r) => n + r.h, 0) + signH);
  drawStop(doc, m, stopH);
  doc.y += doc.block(ui.ack_title, 0, doc.y, doc.width, title) + 4;
  doc.y += doc.block(ui.ack, 0, doc.y, doc.width, ack) + 8;
  const cells = (h: number) => {
    doc.panel(0, doc.y, labelW, h, '#fff7ed', '#94a3b8', 0);
    doc.panel(labelW, doc.y, valueW, h, '#ffffff', '#94a3b8', 0);
  };
  for (const r of rows) {
    cells(r.h);
    doc.block(r.l, 6, doc.y + (r.h - doc.measure(r.l, labelW - 12, label)) / 2, labelW - 12, label);
    doc.block(r.v, labelW + 6, doc.y + (r.h - doc.measure(r.v, valueW - 12, value)) / 2, valueW - 12, value);
    doc.y += r.h;
  }
  cells(signH);
  doc.block(ui.signature, 6, doc.y + (signH - doc.measure(ui.signature, labelW - 12, label)) / 2, labelW - 12, label);
  if (signature) doc.image(signature, labelW + 8, doc.y + 4, valueW - 16, signH - 8);
  doc.y += signH;
}

const STOP = { size: 12, bold: true, color: RED };
function drawStop(doc: IllustratedDoc, m: SummaryModel, h: number): void {
  doc.panel(0, doc.y, doc.width, h, '#fef2f2', RED);
  doc.block(m.ui.stop, 12, doc.y + 8, doc.width - 24, STOP);
  doc.y += h + 6;
}

/** The chapters of the general briefing that touch the worker's jobs, one card each. */
function drawTopics(doc: IllustratedDoc, m: SummaryModel): void {
  const { ui } = m;
  const W = doc.width, picW = 112, picH = 70;
  const textW = W - 2 * picW - PAIR_GAP - 30;
  const body = { size: 9.5 };
  doc.newPage();
  doc.y = 34;
  doc.panel(0, doc.y, W, 34, NAVY);
  doc.block(ui.more, 14, doc.y + 6, W - 28, { size: 14, bold: true, color: '#ffffff' });
  doc.y += 42;
  for (const t of m.topics) {
    const danger = `${ui.danger} ${t.risks}`;
    const items = [...t.do.map((l) => ['•', l, '#111827'] as const), ...t.dont.map((l) => ['✕', l, RED] as const)];
    const textH = doc.measure(t.title, textW, { size: 11.5, bold: true }) + doc.measure(danger, textW, { ...body, bold: true })
      + items.reduce((n, [, l]) => n + doc.measure(l, textW - 14, body) + 1, 0) + 3;
    const h = Math.max(textH, picH) + 14;
    doc.ensure(h);
    doc.panel(0, doc.y, W, h, '#ffffff', '#cbd5e1');
    let y = doc.y + 6;
    y += doc.block(t.title, 10, y, textW, { size: 11.5, bold: true, color: NAVY });
    y += doc.block(danger, 10, y, textW, { ...body, bold: true, color: RED }) + 3;
    for (const [mark, line, color] of items) {
      doc.block(mark, 10, y, 12, { ...body, bold: true, color });
      y += doc.block(line, 24, y, textW - 14, { ...body, color }) + 1;
    }
    const px = W - 2 * picW - PAIR_GAP - 8, py = doc.y + (h - picH) / 2;
    doc.picture(`${t.scene}-bad`, px, py, picW, picH);
    doc.picture(`${t.scene}-good`, px + picW + PAIR_GAP, py, picW, picH);
    doc.y += h + 6;
  }
}

async function drawSummary(m: SummaryModel, d: SummaryDetails, signing: Signing): Promise<FinishedDoc> {
  const doc = new IllustratedDoc(isRtlLanguage(m.language), SUMMARY_LOCALE[m.language]);
  const signature = typeof signing === 'object' ? await loadImage(signing.signature) : null;
  if (signing !== 'copy') doc.signPages(m.pageSign, signature);
  drawCover(doc, m, d, signing);
  for (const t of m.trades) drawTrade(doc, m, t);
  drawTopics(doc, m);

  const stopH = doc.measure(m.ui.stop, doc.width - 24, STOP) + 16;
  if (signing === 'copy') { doc.ensure(stopH); drawStop(doc, m, stopH); }
  else drawConfirmation(doc, m, d, signature, stopH);
  return doc.finish();
}

/** Pictures already downloaded in this visit, shared by the documents of a group briefing. */
const pictureFiles = new Map<string, Promise<Uint8Array>>();
function loadPicture(name: string): Promise<Uint8Array> {
  let file = pictureFiles.get(name);
  if (!file) {
    file = fetch(pictureUrl(name)).then(async (r) => {
      if (!r.ok) throw new Error(`picture ${name}: ${r.status}`);
      return new Uint8Array(await r.arrayBuffer());
    }).catch((e) => {
      pictureFiles.delete(name); // a later attempt downloads it again
      console.error('[info-summary] picture load failed:', e);
      throw new Error('טעינת האיורים של תמצית המידע נכשלה — בדוק את החיבור ונסה שוב.');
    });
    pictureFiles.set(name, file);
  }
  return file;
}

async function buildPdf(language: BriefingLanguage, occupations: readonly string[], details: SummaryDetails, signing: Signing): Promise<Blob> {
  const docs = [await drawSummary(await loadSummaryModel(language, occupations), details, signing)];
  if (language !== 'hebrew') docs.push(await drawSummary(await loadSummaryModel('hebrew', occupations), details, 'copy'));
  return illustratedPdf(docs, 'תמצית מידע לעובד', loadPicture);
}

export function generateInfoSummaryPdf(
  language: BriefingLanguage, occupations: readonly string[], details: SummaryDetails, signatureDataUrl: string,
): Promise<Blob> {
  return buildPdf(language, occupations, details, { signature: signatureDataUrl });
}

/** The same document with empty details, to print and sign on paper. */
export function generateBlankInfoSummaryPdf(language: BriefingLanguage, occupations: readonly string[], company = ''): Promise<Blob> {
  return buildPdf(language, occupations, { worker: { id: '', full_name: '', id_number: '' }, instructor: '', date: '', company }, 'form');
}

/** The employer's name for the document; an empty string (no line) when it cannot be loaded. */
export function loadCompanyName(): Promise<string> {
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
