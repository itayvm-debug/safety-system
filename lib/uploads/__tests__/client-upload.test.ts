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

  it('every upload — user files and generated PDFs — goes through lib/uploads (no direct POST)', () => {
    // QA 2026-12-15: the height-ban / briefing / declaration PDFs posted directly and showed "(קוד 413)".
    const all = [...src, ...files(join(ROOT, 'lib'))].filter((f) => !f.split('\\').join('/').endsWith('lib/uploads/client-upload.ts'));
    const direct = all.filter((f) => readFileSync(f, 'utf8').includes("fetch('/api/upload', { method: 'POST'"))
      .map((f) => f.slice(ROOT.length + 1).split('\\').join('/'));
    expect(direct).toEqual([]);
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

// ─── QA round 2026-12-15 ──────────────────────────────────────────────────────
import { nameForType, withKnownType, isUploadableFile, uploadGeneratedPdf, prepareUploadFile, HEIC_MESSAGE } from '@/lib/uploads/client-upload';

describe('file names and types (QA 2026-12-15)', () => {
  it('the name sent always carries the extension of its type', () => {
    expect(nameForType('upload', 'image/jpeg')).toBe('upload.jpg');
    expect(nameForType('photo.JPEG', 'image/jpeg')).toBe('photo.JPEG');
    expect(nameForType('scan.png', 'application/pdf')).toBe('scan.pdf');
    expect(nameForType('a.b.c.pdf', 'application/pdf')).toBe('a.b.c.pdf');
  });

  it('a blob without a name is sent as "upload.jpg", not "upload" (refused by the server before)', async () => {
    const f = mockFetch(async () => new Response(JSON.stringify({ path: 'photos/p.jpg' })));
    await uploadFile(new Blob([new Uint8Array(10)], { type: 'image/jpeg' }), 'photos');
    expect(((f.mock.calls[0][1]?.body as FormData).get('file') as File).name).toBe('upload.jpg');
  });

  it('an empty type (some Android pickers) is read from the extension', () => {
    expect(withKnownType(new File(['x'], 'scan.PDF', { type: '' })).type).toBe('application/pdf');
    expect(withKnownType(new File(['x'], 'IMG.heic', { type: 'application/octet-stream' })).type).toBe('image/heic');
    expect(isUploadableFile(new File(['x'], 'scan.pdf', { type: '' }))).toBe(true);
    expect(isUploadableFile(new File(['x'], 'IMG.heic', { type: 'image/heic' }))).toBe(true); // converted in the browser
    expect(isUploadableFile(new File(['x'], 'notes.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))).toBe(false);
  });

  it('a HEIC the device cannot open says what to do on the iPhone (no silent upload of HEIC)', async () => {
    // jsdom/node cannot decode HEIC → the browser fallback path
    vi.stubGlobal('Image', class { set src(_v: string) { setTimeout(() => (this as unknown as { onerror: () => void }).onerror(), 0); } });
    vi.stubGlobal('URL', { ...URL, createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
    const err = await prepareUploadFile(new File([new Uint8Array(100)], 'IMG_1.heic', { type: 'image/heic' })).catch((e) => e);
    expect(err).toBeInstanceOf(UploadError);
    expect(err.message).toBe(HEIC_MESSAGE);
  });

  it('a Word file is refused before sending, with what is allowed', async () => {
    const f = mockFetch(async () => new Response('{}'));
    const err = await uploadFile(new File(['x'], 'a.docx', { type: 'application/msword' }), 'documents').catch((e) => e);
    expect(err.message).toMatch(/JPG, PNG, WEBP.*PDF/);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('uploadGeneratedPdf (briefing, height ban, declaration)', () => {
  const pdf = () => new Blob(['%PDF-1.4'], { type: 'application/pdf' });

  it('Vercel 413 → a size message, not "(קוד 413)"', async () => {
    mockFetch(async () => new Response('Request Entity Too Large', { status: 413 }));
    const err = await uploadGeneratedPdf(pdf(), 'briefings', 'briefing.pdf').catch((e) => e);
    expect(err.message).not.toContain('קוד 413');
    expect(err.message).toContain('PDF');
  });

  it('429 keeps the status and Retry-After so the group briefing can wait and retry', async () => {
    mockFetch(async () => new Response(JSON.stringify({ error: 'יותר מדי העלאות. נסה שנית בעוד מספר דקות.' }), { status: 429, headers: { 'Retry-After': '42' } }));
    const err = await uploadGeneratedPdf(pdf(), 'briefings', 'briefing.pdf').catch((e) => e);
    expect(err).toBeInstanceOf(UploadError);
    expect(err.status).toBe(429);
    expect(err.retryAfterSeconds).toBe(42);
  });

  it('no connection → says so', async () => {
    mockFetch(async () => { throw new TypeError('Failed to fetch'); });
    expect((await uploadGeneratedPdf(pdf(), 'briefings', 'x').catch((e) => e)).message).toContain('הקובץ לא נשלח');
  });

  it('sends a .pdf name and the folder', async () => {
    const f = mockFetch(async () => new Response(JSON.stringify({ path: 'briefings/b.pdf' })));
    expect(await uploadGeneratedPdf(pdf(), 'briefings', 'height-ban-1')).toBe('briefings/b.pdf');
    const body = f.mock.calls[0][1]?.body as FormData;
    expect((body.get('file') as File).name).toBe('height-ban-1.pdf');
    expect(body.get('folder')).toBe('briefings');
  });
});
