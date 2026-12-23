/** תמצית מידע לעובד: content parity in 7 languages, the ליקוי rule, and occupations parsing. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { WorkerInfoSummary, WorkerWithDocuments } from '@/types';
import { BRIEFING_LANGUAGE_LABELS, type BriefingLanguage } from '@/types';
import { OCCUPATIONS, parseOccupations, PROFESSION_TO_OCCUPATION, TOPIC_LINES } from '@/lib/briefings/info-summary/catalog';
import { buildSummaryModel, type BriefingContent, type SummaryContent } from '@/lib/briefings/info-summary/content';
import { getInfoSummaryState, suggestedOccupations } from '@/lib/compliance/info-summary';
import { PROFESSIONS } from '@/lib/compliance/occupational-health';
import { buildWorkerIssues } from '@/lib/documents/issues';
import { getWorkerStatus } from '@/lib/documents/status';
import { needsInfoSummary } from '@/lib/briefings/group';
import { wrapText } from '@/lib/documents/canvas-doc';

const LANGS = Object.keys(BRIEFING_LANGUAGE_LABELS) as BriefingLanguage[];
const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const content = (l: string) => json(`lib/briefings/info-summary/${l}.json`) as SummaryContent;
const briefing = (l: string) => json(`scripts/briefing-docs/content/${l}.json`) as BriefingContent;
const shape = (c: SummaryContent) => ({
  ui: Object.keys(c.ui), ppe: Object.keys(c.ppe), trades: Object.entries(c.trades).map(([k, t]) => [k, t.r.length]),
});

describe('content', () => {
  it.each(LANGS)('%s: every occupation, chapter and line exists', (l) => {
    const c = content(l);
    expect(shape(c)).toEqual(shape(content('hebrew')));
    expect(Object.keys(c.trades).sort()).toEqual(OCCUPATIONS.map((o) => o.code).sort());
    const m = buildSummaryModel(l, c, briefing(l), OCCUPATIONS.map((o) => o.code));
    for (const t of m.trades) {
      expect(t.title && t.rows.length >= 3 && t.rows.flat().every((x) => typeof x === 'string' && x.length > 2)).toBe(true);
      expect(t.ppe).not.toContain('undefined');
    }
    for (const t of m.topics) expect([t.title, t.risks, ...t.do, ...t.dont].every((x) => typeof x === 'string' && x)).toBe(true);
    expect(m.topics.map((t) => t.key).sort()).toEqual(Object.keys(TOPIC_LINES).sort());
  });

  it('only the chosen occupations appear, and a shared chapter appears once', () => {
    const m = buildSummaryModel('hebrew', content('hebrew'), briefing('hebrew'), ['tiler', 'earthworks', 'concrete_cutting']);
    expect(m.trades.map((t) => t.code)).toEqual(['tiler', 'earthworks', 'concrete_cutting']);
    expect(new Set(m.topics.map((t) => t.key)).size).toBe(m.topics.length);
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
