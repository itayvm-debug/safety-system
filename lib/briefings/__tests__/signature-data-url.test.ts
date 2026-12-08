/**
 * Regression (live 2026-12-08): signing an instructor declaration failed with "Failed to fetch" —
 * the code did `fetch(signatureDataUrl)` and the site's CSP connect-src blocks data: URLs.
 * A signature data URL must be decoded locally.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pngDataUrlToBlob } from '@/lib/briefings/declaration-pdf';

// 1x1 transparent PNG
const PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

describe('pngDataUrlToBlob', () => {
  it('decodes a PNG data URL to the same bytes, without any network call', async () => {
    const blob = pngDataUrlToBlob(`data:image/png;base64,${PNG_B64}`);
    expect(blob.type).toBe('image/png');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(Buffer.from(bytes).toString('base64')).toBe(PNG_B64);
  });

  it('rejects anything that is not a PNG data URL', () => {
    expect(() => pngDataUrlToBlob('https://example.com/a.png')).toThrow();
    expect(() => pngDataUrlToBlob('data:image/jpeg;base64,AAAA')).toThrow();
  });
});

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '__tests__' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

describe('no fetch() of a data URL in client code (CSP connect-src blocks it)', () => {
  it('lib/ and components/ never fetch a dataUrl variable', () => {
    const root = process.cwd();
    const offenders: string[] = [];
    for (const dir of ['lib', 'components', 'app']) {
      for (const file of walk(join(root, dir))) {
        const src = readFileSync(file, 'utf8');
        if (/fetch\(\s*[\w.]*data_?url/i.test(src)) offenders.push(file.slice(root.length + 1));
      }
    }
    expect(offenders).toEqual([]);
  });
});
