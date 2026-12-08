/**
 * Owner request 2026-12-08: typing first + last name must find a worker who also has a middle name
 * ("ישראל כהן" → "ישראל משה כהן"). Every list search goes through matchesSearch (word by word).
 * Fake names only.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { matchesSearch, searchTokens } from '@/lib/search/match';
import { briefingCandidates, type BriefingWorker } from '@/lib/briefings/group';
import { matchesWorker } from '@/lib/workers/entry-check';
import type { WorkerWithDocuments } from '@/types';

const FULL = 'ישראל משה כהן';

describe('matchesSearch', () => {
  it('first + last name finds a worker with a middle name', () => {
    expect(matchesSearch('ישראל כהן', [FULL])).toBe(true);
  });

  it('words in any order, partial words while typing', () => {
    expect(matchesSearch('כהן ישראל', [FULL])).toBe(true);
    expect(matchesSearch('ישראל כ', [FULL])).toBe(true);
    expect(matchesSearch('ישר', [FULL])).toBe(true);
  });

  it('every word must match', () => {
    expect(matchesSearch('ישראל לוי', [FULL])).toBe(false);
  });

  it('words may match different fields (name + ID)', () => {
    expect(matchesSearch('כהן 1234', [FULL, '123456789'])).toBe(true);
  });

  it('extra spaces, case and geresh variants are ignored', () => {
    expect(matchesSearch('  ישראל   כהן ', [FULL])).toBe(true);
    expect(matchesSearch('ABC', ['abc 12'])).toBe(true);
    expect(matchesSearch("ג'ורג'", ['ג׳ורג׳ לוי'])).toBe(true);
  });

  it('empty query matches everything; null fields are skipped', () => {
    expect(matchesSearch('', [FULL])).toBe(true);
    expect(matchesSearch(undefined, [FULL])).toBe(true);
    expect(matchesSearch('כהן', [null, undefined, FULL])).toBe(true);
    expect(searchTokens('  ')).toEqual([]);
  });
});

describe('call sites use the word search', () => {
  it('group briefing candidates', () => {
    const w = { id: '1', full_name: FULL, id_number: '123456789', is_active: true, is_foreign_worker: false,
      photo_url: null, subcontractor_id: null, safety_briefings: [] } as unknown as BriefingWorker;
    expect(briefingCandidates([w], { query: 'ישראל כהן' })).toHaveLength(1);
  });

  it('site entry check', () => {
    const w = { full_name: FULL, national_id: null, passport_number: null, id_number: null, phone: null } as unknown as WorkerWithDocuments;
    expect(matchesWorker(w, 'ישראל כהן')).toBe(true);
  });

  it('no list filters a name with a plain substring includes()', () => {
    const ROOT = join(__dirname, '..', '..', '..');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (name === 'node_modules' || name === '__tests__') continue;
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(name)) files.push(full);
      }
    };
    for (const d of ['app', 'components', 'lib', 'hooks']) walk(join(ROOT, d));
    const offenders = files.flatMap((f) =>
      readFileSync(f, 'utf8').split('\n')
        .filter((l) => /(full_name|description)\??(\.toLowerCase\(\))?\??\.includes\(/.test(l))
        .map((l) => `${relative(ROOT, f)}: ${l.trim()}`),
    );
    expect(offenders).toEqual([]);
  });
});
