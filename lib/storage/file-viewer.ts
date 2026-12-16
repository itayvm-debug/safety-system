/**
 * Opens a stored file in the in-app viewer (components/documents/StoredFileViewer.tsx, mounted once
 * in the root layout) instead of a new tab on its signed storage link.
 *
 * Owner report 2026-12-16: a visa opened from the app and shared from the phone went to WhatsApp
 * as the signed storage link (with a preview) — anyone with it could open the file. The viewer
 * shows the file from memory (blob:), so there is no link to share, and its "שתף" sends the file.
 */
export interface FileViewerRequest { path: string; title?: string }
type Listener = (req: FileViewerRequest) => void;

let listener: Listener | null = null;

export function setFileViewerListener(l: Listener): () => void {
  listener = l;
  return () => { if (listener === l) listener = null; };
}

export function openStoredFile(path: string, title?: string): void {
  if (!path) return;
  if (listener) listener({ path, title });
  else console.error('[file-viewer] viewer not mounted');
}
