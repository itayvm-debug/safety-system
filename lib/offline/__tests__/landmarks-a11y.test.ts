/**
 * QA round 2026-12-15 (live crawl of every page): no page had a "skip to content" link, the
 * legal-consent / login / select-company screens had no main landmark, and the vehicle page had no h1.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(__dirname, '..', '..', '..');
const tsx = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  if (n === 'node_modules' || n === '__tests__' || n.startsWith('.')) return [];
  return statSync(p).isDirectory() ? tsx(p) : n.endsWith('.tsx') ? [p] : [];
});
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

describe('landmarks', () => {
  it('the root layout starts with a skip link to #main-content', () => {
    const layout = read('app/layout.tsx');
    expect(layout).toMatch(/<a\s+href="#main-content"[\s\S]*?דלג לתוכן הראשי/);
    expect(layout.indexOf('href="#main-content"')).toBeLessThan(layout.indexOf('<SessionCompaniesProvider>'));
  });

  it('every <main> is the skip target', () => {
    const missing = [...tsx(join(ROOT, 'app')), ...tsx(join(ROOT, 'components'))]
      .filter((f) => /<main(?![^>]*id="main-content")[\s>]/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(ROOT, f));
    expect(missing).toEqual([]);
  });

  it.each(['app/login/page.tsx', 'app/legal-consent/page.tsx', 'app/select-company/SelectCompanyClient.tsx', 'app/not-found.tsx'])(
    '%s (no app layout) marks its own main region', (f) => {
      expect(read(f)).toMatch(/role="main" id="main-content"/);
    });

  it('the vehicle page names the vehicle in an h1', () => {
    expect(read('components/vehicles/VehicleDetail.tsx')).toMatch(/<h1[^>]*>\{vehicle\.vehicle_number\}<\/h1>/);
  });
});

describe('error messages are announced', () => {
  // QA 2026-12-15: 71 red error boxes were silent for screen readers (no role="alert").
  it('a red box that shows an error state has role="alert"', () => {
    const re = /<(div|p|span)\s+className="[^"]*\b(?:text-red-[5-8]00|bg-red-50)\b[^"]*">\s*\{(\w*[eE]rror\w*|error)\}/g;
    const silent = [...tsx(join(ROOT, 'app')), ...tsx(join(ROOT, 'components'))]
      .flatMap((f) => [...readFileSync(f, 'utf8').matchAll(re)].map((m) => `${relative(ROOT, f)}: {${m[2]}}`));
    expect(silent).toEqual([]);
  });
});
