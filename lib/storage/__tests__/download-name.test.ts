/**
 * Owner request 2026-12-08: a downloaded briefing was saved as "1700000000000-0a1b2c3d….pdf".
 * Every downloaded file gets a clear name: "<full name> - <ID / passport> - <document> - <date>".
 */
import { describe, it, expect, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildDownloadName, sanitizeFileNamePart, formatNameDate, resolveDownloadName } from '@/lib/storage/download-name';

const ROOT = join(__dirname, '..', '..', '..');
const COMPANY = 'cccccccc-0000-0000-0000-000000000003';

/** Supabase stand-in: answers the query whose table + .eq(column, path) match a fixture. */
function fakeDb(fixtures: Record<string, { column: string; row: Record<string, unknown> }>) {
  const calls: Array<{ table: string; filters: Record<string, unknown> }> = [];
  return {
    calls,
    db: {
      from(table: string) {
        const filters: Record<string, unknown> = {};
        const b: Record<string, unknown> = {
          select: () => b,
          eq: (c: string, v: unknown) => { filters[c] = v; return b; },
          limit: () => b,
          maybeSingle: () => {
            calls.push({ table, filters: { ...filters } });
            const f = fixtures[table];
            const hit = f && Object.entries(filters).some(([c, v]) => c === f.column && v === `x/${table}.pdf`);
            return Promise.resolve({ data: hit ? f.row : null, error: null });
          },
        };
        return b;
      },
    },
  };
}

describe('name building', () => {
  it('dd.mm.yyyy (no slashes)', () => {
    expect(formatNameDate('2026-12-08')).toBe('08.12.2026');
    expect(formatNameDate('2026-12-08T10:00:00Z')).toBe('08.12.2026');
    expect(formatNameDate(null)).toBeNull();
  });
  it('removes characters Windows refuses', () => {
    expect(sanitizeFileNamePart('א/ב: "ג" <ד>|?*')).toBe('א ב ג ד');
  });
  it('joins parts, skips empty ones, keeps the extension', () => {
    expect(buildDownloadName(['ישראל ישראלי', 'P1234567', 'תדריך בטיחות', '08.12.2026'], 'briefings/1700-0a1b.pdf'))
      .toBe('ישראל ישראלי - P1234567 - תדריך בטיחות - 08.12.2026.pdf');
    expect(buildDownloadName(['משה', null, '', 'דרכון'], 'documents/a.JPG')).toBe('משה - דרכון.jpg');
    expect(buildDownloadName([], 'documents/a.png')).toBe('SafeDoc - מסמך.png');
    expect(buildDownloadName(['א'.repeat(300)], 'x/a.pdf').length).toBeLessThanOrEqual(154);
  });
});

