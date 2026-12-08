/**
 * Download a stored file under a clear name (owner request 2026-12-08), e.g.
 * "ישראל ישראלי - P1234567 - תדריך בטיחות - 08.12.2026.pdf" instead of "1700000000000-0a1b….pdf".
 *
 * The server picks the name (/api/signed-url?download=1 → { url, filename }). The browser fetches
 * the file and saves it through <a download>, which sets the name the same way in Chrome, Edge,
 * Firefox and iPhone Safari. If the file cannot be fetched here (rare), the signed URL is opened
 * as a download — Supabase was given the same name for it.
 */
import { connectionErrorMessage } from '@/lib/http/connection-error';
import { toUserMessage } from '@/lib/http/user-messages';

export async function downloadStoredFile(path: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`/api/signed-url?path=${encodeURIComponent(path)}&download=1`);
  } catch {
    throw new Error(connectionErrorMessage());
  }
  const data = (await res.json().catch(() => ({}))) as { url?: string; filename?: string; error?: string };
  if (!res.ok || !data.url) throw new Error(toUserMessage(data.error, 'לא ניתן להוריד את הקובץ — נסה שוב.'));

  const filename = data.filename || 'SafeDoc.pdf';
  try {
    const fileRes = await fetch(data.url);
    if (!fileRes.ok) throw new Error(`file ${fileRes.status}`);
    const blobUrl = URL.createObjectURL(await fileRes.blob());
    saveAs(blobUrl, filename);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  } catch (e) {
    console.error('[download] direct fetch failed, opening the signed URL:', e);
    saveAs(data.url, filename);
  }
}

function saveAs(href: string, filename: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
