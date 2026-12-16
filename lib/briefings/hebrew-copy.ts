/**
 * Hebrew copy of the briefing (regulation 7(b) as amended 16.10.2026: the written summary is given in
 * Hebrew and in another language the worker understands; owner decision 2026-12-16). A briefing
 * signed in another language gets the Hebrew text appended as extra pages of the same PDF. The worker
 * signs only the pages in his language; his declaration says he also received the Hebrew text.
 *
 * The copy is built with the templates (scripts/briefing-docs/build.py) and lives next to them:
 *   /briefing-templates/<path>/<language>.pdf  →  /briefing-copies/<path>/hebrew.pdf
 */
import type { PDFDocument as PDFDocumentType } from 'pdf-lib';

export const HEBREW_COPY_MARKER = 'safedoc-briefing-hebrew-copy-v1';
const TEMPLATES = '/briefing-templates/';
const COPIES = '/briefing-copies/';

/** Hebrew copy for a template: same folder under /briefing-copies/, else the SafeDoc default. */
export function hebrewCopyUrl(templateUrl: string): string {
  if (!templateUrl.startsWith(TEMPLATES)) return `${COPIES}hebrew.pdf`;
  const rest = templateUrl.slice(TEMPLATES.length);
  const folder = rest.includes('/') ? rest.slice(0, rest.lastIndexOf('/') + 1) : '';
  return `${COPIES}${folder}hebrew.pdf`;
}

/** Appends the Hebrew copy's pages. Throws a Hebrew message — the briefing is not saved without it. */
export async function appendHebrewCopy(pdfDoc: PDFDocumentType, templateUrl: string): Promise<number> {
  const { PDFDocument } = await import('pdf-lib');
  const url = hebrewCopyUrl(templateUrl);
  let res: Response;
  try {
    res = await fetch(url, { cache: 'no-store' });
  } catch (err) {
    console.error('[briefing] hebrew copy fetch failed:', err);
    throw new Error('לא ניתן לטעון את העותק העברי של התדריך — בדוק את החיבור ונסה שוב.');
  }
  if (!res.ok) {
    console.error('[briefing] hebrew copy missing:', url, res.status);
    throw new Error('העותק העברי של התדריך לא נמצא — פנה למנהל המערכת.');
  }
  const copy = await PDFDocument.load(await res.arrayBuffer());
  if (copy.getKeywords() !== HEBREW_COPY_MARKER) {
    console.error('[briefing] hebrew copy without marker:', url, copy.getKeywords());
    throw new Error('העותק העברי של התדריך אינו תקין — פנה למנהל המערכת.');
  }
  const pages = await pdfDoc.copyPages(copy, copy.getPageIndices());
  for (const page of pages) pdfDoc.addPage(page);
  return pages.length;
}
