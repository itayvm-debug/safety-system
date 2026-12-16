/**
 * Share a stored file as the file itself (owner report 2026-12-16): a document sent to WhatsApp
 * from the app arrived as a long storage link with a preview, not as a file. The app had no share
 * button, so the phone shared the address of the opened document — a signed link anyone holding
 * it could open.
 *
 * Now "שתף" next to every stored file fetches it and hands only the file to the phone's share
 * sheet (navigator.share with `files` and nothing else — no url, no text, so no link is attached).
 * The file gets the same clear name as a download. Where the device cannot share files (most
 * desktop browsers), the file is saved instead.
 */
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';

export type ShareOutcome = 'shared' | 'cancelled' | 'downloaded' | 'needs-tap';

/** The device can share files through its share sheet (phones; not most desktop browsers). */
export function canShareFiles(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function' || typeof File === 'undefined') return false;
  try {
    return navigator.canShare({ files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })] });
  } catch {
    return false;
  }
}

const TYPE_BY_EXT: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** The stored file as a File, under its clear download name. */
export async function fetchStoredFile(path: string): Promise<File> {
  let res: Response;
  try {
    res = await fetch(`/api/signed-url?path=${encodeURIComponent(path)}&download=1`);
  } catch {
    throw new Error(connectionErrorMessage());
  }
  const data = (await res.json().catch(() => ({}))) as { url?: string; filename?: string; error?: string };
  if (!res.ok || !data.url) throw new Error(toUserMessage(data.error, 'לא ניתן לשתף את הקובץ — נסה שוב.'));

  let blob: Blob;
  try {
    const fileRes = await fetch(data.url);
    if (!fileRes.ok) throw new Error(`file ${fileRes.status}`);
    blob = await fileRes.blob();
  } catch (e) {
    console.error('[share] file fetch failed:', e);
    throw new Error('לא ניתן לטעון את הקובץ לשיתוף — בדוק את החיבור ונסה שוב.');
  }
  const name = data.filename || 'SafeDoc.pdf';
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return new File([blob], name, { type: blob.type || TYPE_BY_EXT[ext] || 'application/octet-stream' });
}

/**
 * Hands the file to the share sheet — the file only. Browsers allow the share sheet only right after
 * a tap; when fetching the file took too long (iPhone Safari), returns 'needs-tap' and the caller
 * asks for one more tap, then calls this again with the same file.
 */
export async function shareFile(file: File): Promise<ShareOutcome> {
  if (canShareFiles() && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (e) {
      const name = (e as { name?: string })?.name;
      if (name === 'AbortError') return 'cancelled';
      if (name === 'NotAllowedError') return 'needs-tap';
      console.error('[share] navigator.share failed:', e);
      throw new Error('השיתוף נכשל — נסה שוב, או הורד את הקובץ ושלח אותו מהקבצים.');
    }
  }
  const href = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = href;
  a.download = file.name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
  return 'downloaded';
}
