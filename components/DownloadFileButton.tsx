'use client';

import { useState } from 'react';
import { downloadStoredFile } from '@/lib/storage/download-file';
import { toUserMessage } from '@/lib/http/user-messages';

/** "הורד" next to every stored file: saves it as "<name> - <ID> - <document> - <date>.pdf". */
export default function DownloadFileButton({ path, label = 'הורד', className }: {
  path: string;
  label?: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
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

  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className={className ?? 'text-xs text-gray-500 hover:text-gray-700 disabled:opacity-50'}
      >
        {busy ? 'מוריד...' : label}
      </button>
      {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
