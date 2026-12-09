/**
 * First-Schedule declaration ("הצהרת בעל מקצוע מתאים", תקנה 3(א3), תיקון 2026) — signed digitally
 * in the app (owner decision 2026-12-08). Browser only: the page is drawn on a canvas (the browser
 * shapes Hebrew / RTL) and embedded as one A4 page with pdf-lib, like the briefing footer.
 */
import type { BriefingInstructor } from '@/types';
import { fitInBox } from '@/lib/documents/signature-fit';
import { formatDateIL } from '@/lib/utils/date';
import { instructorTopicLabels } from './instructor-topics';
import { toUserMessage } from '@/lib/http/user-messages';
import { connectionErrorMessage } from '@/lib/http/connection-error';

export interface DeclarationCompany {
  name: string;
  address: string | null;
  registration: string | null;
}

type DeclarationInstructor = Pick<
  BriefingInstructor,
  'full_name' | 'id_number' | 'role' | 'experience' | 'training' | 'other_qualifications' | 'phone' | 'email' | 'topics' | 'other_topics'
>;

/**
 * Wording of the First Schedule ("התוספת הראשונה", definition of "בעל מקצוע מתאים" in reg. 3(א3)),
 * kept word for word: an Eilat safety order (02.12.2026, defect 1.11.1) cited a declaration that was
 * "not in the wording of the First Schedule". Checked against the consolidated text (Wikisource,
 * amended 2026) and the risk-management skill's annex י. Do not paraphrase.
 */
export const DECLARATION_SCHEDULE_LINE =
  'תוספת ראשונה (ההגדרה "בעל מקצוע מתאים" שבתקנה 3(א3)) לתקנות ארגון הפיקוח על העבודה (מסירת מידע והדרכת עובדים), התשנ"ט-1999';
export const DECLARATION_TITLE =
  'הצהרת בעל מקצוע מתאים בדבר ניסיונו והכשרתו לערוך הדרכה למניעת סיכונים לעובדים במקום עבודה';
export const DECLARATION_HEADINGS = {
  workplace: 'פרטי מקום העבודה',
  person: 'פרטי בעל המקצוע',
  statement: 'הצהרת בעל מקצוע מתאים לעריכת הדרכה:',
  topics: 'פירוט הנושאים שלגביהם נערכת ההדרכה',
  signature: 'על כן באתי על החתום:',
} as const;
export const DECLARATION_STATEMENT =
  'אני החתום מטה מצהיר לפי ההגדרה "בעל מקצוע מתאים" שבתקנה 3(א3) לתקנות ארגון הפיקוח על העבודה ' +
  '(מסירת מידע והדרכת עובדים), התשנ"ט-1999, כי יש בידי הניסיון, הכישורים וההכשרה שפורטו לעיל, ' +
  'המתאימים לעריכת הדרכה בנושאים המפורטים מטה לשם מניעת סיכונים לעובדים במקום העבודה והגנה מפניהם.';

/** Text of the declaration, in the schedule's order — shared by the screen preview and the PDF. */
export function declarationSections(company: DeclarationCompany, i: DeclarationInstructor) {
  const dash = (v: string | null | undefined) => (v && v.trim()) || '—';
  return {
    workplace: [
      ['שם מקום העבודה', dash(company.name)],
      ['כתובת מקום העבודה', dash(company.address)],
      ['מספר ח"פ / עוסק מורשה', dash(company.registration)],
    ] as Array<[string, string]>,
    person: [
      ['שם מלא', i.full_name],
      ['מספר זהות / דרכון', i.id_number],
      ['ניסיון', i.experience],
      ['הכשרה', i.training],
      ['כישורים נוספים', dash(i.other_qualifications)],
      ['מספר טלפון נייד', i.phone],
      ['כתובת דואר אלקטרוני', dash(i.email)],
    ] as Array<[string, string]>,
    statement: DECLARATION_STATEMENT,
    topics: instructorTopicLabels(i.topics, i.other_topics),
    /** Signature block: full name, role, date, signature. */
    signature: [
      ['שם מלא', i.full_name],
      ['תפקיד', i.role],
    ] as Array<[string, string]>,
  };
}

