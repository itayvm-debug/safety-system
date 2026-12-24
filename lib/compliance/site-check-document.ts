/**
 * בדיקה שנחתמה באפליקציה (לוח חשמל, פיגום, חפירה…) כמסמך PDF רשמי — בדפדפן בלבד.
 * שלוש תוצאות: תקין; לא תקין (מה נמצא, עם תמונות); הליקוי תוקן (מתי נמצא, מתי הוסר, מה תוקן, לפני ואחרי).
 * המסמך נשמר כקובץ של הרשומה ב-site_checks, בדיוק כמו מסמך שהועלה.
 */
import type { Site, SiteCheck, SiteItem } from '@/types';
import { IllustratedDoc, illustratedPdf, loadImage, MAX_PDF_BYTES } from '@/lib/documents/illustrated-doc';
import { formatDateIL } from '@/lib/utils/date';
import { checkExpiry, defectText, fixDelay, siteItemKind, type CheckAnswer, type SiteCheckType } from './site-checks';

export interface SignedCheck {
  company: string;
  /** כתובת הלוגו באתר; null = שם החברה בלבד */
  logoUrl: string | null;
  site: Pick<Site, 'name' | 'address'>;
  item: Pick<SiteItem, 'name' | 'kind'> | null;
  type: SiteCheckType;
  date: string;
  answers: readonly CheckAnswer[];
  /** מה נמצא בכל סעיף שסומן "לא תקין", לפי מקום הסעיף */
  defectNotes: readonly string[];
  signerName: string;
  signerRole: string;
  signerLicense: string | null;
  notes: string | null;
  signatureDataUrl: string;
  photos: readonly HTMLImageElement[];
  /** תעודת החותם: תמונה בעמוד משלה; PDF מצורף בסוף */
  certificate: { image: HTMLImageElement } | { pdf: ArrayBuffer } | null;
  /** תיקון: הליקויים שנסגרים (החדש קודם), מה תוקן, ותמונות מרישום הליקוי */
  fix: { defects: readonly SiteCheck[]; note: string; beforePhotos: readonly HTMLImageElement[] } | null;
}

const NAVY = '#1e3a5f', INK = '#111827', MUTED = '#6b7280', LINE = '#d8dee8', SOFT = '#f6f8fb';
const TONES = {
  ok: { dark: '#166534', solid: '#15803d', tint: '#ecfdf3', edge: '#86efac' },
  bad: { dark: '#991b1b', solid: '#b91c1c', tint: '#fef2f2', edge: '#fca5a5' },
  na: { dark: '#4b5563', solid: '#6b7280', tint: '#f3f4f6', edge: '#d1d5db' },
} as const;
type Tone = keyof typeof TONES;
const ANSWER: Record<CheckAnswer, { tone: Tone; label: string }> = {
  ok: { tone: 'ok', label: 'תקין' }, bad: { tone: 'bad', label: 'לא תקין' }, na: { tone: 'na', label: 'לא רלוונטי' },
};
const FOOT_Y = 806;

class CheckDoc extends IllustratedDoc {
  /** Printed at the bottom of every page. Set before the first page ends. */
  footer = '';

  newPage(): void { if (this.footer) this.drawFooter(); super.newPage(); }

  drawFooter(): void {
    this.panel(0, FOOT_Y - 5, this.width, 0.8, LINE, undefined, 0);
    this.block(this.footer, 0, FOOT_Y, this.width, { size: 8, color: MUTED, align: 'center' });
  }

