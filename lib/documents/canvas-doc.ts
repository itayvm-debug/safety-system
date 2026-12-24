/**
 * A4 documents drawn on canvas pages and saved as a PDF (browser only). The browser shapes every
 * script (Hebrew, Arabic, Thai, Sinhala, Nepali), which pdf-lib cannot. Used by the worker information
 * summary and the signed site checks. A block never starts where it does not fit: `ensure(height)`
 * opens a new page first.
 */
import { fitInBox } from './signature-fit';

export const PAGE_W = 595;
export const PAGE_H = 842;
const SCALE = 2;
export const PAGE_MARGIN = 36;
export const PAGE_TOP = 44;
export const PAGE_BOTTOM = PAGE_H - 34;
const FONT = 'Arial, "Noto Sans", "Noto Sans Thai", "Leelawadee UI", "Noto Sans Sinhala", "Nirmala UI", "Noto Sans Devanagari", sans-serif';

/** Words to wrap by. Thai has no spaces between words, so it needs the browser's segmenter. */
export function wrapUnits(text: string, locale = 'he'): string[] {
  if (locale === 'th' && typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    return [...new Intl.Segmenter('th', { granularity: 'word' }).segment(text)].map((s) => s.segment);
  }
  return text.split(/(?<=\s)/);
}

export function wrapText(measure: (s: string) => number, text: string, maxWidth: number, locale = 'he'): string[] {
  const lines: string[] = [];
  let line = '';
  for (const unit of wrapUnits(text, locale)) {
    if (line.trim() && measure((line + unit).trimEnd()) > maxWidth) { lines.push(line.trim()); line = unit; }
    else line += unit;
  }
  if (line.trim() || lines.length === 0) lines.push(line.trim());
  return lines;
}

export interface TextStyle { size?: number; bold?: boolean; color?: string; indent?: number; gap?: number }

export class CanvasDoc {
  readonly pages: HTMLCanvasElement[] = [];
  readonly width = PAGE_W - 2 * PAGE_MARGIN;
  y = PAGE_TOP;
  /** Content ends here; raised when a page carries a signature strip. */
  bottom = PAGE_BOTTOM;
  protected ctx!: CanvasRenderingContext2D;

  constructor(readonly rtl: boolean, readonly locale = 'he') { this.newPage(); }

  newPage(): void {
    const c = document.createElement('canvas');
    c.width = PAGE_W * SCALE; c.height = PAGE_H * SCALE;
    const ctx = c.getContext('2d')!;
    ctx.scale(SCALE, SCALE);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    ctx.fillStyle = '#ea580c'; ctx.fillRect(PAGE_MARGIN, 24, this.width, 3);
    this.ctx = ctx; this.pages.push(c); this.y = PAGE_TOP;
  }

  ensure(height: number): void { if (this.y + height > this.bottom && this.y > PAGE_TOP) this.newPage(); }
  space(h: number): void { this.y += h; }

  protected font(size: number, bold: boolean) { this.ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; }
  /** Tall scripts (Thai, Sinhala, Nepali) need more line height. */
  protected lineHeight(size: number) { return size * (['th', 'si', 'ne'].includes(this.locale) ? 1.6 : 1.4); }
  protected lines(text: string, width: number, size: number, bold: boolean): string[] {
    this.font(size, bold);
    return wrapText((s) => this.ctx.measureText(s).width, text, width, this.locale);
  }
  /** x is the distance from the reading-start edge. */
  protected draw(line: string, x: number, y: number, size: number, bold: boolean, color: string) {
    const { ctx } = this;
    this.font(size, bold);
    ctx.fillStyle = color;
    ctx.direction = this.rtl ? 'rtl' : 'ltr';
    ctx.textAlign = this.rtl ? 'right' : 'left';
    ctx.fillText(line, this.rtl ? PAGE_W - PAGE_MARGIN - x : PAGE_MARGIN + x, y);
  }
  protected rect(x: number, y: number, w: number, h: number, fill?: string, stroke?: string) {
    const left = this.rtl ? PAGE_W - PAGE_MARGIN - x - w : PAGE_MARGIN + x;
    if (fill) { this.ctx.fillStyle = fill; this.ctx.fillRect(left, y, w, h); }
    if (stroke) { this.ctx.strokeStyle = stroke; this.ctx.lineWidth = 0.8; this.ctx.strokeRect(left, y, w, h); }
  }

