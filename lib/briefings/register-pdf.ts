/**
 * פנקס הדרכה as a PDF — browser only. Pages are drawn on canvases (the browser shapes Hebrew / RTL),
 * embedded with pdf-lib, and the instructors' signed declarations are appended after them.
 */
import { formatDateIL } from '@/lib/utils/date';
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';
import {
  briefingInstructorLabel, briefingLanguageLabel, briefingModeLabel, type RegisterData,
} from './register';

// A4 landscape in PDF points; drawn at 2× for print quality.
const W = 842, H = 595, SCALE = 2, MARGIN = 32, ROW = 17;

type Column = { label: string; width: number };

/** Table rows (strings), in column order — exported for tests. */
export function registerTables(d: RegisterData) {
  const briefings = {
    columns: [
      { label: '#', width: 28 }, { label: 'תאריך', width: 70 }, { label: 'שם העובד', width: 150 },
      { label: 'ת"ז / דרכון', width: 100 }, { label: 'שפה', width: 70 }, { label: 'אופן', width: 140 },
      { label: 'מדריך (בעל מקצוע מתאים)', width: 220 },
    ] as Column[],
    rows: d.briefings.map((b, i) => [
      String(i + 1), formatDateIL(b.briefed_at), b.worker_name, b.worker_id_number,
      briefingLanguageLabel(b.language), briefingModeLabel(b.mode), briefingInstructorLabel(b),
    ]),
  };
  const foreign = {
    columns: [
      { label: '#', width: 28 }, { label: 'תאריך', width: 66 }, { label: 'שם העובד', width: 130 },
      { label: 'דרכון', width: 90 }, { label: 'אזרחות', width: 80 }, { label: 'כניסה ראשונה', width: 76 },
      { label: 'מוסד ההדרכה', width: 180 }, { label: 'שעות', width: 40 }, { label: 'שפה', width: 88 },
    ] as Column[],
    rows: d.foreignTrainings.map((t, i) => [
      String(i + 1), formatDateIL(t.training_date), t.worker_name, t.passport, t.citizenship || '—',
      t.first_entry_date ? formatDateIL(t.first_entry_date) : '—', t.institution, String(t.hours), t.language || '—',
    ]),
  };
  const instructors = {
    columns: [
      { label: '#', width: 28 }, { label: 'שם', width: 200 }, { label: 'ת"ז / דרכון', width: 130 },
      { label: 'תפקיד', width: 220 }, { label: 'הצהרה חתומה', width: 200 },
    ] as Column[],
    rows: d.instructors.map((i, k) => [
      String(k + 1), i.full_name, i.id_number, i.role, i.declaration_pdf_url ? 'מצורפת בסוף הפנקס' : 'חסרה',
    ]),
  };
  return { briefings, foreign, instructors };
}

function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > width) t = t.slice(0, -1);
  return `${t}…`;
}

class Pages {
  canvases: HTMLCanvasElement[] = [];
  ctx!: CanvasRenderingContext2D;
  y = 0;

  constructor(private footer: string) { this.add(); }

  add() {
    const c = document.createElement('canvas');
    c.width = W * SCALE; c.height = H * SCALE;
    const ctx = c.getContext('2d')!;
    ctx.scale(SCALE, SCALE);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
    ctx.direction = 'rtl'; ctx.textAlign = 'right';
    this.canvases.push(c); this.ctx = ctx; this.y = MARGIN + 10;
  }

  ensure(space: number): boolean {
    if (this.y + space <= H - MARGIN - 14) return false;
    this.add();
    return true;
  }

  finish() {
    const n = this.canvases.length;
    this.canvases.forEach((c, k) => {
      const ctx = c.getContext('2d')!;
      ctx.font = '8.5px Arial'; ctx.fillStyle = '#6b7280'; ctx.textAlign = 'center';
      ctx.fillText(`${this.footer} · עמוד ${k + 1} מתוך ${n}`, W / 2, H - MARGIN / 2);
    });
  }
}

function heading(p: Pages, title: string, note?: string) {
  p.ensure(60);
  const { ctx } = p;
  ctx.textAlign = 'right';
  ctx.font = 'bold 13px Arial'; ctx.fillStyle = '#111827';
  ctx.fillText(title, W - MARGIN, p.y); p.y += 6;
  ctx.fillStyle = '#ea580c'; ctx.fillRect(MARGIN, p.y, W - MARGIN * 2, 1.5); p.y += 14;
  if (note) { ctx.font = '9.5px Arial'; ctx.fillStyle = '#4b5563'; ctx.fillText(note, W - MARGIN, p.y); p.y += 14; }
}