  /** A drawn mark (no emoji font needed): check for ok, exclamation for a defect, dash otherwise. */
  mark(tone: Tone, x: number, y: number, size: number): void {
    const { ctx } = this;
    this.panel(x, y, size, size, TONES[tone].solid, undefined, size / 2);
    const left = this.physical(x, size), at = (fx: number, fy: number) => [left + fx * size, y + fy * size] as const;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = size * 0.12; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (tone === 'ok') { ctx.moveTo(...at(0.28, 0.53)); ctx.lineTo(...at(0.44, 0.69)); ctx.lineTo(...at(0.73, 0.35)); }
    else if (tone === 'bad') { ctx.moveTo(...at(0.5, 0.24)); ctx.lineTo(...at(0.5, 0.55)); ctx.moveTo(...at(0.5, 0.75)); ctx.lineTo(...at(0.5, 0.752)); }
    else { ctx.moveTo(...at(0.32, 0.5)); ctx.lineTo(...at(0.68, 0.5)); }
    ctx.stroke();
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  }

  /** Section title with a short accent bar; `keep` = height that must fit under it on the same page. */
  section(title: string, keep: number): void {
    this.ensure(30 + keep);
    this.y += 8;
    this.panel(0, this.y + 1, 4, 15, '#ea580c', undefined, 2);
    this.block(title, 11, this.y - 1, this.width - 11, { size: 13, bold: true, color: NAVY });
    this.y += 23;
  }
}

/** Loads the images of a document; a picture that fails is left out, and the caller is told how many. */
export async function loadPhotos(urls: readonly string[]): Promise<{ images: HTMLImageElement[]; failed: number }> {
  const all = await Promise.all(urls.map((u) => loadImage(u).catch(() => null)));
  const images = all.filter((i): i is HTMLImageElement => i !== null);
  return { images, failed: all.length - images.length };
}

function drawHeader(doc: CheckDoc, c: SignedCheck, logo: HTMLImageElement | null): void {
  const W = doc.width, nameX = logo ? 92 : 0;
  if (logo) doc.image(logo, 0, 32, 80, 58);
  const nameH = doc.measure(c.company, W - nameX - 150, { size: 16, bold: true });
  const top = 61 - (nameH + 14) / 2;
  doc.block(c.company, nameX, top, W - nameX - 150, { size: 16, bold: true, color: INK });
  doc.block('בטיחות באתרי בנייה', nameX, top + nameH, W - nameX - 150, { size: 9.5, color: MUTED });
  doc.block('תאריך', W - 130, 44, 130, { size: 8.5, color: MUTED, align: 'center' });
  doc.block(formatDateIL(c.date), W - 130, 56, 130, { size: 15, bold: true, color: NAVY, align: 'center' });

  const title = { size: 19, bold: true, color: '#ffffff' }, law = { size: 9.5, color: '#dbeafe' };
  const heading = c.fix ? `תיקון ליקוי: ${c.type.label}` : c.type.label;
  const titleH = doc.measure(heading, W - 32, title), lawH = doc.measure(c.type.regulation, W - 32, law);
  doc.panel(0, 98, W, titleH + lawH + 20, NAVY);
  doc.block(heading, 16, 107, W - 32, title);
  doc.block(c.type.regulation, 16, 108 + titleH, W - 32, law);
  doc.y = 98 + titleH + lawH + 28;
}

/** The result, readable from a distance. */
function drawVerdict(doc: CheckDoc, tone: Tone, title: string, text: string): void {
  const W = doc.width, t = TONES[tone];
  const h = Math.max(54, 34 + doc.measure(text, W - 82, { size: 10.5 }) + 8);
  doc.panel(0, doc.y, W, h, t.tint, t.edge, 8);
  doc.mark(tone, 14, doc.y + (h - 34) / 2, 34);
  doc.block(title, 62, doc.y + 7, W - 82, { size: 17, bold: true, color: t.dark });
  doc.block(text, 62, doc.y + 32, W - 82, { size: 10.5, color: INK });
  doc.y += h + 10;
}

