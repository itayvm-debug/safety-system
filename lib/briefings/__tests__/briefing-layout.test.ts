/**
 * Owner request 2026-12-15: the briefing documents were 540×960 (printed oddly), with one footer
 * block on the last page. Now: A4, a signature box on every page that the worker's signature fills,
 * and a details table (name, ID, date, validity, instructor, signature) on the last page.
 * Geometry: lib/briefings/briefing-layout.json, shared by the generator (scripts/briefing-docs/build.py),
 * the app (system-briefing.ts) and the blank-box check (scripts/check-briefing-signature-zone.py).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { PDFDocument, PDFName, PDFDict } from 'pdf-lib';
import zones from '@/lib/briefings/signature-zone-check.json';
import {
  BRIEFING_LAYOUT, briefingBoxes, briefingDetailValues, hasBriefingLayout, stampBriefingLayout, toPdfRect,
} from '@/lib/briefings/system-briefing';
import { BRIEFING_LANGUAGE_LABELS, type BriefingLanguage } from '@/types';

const ROOT = join(__dirname, '..', '..', '..');
const BASE = join(ROOT, 'public', 'briefing-templates');
const checks = zones as unknown as Record<string, {
  bytes: number; layout: boolean; pageSize: number[]; pages: number; pageSignatureNonWhite: number[]; detailsNonWhite: number;
}>;
const LANGS = Object.keys(BRIEFING_LANGUAGE_LABELS) as BriefingLanguage[];
const PNG_1PX = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

function pdfs(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? pdfs(p) : f.endsWith('.pdf') ? [p] : [];
  });
}
const templates = pdfs(BASE).map((f) => [relative(BASE, f).split(sep).join('/'), f] as const);

describe('briefing templates: A4, signature box on every page, details table', () => {
  it('every language of both template sets is there', () => {
    for (const lang of LANGS) {
      expect(templates.map(([k]) => k)).toContain(`${lang}.pdf`);
      expect(templates.map(([k]) => k)).toContain(`overrides/natan-valdman/${lang}.pdf`);
    }
  });

  it.each(templates)('%s: A4, marked, boxes blank (checked and unchanged since)', (key, file) => {
    const c = checks[key];
    expect(c, 'run: python -I scripts/check-briefing-signature-zone.py').toBeDefined();
    expect(c.bytes, 'template changed — rerun the check script').toBe(statSync(file).size);
    expect(c.layout).toBe(true);
    expect(c.pageSize).toEqual([595, 842]);
    expect(c.pageSignatureNonWhite).toHaveLength(c.pages - 1); // the last page is signed in the table
    expect(c.pageSignatureNonWhite.every((n) => n === 0)).toBe(true);
    expect(c.detailsNonWhite).toBe(0);
  });

  it('the app recognises the marker the generator writes', async () => {
    const doc = await PDFDocument.load(readFileSync(join(BASE, 'hebrew.pdf')));
    expect(hasBriefingLayout(doc.getKeywords())).toBe(true);
    expect(hasBriefingLayout(undefined)).toBe(false);
    expect(hasBriefingLayout('something-else')).toBe(false);
  });
});

describe('layout geometry', () => {
  const L = BRIEFING_LAYOUT;
  it('the page signature box is inside the strip, below the content, on both sides', () => {
    for (const dir of ['rtl', 'ltr'] as const) {
      const b = L.pageSignature[dir];
      expect(b.top).toBeGreaterThan(L.strip.top);
      expect(b.top + b.h).toBeLessThan(L.strip.bottom);
      expect(b.x).toBeGreaterThanOrEqual(L.margin);
      expect(b.x + b.w).toBeLessThanOrEqual(L.page.width - L.margin);
    }
    expect(L.strip.top).toBeGreaterThan(L.contentBottom);
  });

  it('details rows follow each other and end at the content bottom; value column beside the labels', () => {
    let top = L.details.top + L.details.titleHeight;
    for (const f of L.details.fields) {
      expect(f.top).toBe(top);
      top += f.h;
    }
    expect(top).toBe(L.contentBottom);
    const width = L.page.width - 2 * L.margin;
    for (const dir of ['rtl', 'ltr'] as const) {
      expect(L.details.value[dir].w + L.details.labelWidth).toBeCloseTo(width, 2);
    }
    expect(L.details.value.rtl.x).toBe(L.margin); // RTL: labels on the right
    expect(L.details.value.ltr.x).toBe(L.margin + L.details.labelWidth);
  });

  it('Hebrew and Arabic fill the left column, the other languages the right one', () => {
    expect(briefingBoxes('hebrew').details.name.x).toBeLessThan(200);
    expect(briefingBoxes('arabic').pageSignature.x).toBeLessThan(200);
    for (const lang of ['english', 'russian', 'thai', 'sinhala', 'nepali'] as const) {
      expect(briefingBoxes(lang).details.name.x).toBeGreaterThan(200);
      expect(briefingBoxes(lang).pageSignature.x).toBeGreaterThan(300);
    }
  });

  it('layout box → pdf-lib rectangle', () => {
    expect(toPdfRect({ x: 10, top: 100, w: 50, h: 20 }, 842)).toEqual({ x: 10, y: 722, width: 50, height: 20 });
  });

  it('detail values: never the text "null", dates as dd.mm.yyyy, validity by the calendar rule', () => {
    const v = briefingDetailValues({ id: 'w', full_name: 'ישראל ישראלי', id_number: null as unknown as string }, 'מדריך', '2028-02-29');
    expect(v).toEqual({ name: 'ישראל ישראלי', id: '—', date: '29.02.2028', expiry: '28.02.2029', instructor: 'מדריך' });
  });
});

describe('stampBriefingLayout', () => {
  async function imageCount(doc: PDFDocument) {
    return doc.getPages().map((p) => {
      const res = p.node.Resources();
      const xo = res?.lookupMaybe(PDFName.of('XObject'), PDFDict);
      return xo ? xo.keys().length : 0;
    });
  }

  it.each(['hebrew', 'english', 'sinhala'] as const)('%s: the signature on every page, on the last only in the table', async (lang) => {
    const doc = await PDFDocument.load(readFileSync(join(BASE, `${lang}.pdf`)));
    const before = await imageCount(doc);
    await stampBriefingLayout(doc, {
      language: lang,
      signaturePng: PNG_1PX,
      signatureSize: { w: 300, h: 100 },
      valuePngs: { name: PNG_1PX, id: PNG_1PX, date: PNG_1PX, expiry: PNG_1PX, instructor: PNG_1PX },
    });
    const reloaded = await PDFDocument.load(await doc.save());
    const after = await imageCount(reloaded);
    const added = after.map((n, i) => n - before[i]);
    expect(added.length).toBeGreaterThan(1);
    expect(added.slice(0, -1).every((n) => n === 1)).toBe(true); // the signature image on each page
    expect(added.at(-1)).toBe(6); // last page: the signature once, in the table (2026-12-16) + 5 values
  });

  it('no signature → only the details', async () => {
    const doc = await PDFDocument.load(readFileSync(join(BASE, 'thai.pdf')));
    const before = await imageCount(doc);
    await stampBriefingLayout(doc, {
      language: 'thai', signaturePng: null, signatureSize: { w: 1, h: 1 }, valuePngs: { name: PNG_1PX },
    });
    const after = await imageCount(await PDFDocument.load(await doc.save()));
    expect(after.map((n, i) => n - before[i])).toEqual([...before.slice(0, -1).map(() => 0), 1]);
  });
});
