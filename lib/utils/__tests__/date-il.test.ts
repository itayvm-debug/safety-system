/**
 * Owner request 2026-12-08: dates shown as 08.12.2026 (leading zeros), not 8.12.2026.
 * toLocaleDateString('he-IL') drops the leading zero — every such call goes through formatDateIL.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { formatDateIL, formatDateTimeIL } from '@/lib/utils/date';
import { briefingFooterDates } from '@/lib/briefings/system-briefing';
import { briefingExpiryDate } from '@/lib/briefings/expiry';

describe('formatDateIL', () => {
  it('pads day and month with a leading zero', () => {
    expect(formatDateIL('2026-12-08')).toBe('08.12.2026');
    expect(formatDateIL('2027-01-05')).toBe('05.01.2027');
  });

  it('a date-only string never shifts by time zone', () => {
    expect(formatDateIL('2026-03-01')).toBe('01.03.2026');
  });

  it('timestamps are shown in Israel time', () => {
    // 22:30 UTC on 8 Dec = 00:30 on 9 Dec in Israel (UTC+2)
    expect(formatDateIL('2026-12-08T22:30:00Z')).toBe('09.12.2026');
    expect(formatDateIL(new Date('2026-06-04T10:00:00Z'))).toBe('04.06.2026');
  });

  it('empty or invalid → empty string', () => {
    expect(formatDateIL(null)).toBe('');
    expect(formatDateIL(undefined)).toBe('');
    expect(formatDateIL('')).toBe('');
    expect(formatDateIL('not a date')).toBe('');
  });
});

describe('formatDateTimeIL', () => {
  it('date with leading zeros + 24h time in Israel time', () => {
    expect(formatDateTimeIL('2026-12-08T07:05:00Z')).toBe('08.12.2026 09:05');
  });
});

describe('briefing PDF footer dates', () => {
  it('date and validity with leading zeros', () => {
    expect(briefingFooterDates('2026-12-08')).toEqual({ date: '08.12.2026', expiry: '08.12.2027' });
  });

  it('validity follows the stored-expiry rule (29.2 → 28.2)', () => {
    expect(briefingExpiryDate('2028-02-29')).toBe('2029-02-28');
    expect(briefingFooterDates('2028-02-29').expiry).toBe('28.02.2029');
  });
});

describe('no unpadded he-IL short dates in the code', () => {
  const ROOT = join(__dirname, '..', '..', '..');
  const DIRS = ['app', 'lib', 'components', 'hooks'];

  function walk(dir: string, out: string[]) {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === '__tests__') continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full, out);
      else if (/\.(ts|tsx)$/.test(name)) out.push(full);
    }
  }

  it('toLocaleDateString/toLocaleString with he-IL only for long (word) month formats', () => {
    const files: string[] = [];
    for (const d of DIRS) walk(join(ROOT, d), files);
    const offenders: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      const re = /toLocale(?:Date)?String\(\s*'he-IL'\s*(?:,\s*\{([^}]*)\})?\s*\)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        const opts = m[1] ?? '';
        const wordMonth = /month:\s*'long'/.test(opts);
        const noYear = !/year/.test(opts) && /month/.test(opts); // e.g. "08/12 14:05" in admin emails
        if (!wordMonth && !noYear) offenders.push(`${relative(ROOT, f)}: ${m[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
