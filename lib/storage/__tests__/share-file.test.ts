/**
 * Owner report 2026-12-16: a visa sent to WhatsApp from the app arrived as a long storage link with
 * a preview instead of a file. The link came from "צפה": the document opened on its signed storage
 * link in a new tab, and the phone shared that address. Now documents open in an in-app viewer
 * from memory (no link to share) whose "שתף" hands only the file to the share sheet, "שתף" sits
 * next to every "הורד", and the signed link lives 5 minutes instead of an hour.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { canShareFiles, fetchStoredFile, shareFile } from '@/lib/storage/share-file';
import { openStoredFile, setFileViewerListener } from '@/lib/storage/file-viewer';

const ROOT = join(__dirname, '..', '..', '..');

function stubFetch(filename = 'ישראל ישראלי - 123 - אשרת עבודה - 16.12.2026.jpg', type = 'image/jpeg') {
  const fetchMock = vi.fn(async (url: string) => {
    if (url.startsWith('/api/signed-url')) {
      return new Response(JSON.stringify({ url: 'https://storage.example/signed?token=secret', filename }), { status: 200 });
    }
    return new Response(new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type }), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function stubNavigator(share: (data: ShareData) => Promise<void>, canShare = true) {
  vi.stubGlobal('navigator', { canShare: vi.fn(() => canShare), share: vi.fn(share) });
}

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

describe('shareFile', () => {
  it('shares the file only — no url, no text (WhatsApp got a link before)', async () => {
    stubFetch();
    const calls: ShareData[] = [];
    stubNavigator(async (d) => { calls.push(d); });
    const file = await fetchStoredFile('documents/1-abc.jpg');
    expect(await shareFile(file)).toBe('shared');
    expect(calls).toHaveLength(1);
    expect(Object.keys(calls[0])).toEqual(['files']);
    expect(calls[0].files![0].name).toBe('ישראל ישראלי - 123 - אשרת עבודה - 16.12.2026.jpg');
    expect(calls[0].files![0].type).toBe('image/jpeg');
    expect(JSON.stringify(calls[0])).not.toContain('token');
  });

  it('asks the clear download name and works for PDFs too', async () => {
    const f = stubFetch('תדריך.pdf', '');
    const file = await fetchStoredFile('briefings/1.pdf');
    expect(f.mock.calls[0][0]).toBe('/api/signed-url?path=briefings%2F1.pdf&download=1');
    expect(file.name).toBe('תדריך.pdf');
    expect(file.type).toBe('application/pdf'); // empty blob type → from the extension
  });

  it('cancelled share sheet is not an error', async () => {
    stubNavigator(async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); });
    expect(await shareFile(new File(['x'], 'a.pdf', { type: 'application/pdf' }))).toBe('cancelled');
  });

  it('share sheet refused because the tap expired (iPhone) → ask for one more tap', async () => {
    stubNavigator(async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); });
    expect(await shareFile(new File(['x'], 'a.pdf', { type: 'application/pdf' }))).toBe('needs-tap');
  });

  it('device cannot share files → the file is saved, never a link', async () => {
    stubNavigator(async () => {}, false);
    const a = { click: vi.fn(), remove: vi.fn(), style: {} as Record<string, string>, href: '', download: '', rel: '' };
    vi.stubGlobal('document', { createElement: vi.fn(() => a), body: { appendChild: vi.fn() } });
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:local'), revokeObjectURL: vi.fn() }));
    expect(await shareFile(new File(['x'], 'b.pdf', { type: 'application/pdf' }))).toBe('downloaded');
    expect(a.download).toBe('b.pdf');
    expect(a.href).toBe('blob:local');
    expect(a.click).toHaveBeenCalled();
  });

  it('canShareFiles is false without the Web Share API (desktop, server)', () => {
    vi.stubGlobal('navigator', {});
    expect(canShareFiles()).toBe(false);
  });
});

describe('wiring', () => {
  it('every "הורד" button also offers "שתף" (one shared component)', () => {
    const src = readFileSync(join(ROOT, 'components', 'DownloadFileButton.tsx'), 'utf8');
    expect(src).toContain('fetchStoredFile(path)');
    expect(src).toContain("'שתף'");
  });

  it('no share call anywhere attaches a url or text to a stored file', () => {
    const files: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((f) => {
      const p = join(d, f);
      if (statSync(p).isDirectory()) { if (!['node_modules', '__tests__'].includes(f)) walk(p); } else if (/\.tsx?$/.test(f)) files.push(p);
    });
    ['app', 'components', 'lib', 'hooks'].forEach((d) => walk(join(ROOT, d)));
    const offenders = files.filter((f) => /navigator\.share\(\s*\{[^}]*files[^}]*\b(url|text)\s*:/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('signed links live 5 minutes, not an hour', () => {
    const src = readFileSync(join(ROOT, 'app', 'api', 'signed-url', 'route.ts'), 'utf8');
    expect(src).toContain('const SIGNED_URL_TTL_SECONDS = 300;');
    expect(src).toContain('createSignedUrl(path, SIGNED_URL_TTL_SECONDS');
    expect(src).not.toMatch(/createSignedUrl\(path, 3600/);
  });
});

describe('viewing a document never exposes its storage link', () => {
  const sources = () => {
    const out: [string, string][] = [];
    const walk = (d: string) => readdirSync(d).forEach((f) => {
      const p = join(d, f);
      if (statSync(p).isDirectory()) { if (!['node_modules', '__tests__', 'api'].includes(f)) walk(p); } else if (/\.tsx?$/.test(f)) out.push([p, readFileSync(p, 'utf8')]);
    });
    ['app', 'components', 'lib', 'hooks'].forEach((d) => walk(join(ROOT, d)));
    return out;
  };

  it('no screen opens a signed link in a new tab or a frame', () => {
    const offenders = sources()
      .filter(([, src]) => /window\.open\(\s*(d|data|res|json)\.url/.test(src) || /<iframe[^>]*src=\{url\}/.test(src))
      .map(([p]) => p);
    expect(offenders).toEqual([]);
  });

  it('every "צפה" in the document cards goes through the in-app viewer', () => {
    for (const f of [
      'components/workers/WorkerDetail.tsx', 'components/workers/SafetyBriefingCard.tsx', 'components/workers/HeightBanCard.tsx',
      'components/workers/LiftingMachineAppointmentCard.tsx', 'components/workers/ManagerDocumentsCard.tsx',
      'components/workers/ProfessionalLicensesCard.tsx', 'components/vehicles/VehicleDetail.tsx',
      'components/heavy-equipment/HeavyEquipmentDetail.tsx', 'components/lifting-equipment/LiftingEquipmentDetail.tsx',
    ]) {
      const src = readFileSync(join(ROOT, f), 'utf8');
      expect(src, f).toContain('openStoredFile(');
    }
    const layout = readFileSync(join(ROOT, 'app', 'layout.tsx'), 'utf8');
    expect(layout).toContain('<StoredFileViewer />');
  });

  it('the viewer shows the file from memory and shares the file', () => {
    const src = readFileSync(join(ROOT, 'components', 'documents', 'StoredFileViewer.tsx'), 'utf8');
    expect(src).toContain('URL.createObjectURL(f)');
    expect(src).toContain('shareFile(file)');
    expect(src).not.toMatch(/href=\{[^}]*signed/i);
    const csp = readFileSync(join(ROOT, 'next.config.ts'), 'utf8');
    expect(csp).toMatch(/frame-src 'self' blob:/); // the PDF frame shows the in-memory copy
  });

  it('openStoredFile hands the path to the mounted viewer', () => {
    const seen: string[] = [];
    const off = setFileViewerListener((r) => seen.push(r.path));
    openStoredFile('documents/a.jpg');
    openStoredFile('');
    off();
    openStoredFile('documents/b.jpg'); // after unmount: nothing
    expect(seen).toEqual(['documents/a.jpg']);
  });
});
