/**
 * QA round 2026-12-15 (live, Internal QA): POST /api/upload trusted the browser's type and the
 * file name only — an HTML page named "evil.png" was stored (200). A camera photo sent without an
 * extension was refused with "אי-התאמה בין סוג הקובץ לסיומת". Both fail on the old route.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/auth/company-context', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).companyContextMock());
vi.mock('@/lib/supabase/server', async () =>
  (await import('@/app/api/__tests__/helpers/route-harness')).supabaseServerMock());
vi.mock('@/lib/rate-limit/db', () => ({ rateLimitUploadDb: async () => ({ allowed: true, resetAt: Date.now() }) }));
vi.mock('@/lib/images/thumbnail', () => ({ wantsThumbnail: () => false, storeThumbnail: async () => 0 }));

import { harness, COMPANY_A } from '@/app/api/__tests__/helpers/route-harness';
import { hasHebrew } from '@/lib/http/user-messages';
import { POST } from '../route';

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
const PDF = new TextEncoder().encode('%PDF-1.4\n%%EOF');
const HTML = new TextEncoder().encode('<html><script>alert(1)</script></html>');

function post(bytes: Uint8Array | null, name: string, type: string, folder = 'documents') {
  const fd = new FormData();
  if (bytes) fd.append('file', new File([bytes as BlobPart], name, { type }));
  fd.append('folder', folder);
  return POST(new NextRequest('http://localhost/api/upload', { method: 'POST', body: fd }));
}
const errorOf = async (res: Response) => ((await res.json()) as { error?: string }).error ?? '';

beforeEach(() => { harness.reset({}); harness.as(COMPANY_A); vi.spyOn(console, 'log').mockImplementation(() => {}); });

describe('POST /api/upload — content must match the type', () => {
  it('an HTML page renamed to .png is refused with a reason', async () => {
    const res = await post(HTML, 'evil.png', 'image/png');
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toMatch(/תוכן הקובץ לא תואם/);
  });

  it('a text file declared as PDF is refused', async () => {
    const res = await post(HTML, 'doc.pdf', 'application/pdf');
    expect(res.status).toBe(400);
  });

  it.each([[PNG, 'a.png', 'image/png'], [JPEG, 'a.jpg', 'image/jpeg'], [JPEG, 'a.JPEG', 'image/jpeg'], [PDF, 'scan.pdf', 'application/pdf']])(
    'a real file is stored (%s)', async (bytes, name, type) => {
      const res = await post(bytes, name, type);
      expect(res.status).toBe(200);
      expect(((await res.json()) as { path: string }).path).toMatch(/^documents\//);
    });

  it('a camera photo without an extension is accepted and stored as .jpg', async () => {
    const res = await post(JPEG, 'photo', 'image/jpeg');
    expect(res.status).toBe(200);
    expect(((await res.json()) as { path: string }).path).toMatch(/\.jpg$/);
  });

  it('a real wrong extension says which extension and what the content is', async () => {
    const res = await post(PNG, 'a.pdf', 'image/png');
    expect(res.status).toBe(400);
    const msg = await errorOf(res);
    expect(msg).toContain('.pdf');
    expect(msg).toContain('תמונת PNG');
  });

  it('HEIC gets iPhone instructions; other types list what is allowed', async () => {
    expect(await errorOf(await post(PNG, 'IMG_1.heic', 'image/heic'))).toMatch(/אייפון/);
    expect(await errorOf(await post(HTML, 'a.txt', 'text/plain'))).toMatch(/JPG, PNG, WEBP.*PDF/);
  });

  it('every refusal is a Hebrew sentence with no raw field names', async () => {
    const answers = await Promise.all([
      post(null, '', '', 'documents'), post(PNG, 'a.png', 'image/png', '../etc'), post(HTML, 'evil.png', 'image/png'),
    ]);
    for (const res of answers) {
      expect(res.status).toBe(400);
      const msg = await errorOf(res);
      expect(hasHebrew(msg), msg).toBe(true);
      expect(msg).not.toMatch(/\b(path|folder|file)\b/);
    }
  });
});
