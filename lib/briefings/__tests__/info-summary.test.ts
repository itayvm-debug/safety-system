/** תמצית מידע לעובד: content parity in 7 languages, the ליקוי rule, and occupations parsing. */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import type { WorkerInfoSummary, WorkerWithDocuments } from '@/types';
import { BRIEFING_LANGUAGE_LABELS, type BriefingLanguage } from '@/types';
import { OCCUPATIONS, parseOccupations, PROFESSION_TO_OCCUPATION, TOPIC_LINES } from '@/lib/briefings/info-summary/catalog';
import { buildSummaryModel, pictureUrl, type BriefingContent, type SummaryContent } from '@/lib/briefings/info-summary/content';
import { getInfoSummaryState, suggestedOccupations } from '@/lib/compliance/info-summary';
import { PROFESSIONS } from '@/lib/compliance/occupational-health';
import { buildWorkerIssues } from '@/lib/documents/issues';
import { getWorkerStatus } from '@/lib/documents/status';
import { needsInfoSummary } from '@/lib/briefings/group';
import { wrapText } from '@/lib/documents/canvas-doc';
import { parseIndexedPng } from '@/lib/documents/indexed-png';
import { chooseQuality } from '@/lib/documents/illustrated-doc';

const LANGS = Object.keys(BRIEFING_LANGUAGE_LABELS) as BriefingLanguage[];
const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const content = (l: string) => json(`lib/briefings/info-summary/${l}.json`) as SummaryContent;
const briefing = (l: string) => json(`scripts/briefing-docs/content/${l}.json`) as BriefingContent;
const shape = (c: SummaryContent) => ({
  ui: Object.keys(c.ui), ppe: Object.keys(c.ppe), trades: Object.entries(c.trades).map(([k, t]) => [k, t.r.length]),
  checks: Object.keys(c.checks), duties: c.duties.length, rights: c.rights.length,
});

describe('content', () => {
  it.each(LANGS)('%s: every occupation, chapter and line exists', (l) => {
    const c = content(l);
    expect(shape(c)).toEqual(shape(content('hebrew')));
    expect(Object.keys(c.trades).sort()).toEqual(OCCUPATIONS.map((o) => o.code).sort());
    const m = buildSummaryModel(l, c, briefing(l), OCCUPATIONS.map((o) => o.code));
    for (const t of m.trades) {
      expect(t.title && t.rows.length === 4 && t.checks.length === 4).toBe(true);
      const texts = [...t.rows.flatMap((r) => [r.hazard, r.control, r.scene]), ...t.checks, ...t.ppe.map((p) => p.label)];
      expect(texts.every((x) => typeof x === 'string' && x.length > 2), t.code).toBe(true);
    }
    for (const t of m.topics) expect([t.title, t.risks, ...t.do, ...t.dont].every((x) => typeof x === 'string' && x)).toBe(true);
    expect(m.topics.map((t) => t.key).sort()).toEqual(Object.keys(TOPIC_LINES).sort());
  });

  it.each(LANGS)('%s: infrastructure workers are warned about the sewer manhole as a confined space', (l) => {
    const m = buildSummaryModel(l, content(l), briefing(l), ['pipelayer']);
    const row = m.trades[0].rows.find((r) => r.scene === 'sewer_entry')!;
    expect(row.control.length).toBeGreaterThan(100);
    if (l === 'hebrew') {
      expect(row.hazard).toContain('מקום מוקף, שוחת ביוב');
      for (const t of ['אישור כניסה', 'בדיקת אוויר', 'אוורור', 'מדידת גזים', 'חבל', 'אדם בחוץ']) expect(row.control).toContain(t);
    }
    expect(m.trades[0].ppe.map((p) => p.key)).toEqual(expect.arrayContaining(['gas_meter', 'rescue']));
    // The chapter: rescue equipment at the opening, and never going in after a collapsed worker
    const chapter = m.topics.find((t) => t.key === 'confined')!;
    expect([chapter.do.length, chapter.dont.length]).toEqual([3, 2]);
  });

  it('only the chosen occupations appear, and a shared chapter appears once', () => {
    const m = buildSummaryModel('hebrew', content('hebrew'), briefing('hebrew'), ['tiler', 'earthworks', 'concrete_cutting']);
    expect(m.trades.map((t) => t.code)).toEqual(['tiler', 'earthworks', 'concrete_cutting']);
    expect(new Set(m.topics.map((t) => t.key)).size).toBe(m.topics.length);
  });

  it('every risk, chapter, job and protective item has its picture, and no picture is left over', () => {
    const m = buildSummaryModel('hebrew', content('hebrew'), briefing('hebrew'), OCCUPATIONS.map((o) => o.code));
    const names = new Set([
      ...m.trades.flatMap((t) => [`hero-${t.code}`, ...t.ppe.map((p) => `ppe-${p.key}`), ...t.rows.flatMap((r) => [`${r.scene}-bad`, `${r.scene}-good`])]),
      ...m.topics.flatMap((t) => [`${t.scene}-bad`, `${t.scene}-good`]),
    ]);
    for (const n of names) expect(existsSync(`public${pictureUrl(n)}`), n).toBe(true);
    expect(readdirSync('public/info-summary').map((f) => f.replace('.png', '')).filter((f) => !names.has(f))).toEqual([]);
  });

  it('every picture can be placed in the PDF as it is', () => {
    for (const f of readdirSync('public/info-summary')) {
      const png = parseIndexedPng(new Uint8Array(readFileSync(`public/info-summary/${f}`)));
      const rows = inflateSync(png.data);
      expect(rows.length, f).toBe(png.height * (1 + Math.ceil((png.width * png.bits) / 8)));
      expect(png.palette.length % 3).toBe(0);
    }
  });

  it('a long document gets smaller page images instead of failing the upload limit', () => {
    expect(chooseQuality([5, 4, 3], 10)).toBe(0);
    expect(chooseQuality([5, 4, 3], 4)).toBe(1);
    expect(chooseQuality([5, 4, 3], 1)).toBe(2);
  });

  it('every profession in the worker card maps to an occupation', () => {
    for (const p of PROFESSIONS) expect(OCCUPATIONS.map((o) => o.code), JSON.stringify(p)).toContain(PROFESSION_TO_OCCUPATION[p.value]);
  });
});

