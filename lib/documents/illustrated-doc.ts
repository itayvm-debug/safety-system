/**
 * Illustrated A4 document (browser only). Text is drawn on canvas pages like CanvasDoc; pictures are
 * placed in the PDF itself, once each, however many pages show them — so a two-language document with
 * over a hundred pictures stays under the upload limit. A finished page is turned into a JPEG at once
 * and its canvas is released (phones have little canvas memory).
 */
import { CanvasDoc, PAGE_H, PAGE_MARGIN, PAGE_W } from './canvas-doc';
import { parseIndexedPng } from './indexed-png';
import { fitInBox } from './signature-fit';

/** Page text versions, best first; the first that keeps the file under MAX_PDF_BYTES is used. */
const QUALITIES = [{ jpeg: 0.82, scale: 1 }, { jpeg: 0.6, scale: 1 }, { jpeg: 0.55, scale: 0.75 }] as const;
/** Under the 4MB upload limit, with room for the PDF's own structure. */
export const MAX_PDF_BYTES = 3.6 * 1024 * 1024;

/** The page number is below the strip. */
const STRIP_TOP = 768, STRIP_BOTTOM = 810;

interface Placed { page: number; name: string; x: number; y: number; w: number; h: number }
export interface FinishedDoc { pages: string[][]; pictures: Placed[] }
export interface BlockStyle { size?: number; bold?: boolean; color?: string; align?: 'start' | 'center' }

export class IllustratedDoc extends CanvasDoc {
  private sealed: string[][] = [];
  private pictures: Placed[] = [];
  private strip: { text: string; signature: HTMLImageElement | null } | null = null;

  /**
   * Every page but the last ends with "I have read this page" and the worker's signature (an empty box
   * without one), like the general briefing; the last page is signed in its details table.
   */
  signPages(text: string, signature: HTMLImageElement | null): void {
    this.strip = { text, signature };
    this.bottom = STRIP_TOP - 6;
  }

  /** Closes the current page. (The base constructor calls this before `sealed` exists.) */
  newPage(): void {
    if (this.sealed) { if (this.strip) this.drawStrip(this.strip); this.seal(); }
    super.newPage();
  }

  private seal(): void {
    const c = this.pages[this.pages.length - 1];
    this.sealed.push(QUALITIES.map((q) => toJpeg(c, q.jpeg, q.scale)));
    c.width = 0; c.height = 0;
  }

  private drawStrip({ text, signature }: NonNullable<IllustratedDoc['strip']>): void {
    const boxW = 190, h = STRIP_BOTTOM - STRIP_TOP;
    this.panel(0, STRIP_TOP, this.width, h, '#f8fafc', '#94a3b8', 4);
    const textW = this.width - boxW - 22;
    const style = { size: 9, bold: true };
    this.block(text, 10, STRIP_TOP + (h - this.measure(text, textW, style)) / 2, textW, style);
    const x = this.width - boxW - 4;
    this.panel(x, STRIP_TOP + 4, boxW, h - 8, '#ffffff', '#cbd5e1', 3);
    if (signature) this.image(signature, x + 4, STRIP_TOP + 5, boxW - 8, h - 10);
  }

  /** An image fitted into a box, keeping its proportions. */
  image(img: HTMLImageElement, x: number, y: number, w: number, h: number): void {
    const fit = fitInBox(img.naturalWidth, img.naturalHeight, { x: this.physical(x, w), y, w, h });
    this.ctx.drawImage(img, fit.x, fit.y, fit.w, fit.h);
  }

  finish(): FinishedDoc { this.seal(); return { pages: this.sealed, pictures: this.pictures }; }

  get left(): number { return this.bottom - this.y; }

  measure(text: string, width: number, { size = 10, bold = false }: BlockStyle = {}): number {
    return this.lines(text, width, size, bold).length * this.lineHeight(size);
  }

  /** Text in a box; x is the distance from the reading-start margin. Returns its height. */
  block(text: string, x: number, y: number, width: number, { size = 10, bold = false, color = '#111827', align = 'start' }: BlockStyle = {}): number {
    const lh = this.lineHeight(size);
    const lines = this.lines(text, width, size, bold);
    lines.forEach((l, i) => {
      const offset = align === 'center' ? (width - this.ctx.measureText(l).width) / 2 : 0;
      this.draw(l, x + offset, y + size * 0.9 + (lh - size) / 2 + i * lh, size, bold, color);
    });
    return lines.length * lh;
  }

