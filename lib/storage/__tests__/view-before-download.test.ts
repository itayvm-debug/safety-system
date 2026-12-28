/** Owner, 2026-12-28: on the site page a document could only be downloaded, not viewed. */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join(__dirname, '..', '..', '..', 'components');

describe('every "הורד" comes with "צפה"', () => {
  const files = readdirSync(DIR, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
  const uses = files.flatMap((f) => {
    const lines = readFileSync(join(DIR, f), 'utf8').split(/\r?\n/);
    return lines.flatMap((line, i) => line.includes('<DownloadFileButton')
      ? [{ at: `${f}:${i + 1}`, ok: / view=/.test(line) || lines.slice(Math.max(0, i - 6), i).join('\n').includes('צפה') }]
      : []);
  });

  it('finds the download buttons', () => expect(uses.length).toBeGreaterThan(10));
  it('none of them is download-only', () => expect(uses.filter((u) => !u.ok).map((u) => u.at)).toEqual([]));
});
