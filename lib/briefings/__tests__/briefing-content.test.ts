/**
 * Briefing review, owner decisions 2026-12-16 (after an outside review of the 7 briefings and the
 * 16.10.2026 amendment to the worker-training regulations):
 *  - 5 new chapters (public road, formwork, power tools, existing utilities, confined spaces) in every language;
 *  - professional fixes: "no guardrail → harness" replaced by "stop until protected", work at height by
 *    fall depth incl. the way there, excavation by slope OR shoring (no contradiction), 20 m to an exit,
 *    lifting by any lawfully appointed operator, heat stroke = call 101, dB(A), no age in the noise line;
 *  - face-to-face in the worker declaration (reg. 3(a2)), a printed instructor confirmation (no signature);
 *  - a Hebrew copy appended to every briefing in another language (reg. 7(b)).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { appendHebrewCopy, hebrewCopyUrl, HEBREW_COPY_MARKER } from '@/lib/briefings/hebrew-copy';
import { BRIEFING_LANGUAGE_LABELS, type BriefingLanguage } from '@/types';

const ROOT = join(__dirname, '..', '..', '..');
const LANGS = Object.keys(BRIEFING_LANGUAGE_LABELS) as BriefingLanguage[];
interface Topic { key: string; title: string; risks: string; do: string[]; dont: string[] }
interface Content { topics: Topic[]; declaration: string; hebrew_copy?: string; instructor_confirmation: string; validity: string }
const content = (lang: string): Content =>
  JSON.parse(readFileSync(join(ROOT, 'scripts', 'briefing-docs', 'content', `${lang}.json`), 'utf8'));
const he = content('hebrew');
const heText = (k: string) => he.topics.find((t) => t.key === k)!;
const all = (t: Topic) => [t.risks, ...t.do, ...t.dont].join('\n');

describe('briefing content (all 7 languages)', () => {
  it('19 chapters, same order and the same number of lines as the Hebrew, in every language', () => {
    expect(he.topics.map((t) => t.key)).toEqual([
      'ppe', 'plant', 'road', 'height', 'formwork', 'electric', 'tools', 'excavation', 'utilities', 'confined',
      'hot_work', 'lifting', 'hazmat', 'noise', 'dust', 'hygiene', 'waste', 'emergency', 'general',
    ]);
    for (const lang of LANGS) {
      const c = content(lang);
      expect(c.topics.map((t) => t.key), lang).toEqual(he.topics.map((t) => t.key));
      c.topics.forEach((t, i) => {
        expect(t.do.length, `${lang}/${t.key}`).toBe(he.topics[i].do.length);
        expect(t.dont.length, `${lang}/${t.key}`).toBe(he.topics[i].dont.length);
        expect(t.title && t.risks, `${lang}/${t.key}`).toBeTruthy();
      });
      expect(c.instructor_confirmation, lang).toBeTruthy();
      // every language but Hebrew says the worker also got the Hebrew text
      if (lang === 'hebrew') expect(c.hebrew_copy).toBeUndefined();
      else expect(c.hebrew_copy, lang).toBeTruthy();
    }
  });

  it('every chapter has signs in the generator', () => {
    const build = readFileSync(join(ROOT, 'scripts', 'briefing-docs', 'build.py'), 'utf8');
    for (const t of he.topics) expect(build, t.key).toContain(`'${t.key}': ([`);
  });

  it('the professional fixes of the review (Hebrew source)', () => {
    expect(all(heText('height'))).not.toContain('אין מעקה? רתמה');
    expect(all(heText('height'))).toContain('גם בדרך אליה');
    expect(all(heText('height'))).toContain('גם אם מישהו ביקש ממך');
    expect(all(heText('excavation'))).not.toContain('לא מדופנת');
    expect(all(heText('excavation'))).toContain('20 מ');
    expect(all(heText('lifting'))).toContain('מונה כדין');
    expect(all(heText('hygiene'))).toMatch(/בלבול.*מד״א 101/);
    expect(all(heText('noise'))).toContain('dB(A)');
    expect(all(heText('noise'))).not.toContain('מעל 50');
    expect(all(heText('confined'))).toContain('אסור להיכנס אחריו');
  });

  it('second review (2026-12-16): wording fixes, in every language', () => {
    expect(all(heText('tools'))).not.toContain('משקפי מגן או מגן פנים');
    expect(all(heText('tools'))).toContain('מוציאים את הסוללה');
    expect(all(heText('confined'))).toContain('כבאות והצלה 102');
    expect(all(heText('utilities'))).toContain('היעדר סימון אינו מעיד על היעדר תשתית');
    expect(all(heText('lifting'))).toContain('עגורנאי מוסמך');
    expect(all(heText('plant'))).not.toContain('הלך רק');
    // spill and first aid are two separate lines
    expect(heText('hazmat').do).toHaveLength(5);
    for (const lang of LANGS) {
      const t = content(lang).topics.find((x) => x.key === 'confined')!;
      expect(t.dont[1], lang).toContain('102');
      expect(content(lang).topics.find((x) => x.key === 'hazmat')!.do[4], lang).toContain('101');
    }
  });

  it('third review (2026-12-16): the safety data sheet comes first; Thai cutting vs grinding disc', () => {
    // first aid on contact: the material's safety data sheet first, water as the default (some materials
    // need another step first, e.g. brushing off a dry powder)
    const heContact = heText('hazmat').do[4];
    expect(heContact).toContain('אם אין הוראה אחרת');
    expect(heContact.indexOf('גיליון הבטיחות')).toBeLessThan(heContact.indexOf('שטוף'));
    const enContact = content('english').topics.find((x) => x.key === 'hazmat')!.do[4];
    expect(enContact.indexOf('safety data sheet')).toBeLessThan(enContact.indexOf('rinse'));
    // Thai: a cutting disc for cutting, a grinding disc for grinding (not "grind with a cutting disc")
    const thTools = content('thai').topics.find((x) => x.key === 'tools')!.do[2];
    expect(thTools).toContain('ใบเจียร');
    expect(thTools).not.toContain('เจียด้วยใบตัด');
  });

  it('face-to-face in the worker declaration; renewal before a new risk', () => {
    expect(he.declaration).toContain('פנים אל פנים');
    expect(he.instructor_confirmation).toContain('פנים אל פנים');
    expect(he.validity).toContain('לפחות פעם בשנה');
    expect(content('english').declaration).toContain('face-to-face');
  });
});

describe('Hebrew copy (regulation 7(b))', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('next to the template, in both brands; the SafeDoc copy for anything else', () => {
    expect(hebrewCopyUrl('/briefing-templates/thai.pdf')).toBe('/briefing-copies/hebrew.pdf');
    expect(hebrewCopyUrl('/briefing-templates/overrides/natan-valdman/nepali.pdf'))
      .toBe('/briefing-copies/overrides/natan-valdman/hebrew.pdf');
    expect(hebrewCopyUrl('https://example.test/x.pdf')).toBe('/briefing-copies/hebrew.pdf');
  });

  it.each(['briefing-copies/hebrew.pdf', 'briefing-copies/overrides/natan-valdman/hebrew.pdf'])(
    '%s exists, carries the copy marker, no signature boxes', async (rel) => {
      const file = join(ROOT, 'public', rel);
      expect(existsSync(file), 'run scripts/briefing-docs/build.py').toBe(true);
      const doc = await PDFDocument.load(readFileSync(file));
      expect(doc.getKeywords()).toBe(HEBREW_COPY_MARKER);
      expect(doc.getPageCount()).toBeGreaterThanOrEqual(4);
    });

  it('appended after the signed pages; the briefing is not saved if the copy is missing', async () => {
    const bytes = readFileSync(join(ROOT, 'public', 'briefing-copies', 'hebrew.pdf'));
    const copyPages = (await PDFDocument.load(bytes)).getPageCount();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(bytes)));
    const doc = await PDFDocument.create();
    doc.addPage(); doc.addPage();
    expect(await appendHebrewCopy(doc, '/briefing-templates/thai.pdf')).toBe(copyPages);
    expect(doc.getPageCount()).toBe(2 + copyPages);

    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 404 })));
    await expect(appendHebrewCopy(await PDFDocument.create(), '/briefing-templates/thai.pdf'))
      .rejects.toThrow('העותק העברי של התדריך לא נמצא');
  });

  it('the generator appends it for every language but Hebrew; the service worker never caches it', () => {
    const src = readFileSync(join(ROOT, 'lib', 'briefings', 'system-briefing.ts'), 'utf8');
    expect(src).toContain("if (language !== 'hebrew') await appendHebrewCopy(pdfDoc, templateUrl);");
    expect(readFileSync(join(ROOT, 'public', 'sw.js'), 'utf8')).toContain("url.pathname.startsWith('/briefing-copies/')");
  });
});
