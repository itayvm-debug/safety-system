/**
 * Owner report 2026-12-02 (Android, new worker, passport photo): "שגיאת תקשורת".
 * Verified live: a body over 4.5MB gets "413 Request Entity Too Large" as text/plain from Vercel
 * before the app runs; `await res.json()` threw and the screen said "communication error".
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { uploadFile, uploadErrorMessage, UploadError, UPLOAD_MAX_BYTES } from '@/lib/uploads/client-upload';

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
    expect(err.message).toContain('גדולה מדי');
    expect(err.message).not.toContain('תקשורת');
  });

  it('a PDF over the limit is refused before sending anything', async () => {
    const f = mockFetch(async () => new Response('{}'));
    const pdf = new File([new Uint8Array(UPLOAD_MAX_BYTES + 1)], 'scan.pdf', { type: 'application/pdf' });
    const err = await uploadFile(pdf, 'documents').catch((e) => e);
    expect(err.message).toContain('ה-PDF');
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
    expect((await uploadFile(smallJpeg(), 'documents').catch((e) => e)).message).toContain('אין חיבור לשרת');
  });
});

describe('uploadErrorMessage', () => {
  it('maps statuses without a JSON body', () => {
    expect(uploadErrorMessage(413, null, true)).toContain('PDF');
    expect(uploadErrorMessage(401, null, false)).toContain('התחבר');
    expect(uploadErrorMessage(429, null, false)).toContain('יותר מדי העלאות');
    expect(uploadErrorMessage(502, null, false)).toContain('502');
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

  it('no screen promises "up to 10MB" any more', () => {
    expect(src.filter((f) => readFileSync(f, 'utf8').includes('עד 10MB'))).toEqual([]);
  });
});
