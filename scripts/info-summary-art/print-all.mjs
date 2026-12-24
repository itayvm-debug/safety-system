/**
 * The printable information summaries (empty details), made by the app's own generator in Chromium:
 * a folder for each language, a PDF for each occupation. No server, no database, no .env.
 *
 *   node scripts/info-summary-art/print-all.mjs <out dir> [--lang thai,arabic] [--only tiler,mason | --only tiler+mason]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { rolldown } = require('rolldown'); // comes with vitest
const { chromium } = require('playwright');
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const [outArg, ...rest] = process.argv.slice(2);
if (!outArg) throw new Error('usage: print-all.mjs <out dir>');
const OUT = resolve(outArg);
const list = (name) => { const i = rest.indexOf(name); return i < 0 ? null : rest[i + 1].split(','); };

const ENTRY = 'virtual:print-all';
const bundle = await rolldown({
  input: ENTRY, platform: 'browser', logLevel: 'silent', resolve: { alias: { '@': ROOT } },
  transform: { define: { 'process.env.NODE_ENV': '"production"' } },
  plugins: [{
    name: 'entry',
    resolveId: (id) => (id === ENTRY ? ENTRY : null),
    load: (id) => (id === ENTRY ? {
      moduleType: 'ts',
      code: `export { generateBlankInfoSummaryPdf } from '@/lib/briefings/info-summary/document';
        export { OCCUPATIONS } from '@/lib/briefings/info-summary/catalog';
        export { BRIEFING_LANGUAGE_LABELS } from '@/types';`,
    } : null),
  }],
});
const { output } = await bundle.generate({ format: 'iife', name: 'S', codeSplitting: false });
const script = output[0].code;

const browser = await chromium.launch();
const open = async () => {
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error') { console.error(m.text()); process.exitCode = 1; } });
  await page.route('http://local.test/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    return path === '/' ? route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
      : route.fulfill({ contentType: 'image/png', body: readFileSync(join(ROOT, 'public', path)) });
  });
  await page.goto('http://local.test/');
  await page.addScriptTag({ content: script });
  return page;
};
const pages = await Promise.all(Array.from({ length: 4 }, open));
const { occupations, languages } = await pages[0].evaluate(() => ({ occupations: window.S.OCCUPATIONS.map((o) => [o.code, o.label]), languages: Object.entries(window.S.BRIEFING_LANGUAGE_LABELS) }));

const jobs = [];
for (const [lang, langLabel] of languages.filter(([l]) => !list('--lang') || list('--lang').includes(l))) {
  mkdirSync(join(OUT, langLabel), { recursive: true });
  const sets = list('--only')?.map((x) => x.split('+')) ?? occupations.map(([c]) => [c]);
  for (const codes of sets) {
    const at = occupations.findIndex(([c]) => c === codes[0]);
    const name = codes.length > 1 ? codes.join('+') : `${String(at + 1).padStart(2, '0')} ${occupations[at][1].replace(/[\\/:*?"<>|]/g, ' -')}`;
    jobs.push({ lang, codes, file: join(OUT, langLabel, `${name.slice(0, 80)}.pdf`) });
  }
}
let largest = 0, done = 0;
await Promise.all(pages.map(async (page) => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const base64 = await page.evaluate(async ({ lang, codes }) => {
      const bytes = new Uint8Array(await (await window.S.generateBlankInfoSummaryPdf(lang, codes)).arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(s);
    }, job);
    const pdf = Buffer.from(base64, 'base64');
    largest = Math.max(largest, pdf.length);
    writeFileSync(job.file, pdf);
    done++;
  }
}));
await browser.close();
console.log(`${done} files, largest ${Math.round(largest / 1024)}KB`);
