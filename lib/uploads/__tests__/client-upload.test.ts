/**
 * Owner report 2026-12-02 (Android, new worker, passport photo): "שגיאת תקשורת".
 * Verified live: a body over 4.5MB gets "413 Request Entity Too Large" as text/plain from Vercel
 * before the app runs; `await res.json()` threw and the screen said "communication error".
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { uploadFile, uploadLogo, uploadErrorMessage, UploadError, UPLOAD_MAX_BYTES, LOGO_POLICY } from '@/lib/uploads/client-upload';
import { connectionErrorMessage } from '@/lib/http/connection-error';

const ROOT = join(__dirname, '..', '..', '..');

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
function mockFetch(impl: FetchFn) {
  const f = vi.fn<FetchFn>(impl);
  vi.stubGlobal('fetch', f);
  return f;
}
afterEach(() => { vi.unstubAllGlobals(); });

const smallJpeg = () => new File([new Uint8Array(1000)], 'passport.jpg', { type: 'image/jpeg' });

describe('uploadFile', () => {
  it('Vercel 413 (plain text, not JSON) → a size message, not "communication error"', async () => {
    mockFetch(async () => new Response('Request Entity Too Large\n\nFUNCTION_PAYLOAD_TOO_LARGE', { status: 413, headers: { 'Content-Type': 'text/plain' } }));
    const err = await uploadFile(smallJpeg(), 'documents').catch((e) => e);
    expect(err).toBeInstanceOf(UploadError);
    expect(err.message).toContain('להקטין את התמונה');
    expect(err.message).not.toContain('תקשורת');
  });

  it('a PDF over the limit is refused before sending anything', async () => {
    const f = mockFetch(async () => new Response('{}'));
    const pdf = new File([new Uint8Array(UPLOAD_MAX_BYTES + 1)], 'scan.pdf', { type: 'application/pdf' });
    const err = await uploadFile(pdf, 'documents').catch((e) => e);
    expect(err.message).toContain('PDF');
    expect(f).not.toHaveBeenCalled();
  });

  it('returns the stored path; sends the file and the folder', async () => {
    const f = mockFetch(async () => new Response(JSON.stringify({ path: 'documents/x.jpg' })));
    expect(await uploadFile(smallJpeg(), 'documents')).toBe('documents/x.jpg');
    const body = f.mock.calls[0][1]?.body as FormData;
    expect(body.get('folder')).toBe('documents');
    expect((body.get('file') as File).name).toBe('passport.jpg');
  });

  it('a camera blob keeps the given file name', async () => {
    const f = mockFetch(async () => new Response(JSON.stringify({ path: 'photos/p.jpg' })));
    await uploadFile(new Blob([new Uint8Array(10)], { type: 'image/jpeg' }), 'photos', 'selfie_1.jpg');
    expect(((f.mock.calls[0][1]?.body as FormData).get('file') as File).name).toBe('selfie_1.jpg');
  });

  it('the server\'s own message wins; no connection is said plainly', async () => {
    mockFetch(async () => new Response(JSON.stringify({ error: 'אי-התאמה בין סוג הקובץ לסיומת' }), { status: 400 }));
    expect((await uploadFile(smallJpeg(), 'documents').catch((e) => e)).message).toBe('אי-התאמה בין סוג הקובץ לסיומת');
    mockFetch(async () => { throw new TypeError('Failed to fetch'); });
    expect((await uploadFile(smallJpeg(), 'documents').catch((e) => e)).message).toContain('הקובץ לא נשלח');
  });
});

describe('uploadLogo (company logos, 2MB endpoint)', () => {
  it('posts to the logo endpoint and keeps a small PNG as it is', async () => {
    const f = mockFetch(async () => new Response(JSON.stringify({ path: 'company-logos/x.png' })));
    const png = new File([new Uint8Array(5000)], 'logo.png', { type: 'image/png' });
    expect(await uploadLogo(png)).toBe('company-logos/x.png');
    expect(f.mock.calls[0][0]).toBe('/api/admin/upload-logo');
    expect(((f.mock.calls[0][1]?.body as FormData).get('file') as File).type).toBe('image/png');
  });

  it('keeps transparency: the logo policy does not convert PNG / WebP to JPEG', () => {
    expect(LOGO_POLICY.keepFormat).toBe(true);
    expect(LOGO_POLICY.maxBytes).toBe(2 * 1024 * 1024);
  });
});

describe('connectionErrorMessage (replaces "שגיאת תקשורת" everywhere)', () => {
  it('says "no internet" when the device is offline, otherwise what to do', () => {
    vi.stubGlobal('navigator', { onLine: false });
    expect(connectionErrorMessage()).toContain('אין חיבור לאינטרנט');
    vi.stubGlobal('navigator', { onLine: true });
    expect(connectionErrorMessage()).toContain('נסה שוב');
    expect(connectionErrorMessage()).not.toContain('תקשורת');
  });
});

describe('uploadErrorMessage', () => {
  it('maps statuses without a JSON body', () => {
    expect(uploadErrorMessage(413, null, true)).toContain('PDF');
    expect(uploadErrorMessage(401, null, false)).toContain('התחבר');
    expect(uploadErrorMessage(429, null, false)).toContain('יותר מדי העלאות');
    expect(uploadErrorMessage(502, null, false)).toContain('502');
    expect(uploadErrorMessage(413, null, false, 2 * 1024 * 1024)).toContain('2MB');
  });
});

describe('wiring', () => {
  function files(dir: string): string[] {
    return readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) return f === '__tests__' ? [] : files(p);
      return /\.tsx?$/.test(f) ? [p] : [];
    });
  }
  const src = [...files(join(ROOT, 'components')), ...files(join(ROOT, 'app'))]
    .filter((f) => !f.includes(`${join('app', 'api')}`));

  it('screens upload user files only through lib/uploads (generated PDFs excepted)', () => {
    const direct = src.filter((f) => readFileSync(f, 'utf8').includes("fetch('/api/upload', { method: 'POST'"))
      .map((f) => f.slice(ROOT.length + 1).split('\\').join('/'));
    // The height-ban PDF is generated in the browser (one page, ~100KB) — not a user's file.
    expect(direct).toEqual(['components/workers/HeightBanCard.tsx']);
  });

  it('company logos go through uploadLogo (shrunk to fit 2MB), not a direct POST', () => {
    for (const f of ['app/admin/companies/CompaniesClient.tsx', 'app/admin/companies/[id]/settings/SettingsClient.tsx']) {
      const code = readFileSync(join(ROOT, f), 'utf8');
      expect(code, f).not.toContain("fetch('/api/admin/upload-logo', { method: 'POST'");
      expect(code, f).toMatch(/await uploadLogo(File)?\(/);
      expect(code, f).not.toContain('image/svg+xml'); // the server never accepted SVG
    }
  });

  it('no screen shows the vague "שגיאת תקשורת" any more', () => {
    const all = [...src, ...files(join(ROOT, 'lib'))];
    const isCode = (line: string) => !/^\s*(\*|\/\/|\/\*)/.test(line); // explanations in comments are fine
    const offenders = all.filter((f) => readFileSync(f, 'utf8').split('\n').some((l) => isCode(l) && /['"`]שגיאת תקשורת/.test(l)));
    expect(offenders).toEqual([]);
  });

  it('no screen promises "up to 10MB" any more', () => {
    expect(src.filter((f) => readFileSync(f, 'utf8').includes('עד 10MB'))).toEqual([]);
  });
});
