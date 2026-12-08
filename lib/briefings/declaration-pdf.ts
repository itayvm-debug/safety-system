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

/** The declaration sentence (paraphrasing the First Schedule). */
export function declarationStatement(topicCount: number): string {
  return `אני החתום מטה מצהיר כי יש לי ניסיון, כישורים והכשרה מתאימים לעריכת הדרכה ב${topicCount === 1 ? 'נושא המפורט' : 'נושאים המפורטים'} לעיל, ` +
    'לשם מניעת סיכונים והגנה מפניהם, כהגדרת "בעל מקצוע מתאים" בתקנה 3 לתקנות ארגון הפיקוח על העבודה ' +
    '(מסירת מידע והדרכת עובדים), התשנ"ט-1999, וכי הפרטים שמסרתי בטופס זה נכונים.';
}

/** Text lines of the declaration, in order — shared by the screen preview and the PDF. */
export function declarationSections(company: DeclarationCompany, i: DeclarationInstructor) {
  const dash = (v: string | null | undefined) => (v && v.trim()) || '—';
  const topics = instructorTopicLabels(i.topics, i.other_topics);
  return {
    workplace: [
      ['שם מקום העבודה', dash(company.name)],
      ['כתובת', dash(company.address)],
      ['ח"פ / עוסק מורשה', dash(company.registration)],
    ] as Array<[string, string]>,
    person: [
      ['שם מלא', i.full_name],
      ['מספר זהות / דרכון', i.id_number],
      ['תפקיד', i.role],
      ['ניסיון', i.experience],
      ['הכשרה', i.training],
      ['כישורים נוספים', dash(i.other_qualifications)],
      ['טלפון נייד', i.phone],
      ['דואר אלקטרוני', dash(i.email)],
    ] as Array<[string, string]>,
    topics,
    statement: declarationStatement(topics.length),
  };
}

// A4 in PDF points; drawn at 2× for print quality.
const W = 595, H = 842, SCALE = 2, MARGIN = 40;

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

export async function renderDeclarationCanvas(
  company: DeclarationCompany, instructor: DeclarationInstructor, signatureDataUrl: string, signedAt: Date,
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE; canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.direction = 'rtl'; ctx.textAlign = 'right';
  const R = W - MARGIN, maxW = W - MARGIN * 2;
  const s = declarationSections(company, instructor);
  let y = 56;

  ctx.fillStyle = '#ea580c'; ctx.fillRect(MARGIN, 30, maxW, 3);
  ctx.fillStyle = '#111827'; ctx.font = 'bold 18px Arial';
  ctx.fillText('הצהרת בעל מקצוע מתאים', R, y); y += 18;
  ctx.font = '10px Arial'; ctx.fillStyle = '#4b5563';
  for (const l of wrap(ctx, 'התוספת הראשונה (תקנה 3(א3)) לתקנות ארגון הפיקוח על העבודה (מסירת מידע והדרכת עובדים), התשנ"ט-1999', maxW)) {
    ctx.fillText(l, R, y); y += 13;
  }
  y += 10;

  const section = (title: string) => {
    ctx.font = 'bold 12px Arial'; ctx.fillStyle = '#111827'; ctx.fillText(title, R, y); y += 6;
    ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(MARGIN, y); ctx.lineTo(R, y); ctx.stroke(); y += 15;
  };
  const rows = (pairs: Array<[string, string]>) => {
    for (const [label, value] of pairs) {
      ctx.font = 'bold 10.5px Arial'; ctx.fillStyle = '#374151';
      ctx.fillText(`${label}:`, R, y);
      ctx.font = '10.5px Arial'; ctx.fillStyle = '#111827';
      const lines = wrap(ctx, value, maxW - 120);
      lines.forEach((l, k) => ctx.fillText(l, R - 120, y + k * 14));
      y += Math.max(1, lines.length) * 14 + 4;
    }
    y += 6;
  };

  section('א. פרטי מקום העבודה'); rows(s.workplace);
  section('ב. פרטי בעל המקצוע המתאים'); rows(s.person);
  section('ג. פירוט הנושאים שלגביהם נערכת ההדרכה');
  ctx.font = '10.5px Arial'; ctx.fillStyle = '#111827';
  for (const t of s.topics) { for (const l of wrap(ctx, `• ${t}`, maxW)) { ctx.fillText(l, R, y); y += 14; } }
  y += 10;
  section('ד. הצהרה');
  ctx.font = '11px Arial';
  for (const l of wrap(ctx, s.statement, maxW)) { ctx.fillText(l, R, y); y += 16; }
  y += 14;

  ctx.font = '10.5px Arial'; ctx.fillStyle = '#374151';
  ctx.fillText(`שם מלא: ${instructor.full_name}`, R, y);
  ctx.fillText(`תפקיד: ${instructor.role}`, R - 220, y); y += 16;
  ctx.fillText(`נחתם דיגיטלית במערכת SafeDoc בתאריך ${formatDateIL(signedAt)}`, R, y); y += 12;

  const sig = await loadImage(signatureDataUrl);
  const box = { x: MARGIN + 20, y: Math.min(y, H - 150), w: 200, h: 80 };
  const fit = fitInBox(sig.naturalWidth, sig.naturalHeight, box);
  ctx.drawImage(sig, fit.x, fit.y, fit.w, fit.h);
  ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(box.x, box.y + box.h + 4); ctx.lineTo(box.x + box.w, box.y + box.h + 4); ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = '#6b7280'; ctx.font = '10px Arial';
  ctx.fillText('חתימת בעל המקצוע המתאים', box.x + box.w / 2, box.y + box.h + 18);
  return canvas;
}

export async function generateDeclarationPdf(
  company: DeclarationCompany, instructor: DeclarationInstructor, signatureDataUrl: string, signedAt = new Date(),
): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const canvas = await renderDeclarationCanvas(company, instructor, signatureDataUrl, signedAt);
  const dataUrl = canvas.toDataURL('image/png');
  const png = Uint8Array.from(atob(dataUrl.slice('data:image/png;base64,'.length)), (c) => c.charCodeAt(0));
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([W, H]);
  const img = await pdf.embedPng(png);
  page.drawImage(img, { x: 0, y: 0, width: W, height: H });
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