describe('resolveDownloadName — by the table that holds the file', () => {
  const worker = { full_name: 'ישראל ישראלי', id_number: 'P1234567', national_id: null, passport_number: 'P1234567', is_foreign_worker: true };

  it('safety briefing → name - ID - תדריך בטיחות - date performed', async () => {
    const { db, calls } = fakeDb({ safety_briefings: { column: 'file_url', row: { briefed_at: '2026-12-08', workers: worker } } });
    const name = await resolveDownloadName(db as never, COMPANY, 'x/safety_briefings.pdf', 'safety_briefings');
    expect(name).toBe('ישראל ישראלי - P1234567 - תדריך בטיחות - 08.12.2026.pdf');
    expect(calls.every((c) => c.filters['workers.company_id'] === COMPANY)).toBe(true);
  });

  it('a foreign worker\'s identity document is "דרכון", with expiry', async () => {
    const { db, calls } = fakeDb({ documents: { column: 'file_url', row: { doc_type: 'id_document', expiry_date: '2030-01-31', workers: worker } } });
    expect(await resolveDownloadName(db as never, COMPANY, 'x/documents.pdf', 'documents'))
      .toBe('ישראל ישראלי - P1234567 - דרכון - תוקף 31.01.2030.pdf');
    expect(calls[0].filters.company_id).toBe(COMPANY);
  });

  it('height ban, professional licence (legacy "driver"), appointment', async () => {
    let r = fakeDb({ height_restrictions: { column: 'file_url', row: { issued_at: '2026-11-02', workers: worker } } });
    expect(await resolveDownloadName(r.db as never, COMPANY, 'x/height_restrictions.pdf', 'height_restrictions')).toContain('איסור עבודה בגובה - 02.11.2026');
    r = fakeDb({ professional_licenses: { column: 'file_url', row: { license_type: 'driver', expiry_date: null, workers: worker } } });
    expect(await resolveDownloadName(r.db as never, COMPANY, 'x/professional_licenses.pdf', 'professional_licenses')).toBe('ישראל ישראלי - P1234567 - רישיון נהיגה.pdf');
    r = fakeDb({ lifting_machine_appointments: { column: 'pdf_url', row: { appointment_date: '2026-10-01', machine_name: 'מנוף', workers: worker } } });
    expect(await resolveDownloadName(r.db as never, COMPANY, 'x/lifting_machine_appointments.pdf', 'lifting_machine_appointments'))
      .toBe('ישראל ישראלי - P1234567 - מינוי מפעיל מכונת הרמה - מנוף - 01.10.2026.pdf');
  });

  it('vehicle insurance and heavy-equipment inspection', async () => {
    let r = fakeDb({ vehicle_insurances: { column: 'file_url', row: { insurance_type: 'ביטוח חובה', expiry_date: '2027-03-01', vehicles: { vehicle_number: '12-345-67', vehicle_type: 'טנדר' } } } });
    expect(await resolveDownloadName(r.db as never, COMPANY, 'x/vehicle_insurances.pdf', 'vehicle_insurances')).toBe('12-345-67 טנדר - ביטוח חובה - תוקף 01.03.2027.pdf');
    r = fakeDb({ heavy_equipment: { column: 'inspection_file_url', row: { description: 'מחפר', license_number: '555', inspection_file_url: 'x/heavy_equipment.pdf', inspection_expiry: '2027-05-05' } } });
    expect(await resolveDownloadName(r.db as never, COMPANY, 'x/heavy_equipment.pdf', 'heavy_equipment')).toBe('מחפר 555 - תסקיר - תוקף 05.05.2027.pdf');
  });

  it('nothing found or a failing lookup → a generic Hebrew name, never an error', async () => {
    const { db } = fakeDb({});
    expect(await resolveDownloadName(db as never, COMPANY, 'x/none.pdf', 'documents')).toBe('SafeDoc - מסמך.pdf');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = { from: () => { throw new Error('db down'); } };
    expect(await resolveDownloadName(broken as never, COMPANY, 'x/none.pdf', 'documents')).toBe('SafeDoc - מסמך.pdf');
  });
});

describe('wiring', () => {
  function files(dir: string): string[] {
    return readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) return f === '__tests__' ? [] : files(p);
      return /\.tsx$/.test(f) ? [p] : [];
    });
  }

  it('/api/signed-url returns the name on download', () => {
    const route = readFileSync(join(ROOT, 'app', 'api', 'signed-url', 'route.ts'), 'utf8');
    expect(route).toContain('resolveDownloadName(');
    expect(route).toMatch(/download: filename/);
  });

  it('every screen that opens a stored file also offers the named download', () => {
    const screens = files(join(ROOT, 'components')).filter((f) => readFileSync(f, 'utf8').includes('/api/signed-url?'));
    const missing = screens
      .filter((f) => !/DownloadFileButton\.tsx$/.test(f))
      .filter((f) => !readFileSync(f, 'utf8').includes('<DownloadFileButton'))
      .map((f) => f.slice(ROOT.length + 1).split('\\').join('/'));
    expect(missing).toEqual([]);
  });
});
