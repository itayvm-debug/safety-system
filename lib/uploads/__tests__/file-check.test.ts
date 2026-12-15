import { describe, it, expect } from 'vitest';
import { contentMatchesType, resolveExtension, unsupportedTypeMessage, extensionMismatchMessage, UPLOAD_MESSAGES } from '@/lib/uploads/file-check';
import { hasHebrew } from '@/lib/http/user-messages';

const bytes = (...b: number[]) => Uint8Array.from(b);

describe('contentMatchesType', () => {
  it('recognises the real signatures', () => {
    expect(contentMatchesType(bytes(0xff, 0xd8, 0xff, 0xdb), 'image/jpeg')).toBe(true);
    expect(contentMatchesType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), 'image/png')).toBe(true);
    expect(contentMatchesType(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '), 'image/webp')).toBe(true);
    expect(contentMatchesType(new TextEncoder().encode('%PDF-1.7'), 'application/pdf')).toBe(true);
    // the spec allows bytes before the header (some scanners add them)
    expect(contentMatchesType(new TextEncoder().encode('\r\n\r\n%PDF-1.4'), 'application/pdf')).toBe(true);
  });
  it('refuses a mismatch', () => {
    expect(contentMatchesType(new TextEncoder().encode('<html>'), 'image/png')).toBe(false);
    expect(contentMatchesType(bytes(0x89, 0x50, 0x4e, 0x47), 'image/jpeg')).toBe(false);
    expect(contentMatchesType(new TextEncoder().encode('RIFF\0\0\0\0WAVE'), 'image/webp')).toBe(false);
    expect(contentMatchesType(new TextEncoder().encode('hello'), 'application/pdf')).toBe(false);
    expect(contentMatchesType(bytes(0xff, 0xd8, 0xff), 'image/gif')).toBe(false);
  });
});

describe('resolveExtension', () => {
  it('keeps a matching extension, fills a missing one, refuses a different one', () => {
    expect(resolveExtension('a.JPEG', 'image/jpeg')).toBe('jpeg');
    expect(resolveExtension('photo', 'image/jpeg')).toBe('jpg');
    expect(resolveExtension('upload', 'application/pdf')).toBe('pdf');
    expect(resolveExtension('a.pdf', 'image/png')).toBeNull();
    expect(resolveExtension('a.png', 'text/html')).toBeNull();
  });
});

describe('messages', () => {
  it('are Hebrew and say what to do', () => {
    for (const m of [...Object.values(UPLOAD_MESSAGES), extensionMismatchMessage('pdf', 'image/png'), unsupportedTypeMessage('image/gif', 'a.gif')]) {
      expect(hasHebrew(m), m).toBe(true);
      expect(m.length).toBeGreaterThan(30);
    }
    expect(unsupportedTypeMessage('', 'IMG_2.HEIC')).toBe(UPLOAD_MESSAGES.heic);
  });
});