/** Label over value, two in a row; an odd last one takes the whole row. */
function drawDetails(doc: CheckDoc, cells: Array<[string, string]>): void {
  const gap = 8, half = (doc.width - gap) / 2, value = { size: 11.5, bold: true, color: INK };
  for (let i = 0; i < cells.length; i += 2) {
    const row = cells.slice(i, i + 2), w = row.length === 1 ? doc.width : half;
    const h = 21 + Math.max(...row.map(([, v]) => doc.measure(v, w - 20, value)));
    doc.ensure(h);
    row.forEach(([label, v], k) => {
      const x = k * (half + gap);
      doc.panel(x, doc.y, w, h, SOFT, LINE, 5);
      doc.block(label, 10 + x, doc.y + 4, w - 20, { size: 8.5, color: MUTED });
      doc.block(v, 10 + x, doc.y + 15, w - 20, value);
    });
    doc.y += h + 5;
  }
}

function drawChecklist(doc: CheckDoc, c: SignedCheck): void {
  const checklist = c.type.sign?.checklist ?? [];
  if (checklist.length === 0) return;
  doc.section(c.fix ? 'הבדיקה החוזרת אחרי התיקון' : 'מה נבדק', 60);
  const W = doc.width, pill = 78, textW = W - pill - 58;
  checklist.forEach((line, i) => {
    const { tone, label } = ANSWER[c.answers[i]], t = TONES[tone];
    const note = c.answers[i] === 'bad' ? `מה נמצא: ${c.defectNotes[i]}` : '';
    const lineH = doc.measure(line, textW, { size: 11, bold: true });
    const noteH = note ? doc.measure(note, textW, { size: 10.5 }) + 2 : 0;
    const h = Math.max(28, lineH + noteH + 12);
    doc.ensure(h);
    doc.panel(0, doc.y, W, h, tone === 'bad' ? t.tint : '#ffffff', tone === 'bad' ? t.edge : LINE, 5);
    doc.block(String(i + 1), 8, doc.y + (h - 16) / 2, 20, { size: 11, bold: true, color: MUTED, align: 'center' });
    const top = doc.y + (h - lineH - noteH) / 2;
    doc.block(line, 36, top, textW, { size: 11, bold: true });
    if (note) doc.block(note, 36, top + lineH + 2, textW, { size: 10.5, color: t.dark });
    doc.panel(W - pill - 8, doc.y + (h - 18) / 2, pill, 18, t.solid, undefined, 9);
    doc.block(label, W - pill - 8, doc.y + (h - 18) / 2 + 2, pill, { size: 10, bold: true, color: '#ffffff', align: 'center' });
    doc.y += h + 4;
  });
}

/** One event of the defect's history: found, or removed. */
function drawEvent(doc: CheckDoc, tone: Tone, title: string, date: string, by: string, lines: readonly string[]): void {
  const W = doc.width, t = TONES[tone], textW = W - 160;
  const h = Math.max(50, 28 + lines.reduce((n, l) => n + doc.measure(l, textW, { size: 11 }), 0) + doc.measure(by, textW, { size: 9 }) + 6);
  doc.ensure(h);
  doc.panel(0, doc.y, W, h, t.tint, t.edge);
  doc.mark(tone, 12, doc.y + (h - 22) / 2, 22);
  doc.block(title, 44, doc.y + 6, textW, { size: 12, bold: true, color: t.dark });
  let textH = 0;
  for (const l of lines) textH += doc.block(l, 44, doc.y + 23 + textH, textW, { size: 11 });
  doc.block(by, 44, doc.y + 25 + textH, textW, { size: 9, color: MUTED });
  doc.block(date, W - 106, doc.y + (h - 20) / 2, 96, { size: 14, bold: true, color: t.dark, align: 'center' });
  doc.y += h + 5;
}

type Captioned = { img: HTMLImageElement; caption: string };

/** Two in a row, each with its caption. */
function drawPhotos(doc: CheckDoc, photos: readonly Captioned[]): void {
  const gap = 8, w = (doc.width - gap) / 2, h = 188;
  photos.forEach(({ img, caption }, i) => {
    if (i === 0) doc.section('תמונות', h);
    const second = i % 2 === 1;
    if (!second) doc.ensure(h);
    const x = second ? w + gap : 0;
    doc.panel(x, doc.y, w, h, SOFT, LINE, 5);
    doc.image(img, x + 5, doc.y + 5, w - 10, h - 26);
    doc.block(caption, x + 5, doc.y + h - 18, w - 10, { size: 9.5, bold: true, color: NAVY, align: 'center' });
    if (second || i === photos.length - 1) doc.y += h + 6;
  });
}