describe('parseOccupations', () => {
  it('known codes only, unique, in catalogue order', () => {
    expect(parseOccupations(['tiler', 'labourer', 'tiler'])).toEqual(['labourer', 'tiler']);
    for (const bad of [[], ['x'], ['tiler', 5], 'tiler', null, OCCUPATIONS.map((o) => o.code)]) expect(parseOccupations(bad)).toBeNull();
  });
});

describe('ליקוי', () => {
  const s = (over: Partial<WorkerInfoSummary> = {}): WorkerInfoSummary => ({
    id: 's', company_id: 'c', worker_id: 'w', briefing_id: null, mode: 'system', occupations: ['tiler'], language: 'hebrew',
    instructor_id: 'i', conducted_by: null, file_url: 'briefings/s.pdf', given_at: '2026-12-01', created_at: '2026-12-01T08:00:00Z', ...over,
  });
  it('no summary (or not loaded) → missing, in the status and in the issues', () => {
    expect(getInfoSummaryState({}).status).toBe('missing');
    const w = { id: 'w', full_name: 'x', documents: [], safety_briefings: [], height_restrictions: [], lifting_machine_appointments: [], is_active: true } as unknown as WorkerWithDocuments;
    expect(getWorkerStatus(w)).toBe('missing');
    expect(buildWorkerIssues(w).find((i) => i.id === 'worker-w-info-summary')?.problem).toBe('תמצית מידע לעובד');
    expect(buildWorkerIssues({ ...w, worker_info_summaries: [s()] }).some((i) => i.id.endsWith('-info-summary'))).toBe(false);
  });
  it('the recorded profession changed to one the summary does not cover → a new summary (7(ג))', () => {
    expect(getInfoSummaryState({ profession: 'מרצף', worker_info_summaries: [s()] }).status).toBe('valid');
    const changed = { profession: 'טפסן', worker_info_summaries: [s()] };
    expect(getInfoSummaryState(changed)).toMatchObject({ status: 'missing', reason: 'profession_changed' });
    expect(needsInfoSummary(changed)).toBe(true);
    expect(suggestedOccupations(changed)).toEqual(['formwork', 'tiler']);
    const many = OCCUPATIONS.filter((o) => o.code !== 'formwork').slice(0, 12).map((o) => o.code);
    expect(suggestedOccupations({ profession: 'טפסן', worker_info_summaries: [s({ occupations: many })] })).toHaveLength(12);
  });
  it('the latest summary decides', () => {
    const list = [s({ given_at: '2026-01-01', occupations: ['formwork'] }), s({ given_at: '2026-12-02' })];
    expect(getInfoSummaryState({ profession: 'טפסן', worker_info_summaries: list }).reason).toBe('profession_changed');
  });
});

describe('wrapText', () => {
  const measure = (t: string) => t.length;
  it('wraps by words and keeps every word; Thai is wrapped without spaces', () => {
    expect(wrapText(measure, 'אחת שתיים שלוש ארבע', 10)).toEqual(['אחת שתיים', 'שלוש ארבע']);
    const thai = 'ห้ามยืนใต้ของที่ยกหรือระหว่างของกับกำแพง';
    const lines = wrapText(measure, thai, 15, 'th');
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe(thai);
  });
});