// A4 in PDF points; drawn at 2× for print quality.
/** Gap kept above a heading's baseline when cutting the page before it (heading glyphs ≈ 10pt tall). */
export const SIGNATURE_BREAK_ABOVE = 14;
const W = 595, H = 842, SCALE = 2, MARGIN = 40;
/** Room left free at the foot of each page (page number at H - 16). */
const FOOTER = 32;
/**
 * Usable strip height per page. Page 1 is copied from strip 0, whose top margin (content starts at
 * y = 56) is already inside the strip — so it gets H - FOOTER. Later pages are drawn MARGIN lower.
 * Before 2026-12-09 page 1 got H - 56 - MARGIN, losing 56pt: a 9-topic declaration spilled its
 * signature block onto a second page.
 */
export const DECLARATION_PAGE = { first: H - FOOTER, next: H - MARGIN - FOOTER } as const;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > maxWidth && line) { lines.push(line); line = word; } else { line = next; }
    }
    lines.push(line);
  }
  return lines;
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = rej; img.src = src; });
  return img;
}

/**
 * Page breaks for content drawn on one tall strip: each page holds up to `usable` points, cut only at
 * a recorded line end (`breaks`). Returns [start, end) pairs in strip coordinates.
 */
export function paginate(
  contentEnd: number, breaks: number[], firstUsable: number, nextUsable: number = firstUsable,
): Array<[number, number]> {
  const pages: Array<[number, number]> = [];
  let start = 0;
  while (start < contentEnd) {
    const limit = start + (pages.length === 0 ? firstUsable : nextUsable);
    if (contentEnd <= limit) { pages.push([start, contentEnd]); break; }
    const cut = breaks.filter((b) => b > start && b <= limit).pop() ?? limit;
    pages.push([start, cut]);
    start = cut;
  }
  return pages;
}

/** Topics go into two columns (right column first, RTL) from this many on (owner, 2026-12-09: one page). */
export const TOPIC_COLUMNS_FROM = 5;

/** Split topics into [right column, left column]; the right one gets the extra item. */
export function topicColumns<T>(topics: T[]): [T[], T[]] {
  if (topics.length < TOPIC_COLUMNS_FROM) return [topics, []];
  const half = Math.ceil(topics.length / 2);
  return [topics.slice(0, half), topics.slice(half)];
}

/** Smallest scale used to keep a declaration on one page (below it, it continues on page 2). */
export const MIN_FIT_SCALE = 0.8;

/**
 * One page when the content fits, or fits after scaling the whole page down by at most
 * MIN_FIT_SCALE (text stays ≥ ~8.4pt); otherwise several pages. `scale` ≤ 1.
 */
export function declarationFit(contentEnd: number, firstUsable: number = DECLARATION_PAGE.first):
  { onePage: true; scale: number } | { onePage: false } {
  if (contentEnd <= firstUsable) return { onePage: true, scale: 1 };
  const scale = firstUsable / contentEnd;
  return scale >= MIN_FIT_SCALE ? { onePage: true, scale } : { onePage: false };
}