  panel(x: number, y: number, w: number, h: number, fill?: string, stroke?: string, radius = 6): void {
    const { ctx } = this;
    const left = this.physical(x, w);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(left, y, w, h, radius); else ctx.rect(left, y, w, h); // Safari < 16
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  }

  picture(name: string, x: number, y: number, w: number, h: number): void {
    this.pictures.push({ page: this.pages.length - 1, name, x: this.physical(x, w), y, w, h });
  }

  protected physical(x: number, w: number): number {
    return this.rtl ? PAGE_W - PAGE_MARGIN - x - w : PAGE_MARGIN + x;
  }
}

export async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = rej; img.src = src; });
  return img;
}

const JPEG = 'data:image/jpeg;base64,';
function toJpeg(page: HTMLCanvasElement, quality: number, scale: number): string {
  if (scale === 1) return page.toDataURL('image/jpeg', quality);
  const small = document.createElement('canvas');
  small.width = Math.round(page.width * scale); small.height = Math.round(page.height * scale);
  const ctx = small.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(page, 0, 0, small.width, small.height);
  const url = small.toDataURL('image/jpeg', quality);
  small.width = 0; small.height = 0;
  return url;
}
const jpegSize = (url: string) => (url.length - JPEG.length) * 0.75;
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

/** The index of the page quality to use: the best one that fits, otherwise the smallest. */
export function chooseQuality(totals: readonly number[], room: number): number {
  const i = totals.findIndex((t) => t <= room);
  return i === -1 ? totals.length - 1 : i;
}

/** One PDF from one or more documents (the worker's language, then the Hebrew copy); each has its own page numbers. */
export async function illustratedPdf(
  docs: FinishedDoc[], title: string, loadPicture: (name: string) => Promise<Uint8Array>,
): Promise<Blob> {
  const lib = await import('pdf-lib');
  const pdf = await lib.PDFDocument.create();
  pdf.setTitle(title);
  const font = await pdf.embedFont(lib.StandardFonts.Helvetica);

  const names = [...new Set(docs.flatMap((d) => d.pictures.map((p) => p.name)))];
  const files = await Promise.all(names.map(loadPicture));
  const refs = new Map(names.map((name, i) => {
    const png = parseIndexedPng(files[i]);
    const dict = pdf.context.obj({
      Type: 'XObject', Subtype: 'Image', Width: png.width, Height: png.height, BitsPerComponent: png.bits,
      ColorSpace: ['Indexed', 'DeviceRGB', png.palette.length / 3 - 1, lib.PDFHexString.of(hex(png.palette))],
      Filter: 'FlateDecode', DecodeParms: { Predictor: 15, Colors: 1, BitsPerComponent: png.bits, Columns: png.width },
      Length: png.data.length,
    });
    return [name, pdf.context.register(lib.PDFRawStream.of(dict, png.data))] as const;
  }));

  const room = MAX_PDF_BYTES - files.reduce((n, f) => n + f.length, 0);
  const all = docs.flatMap((d) => d.pages);
  const q = chooseQuality(QUALITIES.map((_, i) => all.reduce((n, p) => n + jpegSize(p[i]), 0)), room);

  for (const d of docs) {
    for (const [i, versions] of d.pages.entries()) {
      if (!versions[q].startsWith(JPEG)) throw new Error('canvas export failed');
      const page = pdf.addPage([PAGE_W, PAGE_H]);
      const jpeg = Uint8Array.from(atob(versions[q].slice(JPEG.length)), (ch) => ch.charCodeAt(0));
      page.drawImage(await pdf.embedJpg(jpeg), { x: 0, y: 0, width: PAGE_W, height: PAGE_H });
      for (const p of d.pictures.filter((x) => x.page === i)) {
        const key = lib.PDFName.of(`P-${p.name}`);
        page.node.setXObject(key, refs.get(p.name)!);
        page.pushOperators(
          lib.pushGraphicsState(), lib.concatTransformationMatrix(p.w, 0, 0, p.h, p.x, PAGE_H - p.y - p.h),
          lib.drawObject(key), lib.popGraphicsState(),
        );
      }
      const label = `${i + 1} / ${d.pages.length}`;
      page.drawText(label, { x: (PAGE_W - font.widthOfTextAtSize(label, 9)) / 2, y: 13, size: 9, font, color: lib.rgb(0.42, 0.45, 0.5) });
    }
  }
  const bytes = await pdf.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}