/** Before and after a repair side by side: before 1, after 1, before 2, after 2… */
function pairPhotos(before: readonly HTMLImageElement[], after: readonly HTMLImageElement[]): Captioned[] {
  return Array.from({ length: Math.max(before.length, after.length) }, (_, i) => [
    ...(before[i] ? [{ img: before[i], caption: 'לפני התיקון' }] : []),
    ...(after[i] ? [{ img: after[i], caption: 'אחרי התיקון' }] : []),
  ]).flat();
}

function drawSignature(doc: CheckDoc, c: SignedCheck, statement: string, signature: HTMLImageElement): void {
  const W = doc.width, boxW = 210, h = 96;
  const statementH = doc.measure(statement, W, { size: 11 });
  doc.section('הצהרה וחתימה', statementH + h + 8);
  doc.block(statement, 0, doc.y, W, { size: 11 });
  doc.y += statementH + 8;
  doc.panel(0, doc.y, W, h, SOFT, LINE);
  const who: Array<[string, string]> = [
    ['שם', c.signerName], ['תפקיד', c.signerRole],
    ...(c.signerLicense ? [['מספר רישיון / תעודה', c.signerLicense] as [string, string]] : []), ['תאריך', formatDateIL(c.date)],
  ];
  const lh = who.length === 4 ? 20 : 25, top = doc.y + (h - who.length * lh) / 2 + 3, textW = W - boxW - 130;
  who.forEach(([label, v], i) => {
    doc.block(label, 14, top + i * lh, 92, { size: 9, color: MUTED });
    // One line each: a very long name is drawn smaller instead of running into the next row
    const size = [11.5, 9.5, 8, 6.5].find((s) => doc.measure(v, textW, { size: s, bold: true }) <= s * 1.4) ?? 6;
    doc.block(v, 108, top + i * lh - 1, textW, { size, bold: true });
  });
  const x = W - boxW - 10;
  doc.panel(x, doc.y + 8, boxW, h - 26, '#ffffff', '#94a3b8', 4);
  doc.image(signature, x + 8, doc.y + 11, boxW - 16, h - 32);
  doc.block('חתימה', x, doc.y + h - 16, boxW, { size: 8.5, color: MUTED, align: 'center' });
  doc.y += h + 6;
}