/** The declaration as A4 page canvases (usually one; a long topic list continues on a second page). */
export async function renderDeclarationPages(
  company: DeclarationCompany, instructor: DeclarationInstructor, signatureDataUrl: string, signedAt: Date,
): Promise<HTMLCanvasElement[]> {
  const STRIP = H * 3;
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE; canvas.height = STRIP * SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, STRIP);
  ctx.direction = 'rtl'; ctx.textAlign = 'right';
  const R = W - MARGIN, maxW = W - MARGIN * 2;
  const s = declarationSections(company, instructor);
  const breaks: number[] = [];
  let y = 56;

  ctx.fillStyle = '#ea580c'; ctx.fillRect(MARGIN, 30, maxW, 3);
  ctx.font = '9.5px Arial'; ctx.fillStyle = '#4b5563';
  for (const l of wrap(ctx, DECLARATION_SCHEDULE_LINE, maxW)) { ctx.fillText(l, R, y); y += 12; }
  y += 8;
  ctx.fillStyle = '#111827'; ctx.font = 'bold 15px Arial'; ctx.textAlign = 'center';
  for (const l of wrap(ctx, DECLARATION_TITLE, maxW - 40)) { ctx.fillText(l, W / 2, y); y += 19; }
  ctx.textAlign = 'right';
  y += 8;

  const section = (title: string) => {
    ctx.font = 'bold 12px Arial'; ctx.fillStyle = '#111827'; ctx.fillText(title, R, y); y += 6;
    ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(MARGIN, y); ctx.lineTo(R, y); ctx.stroke(); y += 15;
  };
  const rows = (pairs: Array<[string, string]>) => {
    for (const [label, value] of pairs) {
      ctx.font = 'bold 10.5px Arial'; ctx.fillStyle = '#374151';
      ctx.fillText(`${label}:`, R, y);
      ctx.font = '10.5px Arial'; ctx.fillStyle = '#111827';
      const lines = wrap(ctx, value, maxW - 130);
      lines.forEach((l, k) => ctx.fillText(l, R - 130, y + k * 14));
      y += Math.max(1, lines.length) * 14 + 4;
      breaks.push(y - 12);
    }
    y += 6;
  };

  section(DECLARATION_HEADINGS.workplace); rows(s.workplace);
  section(DECLARATION_HEADINGS.person); rows(s.person);
  section(DECLARATION_HEADINGS.statement);
  ctx.font = '11px Arial'; ctx.fillStyle = '#111827';
  for (const l of wrap(ctx, s.statement, maxW)) { ctx.fillText(l, R, y); y += 16; breaks.push(y - 12); }
  y += 8;
  section(DECLARATION_HEADINGS.topics);
  ctx.font = '10.5px Arial';
  {
    const [right, left] = topicColumns(s.topics);
    const colW = left.length ? (maxW - 20) / 2 : maxW;
    const colLines = (items: string[]) => items.map((t) => wrap(ctx, `• ${t}`, colW));
    const rl = colLines(right), ll = colLines(left);
    for (let k = 0; k < rl.length; k++) {
      const a = rl[k], b = ll[k] ?? [];
      a.forEach((l, j) => ctx.fillText(l, R, y + j * 14));
      b.forEach((l, j) => ctx.fillText(l, R - colW - 20, y + j * 14));
      y += Math.max(a.length, b.length) * 14;
      breaks.push(y - 10);
    }
  }
  y += 12;
  // Break above the signature heading's glyphs (they rise ~10pt over the baseline at y): a cut at
  // y - 6 left the top half of "על כן באתי על החתום" at the foot of page 1 (live check 2026-12-09).
  breaks.push(y - SIGNATURE_BREAK_ABOVE);

  section(DECLARATION_HEADINGS.signature);
  ctx.font = '10.5px Arial'; ctx.fillStyle = '#374151';
  ctx.fillText(`שם מלא: ${instructor.full_name}`, R, y);
  ctx.fillText(`תפקיד: ${instructor.role}`, R - 220, y); y += 16;
  ctx.fillText(`תאריך: ${formatDateIL(signedAt)} (נחתם דיגיטלית במערכת SafeDoc)`, R, y); y += 12;

  const sig = await loadImage(signatureDataUrl);
  const box = { x: MARGIN + 20, y, w: 200, h: 80 };
  const sigFit = fitInBox(sig.naturalWidth, sig.naturalHeight, box);
  ctx.drawImage(sig, sigFit.x, sigFit.y, sigFit.w, sigFit.h);
  ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(box.x, box.y + box.h + 4); ctx.lineTo(box.x + box.w, box.y + box.h + 4); ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = '#6b7280'; ctx.font = '10px Arial';
  ctx.fillText('חתימה', box.x + box.w / 2, box.y + box.h + 18);
  const contentEnd = box.y + box.h + 30;

  // Fits on one page (possibly scaled down a little, centred): owner request 2026-12-09.
  const fit = declarationFit(contentEnd);
  if (fit.onePage) {
    const page = document.createElement('canvas');
    page.width = W * SCALE; page.height = H * SCALE;
    const pc = page.getContext('2d')!;
    pc.fillStyle = '#ffffff'; pc.fillRect(0, 0, page.width, page.height);
    const dw = W * SCALE * fit.scale, dh = contentEnd * SCALE * fit.scale;
    pc.drawImage(canvas, 0, 0, W * SCALE, contentEnd * SCALE, (W * SCALE - dw) / 2, 0, dw, dh);
    return [page];
  }

  // The signature block (from "על כן באתי על החתום") stays together: no break inside it.
  const sigStart = breaks[breaks.length - 1];
  const pages = paginate(contentEnd, breaks.filter((b) => b <= sigStart), DECLARATION_PAGE.first, DECLARATION_PAGE.next);
  return pages.map(([from, to], k) => {
    const page = document.createElement('canvas');
    page.width = W * SCALE; page.height = H * SCALE;
    const pc = page.getContext('2d')!;
    pc.fillStyle = '#ffffff'; pc.fillRect(0, 0, page.width, page.height);
    const top = k === 0 ? 0 : MARGIN;
    pc.drawImage(canvas, 0, from * SCALE, W * SCALE, (to - from) * SCALE, 0, top * SCALE, W * SCALE, (to - from) * SCALE);
    if (pages.length > 1) {
      pc.scale(SCALE, SCALE);
      pc.direction = 'rtl'; pc.textAlign = 'center'; pc.font = '9px Arial'; pc.fillStyle = '#6b7280';
      pc.fillText(`עמוד ${k + 1} מתוך ${pages.length}`, W / 2, H - 16);
    }
    return page;
  });
}