  text(value: string, { size = 10.5, bold = false, color = '#111827', indent = 0, gap = 3 }: TextStyle = {}): void {
    const lh = this.lineHeight(size);
    for (const l of this.lines(value, this.width - indent, size, bold)) {
      this.ensure(lh);
      this.draw(l, indent, this.y + size, size, bold, color);
      this.y += lh;
    }
    this.y += gap;
  }

  /** Section heading; `keep` = height that must fit under it on the same page. */
  heading(value: string, size = 13, keep = 60): void {
    this.ensure(this.lineHeight(size) + 8 + keep);
    this.y += 6;
    this.text(value, { size, bold: true, color: '#9a3412', gap: 4 });
  }

  bullet(value: string, mark = '•', style: TextStyle = {}): void {
    const size = style.size ?? 10.5;
    this.ensure(this.lineHeight(size));
    this.draw(mark, 4, this.y + size, size, true, style.color ?? '#ea580c');
    this.text(value, { ...style, indent: 16, gap: style.gap ?? 2 });
  }

  /** Table with a row per entry; a row is never split between pages. First column is bold. */
  table(rows: Array<readonly string[]>, columns: readonly number[], header?: readonly string[]): void {
    const size = 10, lh = this.lineHeight(size), pad = 5;
    const drawRow = (cells: readonly string[], head: boolean) => {
      const wrapped = cells.map((c, i) => this.lines(c, columns[i] * this.width - 2 * pad, size, head || i === 0));
      const h = Math.max(...wrapped.map((w) => w.length)) * lh + 2 * pad;
      if (this.y + h > this.bottom && this.y > PAGE_TOP) { this.newPage(); if (header && !head) drawRow(header, true); }
      let x = 0;
      wrapped.forEach((w, i) => {
        const cw = columns[i] * this.width;
        this.rect(x, this.y, cw, h, head ? '#ffedd5' : i === 0 ? '#fff7ed' : undefined, '#d1d5db');
        w.forEach((l, k) => this.draw(l, x + pad, this.y + pad + size + k * lh, size, head || i === 0, '#111827'));
        x += cw;
      });
      this.y += h;
    };
    if (header) { this.ensure(3 * lh + 6 * pad); drawRow(header, true); }
    for (const r of rows) drawRow(r, false);
    this.y += 6;
  }

  async signature(dataUrl: string, label: string): Promise<void> {
    this.ensure(104);
    const img = new Image();
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = rej; img.src = dataUrl; });
    const w = 200, h = 70;
    const box = { x: this.rtl ? PAGE_W - PAGE_MARGIN - w : PAGE_MARGIN, y: this.y, w, h };
    const fit = fitInBox(img.naturalWidth, img.naturalHeight, box);
    this.ctx.drawImage(img, fit.x, fit.y, fit.w, fit.h);
    this.ctx.strokeStyle = '#94a3b8'; this.ctx.beginPath();
    this.ctx.moveTo(box.x, box.y + h + 3); this.ctx.lineTo(box.x + w, box.y + h + 3); this.ctx.stroke();
    this.y += h + 6;
    this.text(label, { size: 9.5, color: '#6b7280' });
  }

  /** Page numbers of this document's own pages. */
  numberPages(label: string): void {
    this.pages.forEach((c, i) => {
      const ctx = c.getContext('2d')!;
      ctx.font = `9px ${FONT}`; ctx.fillStyle = '#6b7280'; ctx.textAlign = 'center'; ctx.direction = this.rtl ? 'rtl' : 'ltr';
      ctx.fillText(`${label} ${i + 1} / ${this.pages.length}`, PAGE_W / 2, PAGE_H - 16);
    });
  }
}

/** JPEG pages keep a long two-language summary well under the 4MB upload limit. */
export async function canvasesToPdf(pages: HTMLCanvasElement[], title: string): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  for (const c of pages) {
    const prefix = 'data:image/jpeg;base64,';
    const url = c.toDataURL('image/jpeg', 0.85);
    if (!url.startsWith(prefix)) throw new Error('canvas export failed');
    const img = await pdf.embedJpg(Uint8Array.from(atob(url.slice(prefix.length)), (ch) => ch.charCodeAt(0)));
    pdf.addPage([PAGE_W, PAGE_H]).drawImage(img, { x: 0, y: 0, width: PAGE_W, height: PAGE_H });
  }
  const bytes = await pdf.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}