export async function generateSiteCheckPdf(c: SignedCheck): Promise<Blob> {
  const [logo, signature] = await Promise.all([
    c.logoUrl ? loadImage(c.logoUrl).catch(() => null) : null,
    loadImage(c.signatureDataUrl),
  ]);
  const now = new Date();
  const doc = new CheckDoc(true);
  doc.bottom = FOOT_Y - 10;
  doc.footer = `${[c.site.name, c.item?.name].filter(Boolean).join(' · ')} · נחתם במערכת SafeDoc ב-${formatDateIL(now)} בשעה ${now.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' })}`;
  drawHeader(doc, c, logo);

  const bad = c.answers.filter((a) => a === 'bad').length;
  const found = c.fix ? c.fix.defects[c.fix.defects.length - 1] : null;
  const next = bad ? null : checkExpiry(c.type, c.date, c.fix && !c.type.sign ? c.fix.defects[0] : null);
  if (found) drawVerdict(doc, 'ok', 'הליקוי תוקן', `הליקוי נמצא ב-${formatDateIL(found.performed_at)} והוסר ב-${formatDateIL(c.date)}, ${fixDelay(found.performed_at, c.date)}.`);
  else if (bad) drawVerdict(doc, 'bad', 'לא תקין', `${bad === 1 ? 'נמצא ליקוי אחד' : `נמצאו ${bad} ליקויים`}. אין להשתמש או להמשיך בעבודה עד שהליקוי יתוקן והתיקון יירשם.`);
  else drawVerdict(doc, 'ok', 'תקין', 'כל הסעיפים נבדקו ונמצאו תקינים. מותר להשתמש או להמשיך בעבודה.');

  drawDetails(doc, [
    ['אתר', c.site.name],
    ...(c.site.address ? [['כתובת', c.site.address] as [string, string]] : []),
    ...(c.item ? [[siteItemKind(c.item.kind)?.label ?? 'פריט', c.item.name] as [string, string]] : []),
    [c.fix ? 'תאריך התיקון' : 'תאריך הבדיקה', formatDateIL(c.date)],
    [c.fix ? 'אישר את התיקון' : 'שם הבודק', `${c.signerName}, ${c.signerRole}`],
    ...(c.certificate ? [['תעודת החותם', 'צורפה לרשומה'] as [string, string]] : []),
    ...(next ? [['הבדיקה הבאה עד', formatDateIL(next)] as [string, string]] : []),
  ]);

  if (c.fix) {
    doc.section('הליקוי והתיקון', 110);
    for (const d of [...c.fix.defects].reverse()) {
      drawEvent(doc, 'bad', 'הליקוי נמצא', formatDateIL(d.performed_at), d.signer_name ? `רשם: ${d.signer_name}` : 'נרשם לפי מסמך שהועלה', (d.defects ?? []).map((x) => defectText([x])));
    }
    drawEvent(doc, 'ok', 'הליקוי הוסר', formatDateIL(c.date), `אישר: ${c.signerName}`, [c.fix.note]);
  }
  drawChecklist(doc, c);
  if (c.notes) {
    const h = doc.measure(c.notes, doc.width, { size: 11 });
    doc.section('הערות', Math.min(h, 80));
    doc.text(c.notes, { size: 11 });
  }

  drawSignature(doc, c, c.fix
    ? 'אני מאשר שהליקוי שתואר כאן תוקן, שבדקתי את התיקון ושמצאתי אותו תקין.'
    : bad
      ? 'ביצעתי את הבדיקה ומצאתי את הליקויים שרשומים כאן. התיקון יירשם במסמך נפרד.'
      : 'בדקתי את כל הסעיפים שרשומים כאן ומצאתי שהם תקינים.', signature);
  // After the signature, so that it stays next to the results and not alone on a last page
  drawPhotos(doc, c.fix ? pairPhotos(c.fix.beforePhotos, c.photos) : c.photos.map((img) => ({ img, caption: bad ? 'הליקוי' : 'מהבדיקה' })));
  if (c.certificate && 'image' in c.certificate) {
    doc.newPage();
    doc.section(`תעודת החותם: ${c.signerName}`, 200);
    doc.image(c.certificate.image, 0, doc.y, doc.width, doc.left);
  }
  doc.drawFooter();
  const pdf = await illustratedPdf([doc.finish()], c.fix ? `תיקון ליקוי - ${c.type.label}` : c.type.label, () => { throw new Error('no pictures'); });
  return c.certificate && 'pdf' in c.certificate ? withPdfPages(pdf, c.certificate.pdf) : pdf;
}

/**
 * The certificate's own pages after the signed document. A locked or damaged file, or one too big for the
 * upload limit, is left out: the certificate is stored on the record in any case.
 */
export async function withPdfPages(signed: Blob, extra: ArrayBuffer): Promise<Blob> {
  try {
    const { PDFDocument } = await import('pdf-lib');
    const [doc, more] = [await PDFDocument.load(await signed.arrayBuffer()), await PDFDocument.load(extra)];
    for (const page of await doc.copyPages(more, more.getPageIndices())) doc.addPage(page);
    const bytes = await doc.save();
    return bytes.length <= MAX_PDF_BYTES ? new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }) : signed;
  } catch (e) {
    console.warn('[site-check] certificate pages not added:', e);
    return signed;
  }
}