export async function generateDeclarationPdf(
  company: DeclarationCompany, instructor: DeclarationInstructor, signatureDataUrl: string, signedAt = new Date(),
): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  for (const canvas of await renderDeclarationPages(company, instructor, signatureDataUrl, signedAt)) {
    const dataUrl = canvas.toDataURL('image/png');
    const png = Uint8Array.from(atob(dataUrl.slice('data:image/png;base64,'.length)), (c) => c.charCodeAt(0));
    const img = await pdf.embedPng(png);
    pdf.addPage([W, H]).drawImage(img, { x: 0, y: 0, width: W, height: H });
  }
  const bytes = await pdf.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}

/**
 * PNG data URL → Blob, decoded locally. Never pass a data URL to fetch: the site's CSP
 * (connect-src) does not allow data: URLs, so that throws "Failed to fetch" live.
 */
export function pngDataUrlToBlob(dataUrl: string): Blob {
  const prefix = 'data:image/png;base64,';
  if (!dataUrl.startsWith(prefix)) throw new Error('not a PNG data URL');
  const bytes = Uint8Array.from(atob(dataUrl.slice(prefix.length)), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: 'image/png' });
}

async function upload(blob: Blob, name: string, folder: string): Promise<string> {
  const fd = new FormData();
  fd.append('file', blob, name);
  fd.append('folder', folder);
  let res: Response;
  try {
    res = await fetch('/api/upload', { method: 'POST', body: fd });
  } catch {
    throw new Error(connectionErrorMessage());
  }
  const d = (await res.json().catch(() => ({}))) as { path?: string; error?: string };
  if (!res.ok || !d.path) throw new Error(toUserMessage(d.error, `העלאת ההצהרה נכשלה (קוד ${res.status}) — נסה שוב.`));
  return d.path;
}

/** PDF + signature → upload → record. Returns the signed instructor row. */
export async function signDeclaration(
  instructorId: string, company: DeclarationCompany, instructor: DeclarationInstructor, signatureDataUrl: string,
): Promise<BriefingInstructor> {
  let pdfBlob: Blob;
  try {
    pdfBlob = await generateDeclarationPdf(company, instructor, signatureDataUrl);
  } catch (e) {
    console.error('[declaration] PDF generation failed:', e);
    throw new Error('יצירת קובץ ההצהרה נכשלה — נסה שוב.');
  }
  let sigBlob: Blob;
  try {
    sigBlob = pngDataUrlToBlob(signatureDataUrl);
  } catch (e) {
    console.error('[declaration] signature decode failed:', e);
    throw new Error('החתימה לא נקלטה — נקה וחתום שוב.');
  }
  const [declaration_pdf_url, signature_url] = await Promise.all([
    upload(pdfBlob, 'declaration.pdf', 'briefings'),
    upload(sigBlob, 'signature.png', 'signatures'),
  ]);
  let res: Response;
  try {
    res = await fetch(`/api/briefing-instructors/${instructorId}/declaration`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ declaration_pdf_url, signature_url }),
    });
  } catch {
    throw new Error(connectionErrorMessage());
  }
  const d = (await res.json().catch(() => ({}))) as BriefingInstructor & { error?: string };
  if (!res.ok) throw new Error(toUserMessage(d.error, 'שמירת ההצהרה נכשלה — נסה שוב.'));
  return d;
}
