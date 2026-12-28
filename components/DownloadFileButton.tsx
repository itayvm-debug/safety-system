'use client';

import { useState, useSyncExternalStore } from 'react';
import { downloadStoredFile } from '@/lib/storage/download-file';
import { openStoredFile } from '@/lib/storage/file-viewer';
import { canShareFiles, fetchStoredFile, shareFile } from '@/lib/storage/share-file';
import { toUserMessage } from '@/lib/http/user-messages';

/**
 * "הורד" next to every stored file: saves it as "<name> - <ID> - <document> - <date>.pdf".
 * "שתף" (2026-12-16, on devices that can share files): sends the file itself to WhatsApp, mail
 * etc. — never a link to it.
 * "צפה" (`view` = the document's title): opens it inside the app, without saving a file first.
 */
const noSubscribe = () => () => {};

export default function DownloadFileButton({ path, view, label = 'הורד', className }: {
  path: string;
  view?: string;
  label?: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const canShare = useSyncExternalStore(noSubscribe, canShareFiles, () => false);
  const [ready, setReady] = useState<File | null>(null);
  const [error, setError] = useState('');

  async function handleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation(); // rows that open on click must not open as well
    setBusy(true); setError('');
    try {
      await downloadStoredFile(path);
    } catch (err) {
      setError(toUserMessage(err, 'לא ניתן להוריד את הקובץ — נסה שוב.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleShare(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setError('');
    if (ready) {
      // second tap: the file is already here, so the share sheet opens straight from the tap
      const file = ready;
      setReady(null);
      try { await shareFile(file); } catch (err) { setError(toUserMessage(err, 'השיתוף נכשל — נסה שוב.')); }
      return;
    }
    setSharing(true);
    try {
      const file = await fetchStoredFile(path);
      if ((await shareFile(file)) === 'needs-tap') setReady(file);
    } catch (err) {
      setError(toUserMessage(err, 'השיתוף נכשל — נסה שוב.'));
    } finally {
      setSharing(false);
    }
  }

  const btnClass = className ?? 'text-xs text-gray-500 hover:text-gray-700 disabled:opacity-50';
  return (
    <span className="inline-flex flex-col">
      <span className="inline-flex items-center gap-3">
        {view && (
          <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); openStoredFile(path, view); }} className={btnClass}>
            צפה
          </button>
        )}
        <button type="button" onClick={handleClick} disabled={busy} className={btnClass}>
          {busy ? 'מוריד...' : label}
        </button>
        {canShare && (
          <button type="button" onClick={handleShare} disabled={sharing} className={btnClass}>
            {sharing ? 'מכין...' : ready ? 'הקובץ מוכן — לחץ לשליחה' : 'שתף'}
          </button>
        )}
      </span>
      {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