function table(p: Pages, columns: Column[], rows: string[][], empty: string) {
  const total = columns.reduce((s, c) => s + c.width, 0);
  const k = (W - MARGIN * 2) / total;
  const cols = columns.map((c) => ({ ...c, width: c.width * k }));
  const header = () => {
    const { ctx } = p;
    ctx.fillStyle = '#f3f4f6'; ctx.fillRect(MARGIN, p.y - 12, W - MARGIN * 2, ROW);
    ctx.font = 'bold 9.5px Arial'; ctx.fillStyle = '#111827'; ctx.textAlign = 'right';
    let x = W - MARGIN;
    for (const c of cols) { ctx.fillText(fit(ctx, c.label, c.width - 6), x - 3, p.y); x -= c.width; }
    p.y += ROW;
  };
  if (rows.length === 0) {
    p.ensure(ROW * 2);
    p.ctx.font = '10px Arial'; p.ctx.fillStyle = '#6b7280'; p.ctx.textAlign = 'right';
    p.ctx.fillText(empty, W - MARGIN, p.y); p.y += ROW * 1.5;
    return;
  }
  p.ensure(ROW * 3);
  header();
  rows.forEach((r, i) => {
    if (p.ensure(ROW)) header();
    const { ctx } = p;
    if (i % 2 === 1) { ctx.fillStyle = '#fafafa'; ctx.fillRect(MARGIN, p.y - 12, W - MARGIN * 2, ROW); }
    ctx.font = '9.5px Arial'; ctx.fillStyle = '#111827'; ctx.textAlign = 'right';
    let x = W - MARGIN;
    r.forEach((cell, j) => { ctx.fillText(fit(ctx, cell, cols[j].width - 6), x - 3, p.y); x -= cols[j].width; });
    ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(MARGIN, p.y + 5); ctx.lineTo(W - MARGIN, p.y + 5); ctx.stroke();
    p.y += ROW;
  });
  p.y += 12;
}

export function renderRegisterPages(d: RegisterData, generatedAt = new Date()): HTMLCanvasElement[] {
  const period = `${formatDateIL(d.from)} – ${formatDateIL(d.to)}`;
  const p = new Pages(`פנקס הדרכה · ${d.company.name} · ${period}`);
  const { ctx } = p;
  const R = W - MARGIN;

  ctx.fillStyle = '#ea580c'; ctx.fillRect(MARGIN, 24, W - MARGIN * 2, 3);
  ctx.font = 'bold 20px Arial'; ctx.fillStyle = '#111827';
  ctx.fillText('פנקס הדרכה', R, p.y + 12); p.y += 30;
  ctx.font = '10px Arial'; ctx.fillStyle = '#4b5563';
  ctx.fillText('תקנה 6 לתקנות ארגון הפיקוח על העבודה (מסירת מידע והדרכת עובדים), התשנ"ט-1999, כולל תיקון 2026 (תקנות 3(א3) ו-3א)', R, p.y); p.y += 18;
  ctx.font = '11px Arial'; ctx.fillStyle = '#111827';
  ctx.fillText(`מקום העבודה: ${d.company.name}${d.company.registration ? ` · ח"פ ${d.company.registration}` : ''}${d.company.address ? ` · ${d.company.address}` : ''}`, R, p.y); p.y += 16;
  ctx.fillText(`תקופה: ${period} · הופק ב-${formatDateIL(generatedAt)} ממערכת SafeDoc`, R, p.y); p.y += 16;
  ctx.fillText(`תדריכי בטיחות: ${d.briefings.length} · הדרכות נוספות לעובדים זרים: ${d.foreignTrainings.length} · מדריכים: ${d.instructors.length}`, R, p.y); p.y += 26;

  const t = registerTables(d);
  heading(p, 'א. תדריכי בטיחות (הדרכה שנתית)');
  table(p, t.briefings.columns, t.briefings.rows, 'לא נרשמו תדריכים בתקופה זו.');
  heading(p, 'ב. הדרכה נוספת לעובד זר (תקנה 3א — 8 שעות, הוראת שעה)');
  table(p, t.foreign.columns, t.foreign.rows, 'לא נרשמו הדרכות נוספות לעובדים זרים בתקופה זו.');
  heading(p, 'ג. בעלי מקצוע מתאימים שהעבירו את התדריכים', 'הצהרות "בעל מקצוע מתאים" החתומות (התוספת הראשונה) מצורפות בעמודים שאחרי הפנקס.');
  table(p, t.instructors.columns, t.instructors.rows, 'אין בתקופה תדריכים שנרשם בהם מדריך מוצהר.');

  p.finish();
  return p.canvases;
}

async function fetchStoredPdf(path: string): Promise<ArrayBuffer> {
  let res: Response;
  try {
    res = await fetch(`/api/signed-url?path=${encodeURIComponent(path)}`);
  } catch {
    throw new Error(connectionErrorMessage());
  }
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new Error(toUserMessage(data.error, 'לא ניתן לטעון את ההצהרה.'));
  const file = await fetch(data.url);
  if (!file.ok) throw new Error(`declaration ${file.status}`);
  return file.arrayBuffer();
}

/** The full register PDF. `missing` = instructors whose declaration could not be attached. */
export async function generateRegisterPdf(d: RegisterData): Promise<{ blob: Blob; missing: string[] }> {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  for (const canvas of renderRegisterPages(d)) {
    const dataUrl = canvas.toDataURL('image/png');
    const png = Uint8Array.from(atob(dataUrl.slice('data:image/png;base64,'.length)), (c) => c.charCodeAt(0));
    const img = await pdf.embedPng(png);
    pdf.addPage([W, H]).drawImage(img, { x: 0, y: 0, width: W, height: H });
  }
  const missing: string[] = [];
  for (const i of d.instructors) {
    if (!i.declaration_pdf_url) { missing.push(i.full_name); continue; }
    try {
      const src = await PDFDocument.load(await fetchStoredPdf(i.declaration_pdf_url));
      const pages = await pdf.copyPages(src, src.getPageIndices());
      pages.forEach((pg) => pdf.addPage(pg));
    } catch (e) {
      console.error('[register] declaration not attached:', e);
      missing.push(i.full_name);
    }
  }
  const bytes = await pdf.save();
  return { blob: new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }), missing };
}
