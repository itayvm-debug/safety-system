/**
 * Renders the scenes to PNG (Chromium): node scripts/info-summary-art/build.mjs <out dir> [id-prefix ...]
 * Then `python -I scripts/info-summary-art/pack.py <out dir>` reduces them to 64 colours in public/info-summary/.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { frame, heroFrame, start, W, H } from './engine.mjs';
import { SCENES, HEROES } from './scenes.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [out, ...only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const want = (id) => !only.length || only.some((q) => id.startsWith(q));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
const shot = async (name, svg) => {
  if (/NaN|undefined/.test(svg)) throw new Error(`${name}: broken drawing`);
  await page.setContent(`<style>body{margin:0;background:transparent}svg{display:block}</style>${svg}`);
  writeFileSync(join(out, `${name}.png`), await page.screenshot({ omitBackground: true }));
};
let k = 0;
for (const [id, s] of Object.entries(SCENES)) if (want(id)) { start(); await shot(`${id}-bad`, frame(s.bad(), false)); start(); await shot(`${id}-good`, frame(s.good(), true)); k++; }
for (const [id, h] of Object.entries(HEROES)) if (want(`hero-${id}`)) { await shot(`hero-${id}`, heroFrame(h())); k++; }
await browser.close();
console.log(`${k} scenes`);
