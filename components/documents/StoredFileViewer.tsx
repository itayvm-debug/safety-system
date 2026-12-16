'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { setFileViewerListener, type FileViewerRequest } from '@/lib/storage/file-viewer';
import { canShareFiles, fetchStoredFile, shareFile } from '@/lib/storage/share-file';
import { toUserMessage } from '@/lib/http/user-messages';

/**
 * The in-app document viewer (one instance, root layout). Shows the file from memory — never its
 * storage link — with "שתף" (sends the file itself), "הורד" and "סגור". Images are shown on every
 * device; PDFs in a frame on wide screens, and as a file card on phones (their browsers do not draw
 * PDFs inside a page), where "פתח" opens the in-memory copy.
 */
const noSubscribe = () => () => {};

export default function StoredFileViewer() {
  const [req, setReq] = useState<FileViewerRequest | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const canShare = useSyncExternalStore(noSubscribe, canShareFiles, () => false);
  const loadId = useRef(0);
  const blobRef = useRef<string | null>(null);

  // Opening (from any card) starts loading the file; closing drops it.
  useEffect(() => setFileViewerListener((r) => {
    const id = ++loadId.current;
    setReq(r); setFile(null); setBlobUrl(null); setError(''); setActionError('');
    fetchStoredFile(r.path)
      .then((f) => {
        if (id !== loadId.current) return;
        const url = URL.createObjectURL(f);
        blobRef.current = url;
        setFile(f);
        setBlobUrl(url);
      })
      .catch((e) => { if (id === loadId.current) setError(toUserMessage(e, 'לא ניתן לפתוח את המסמך — נסה שוב.')); });
  }), []);

  const close = useCallback(() => {
    loadId.current++;
    const u = blobRef.current;
    blobRef.current = null;
    if (u) setTimeout(() => URL.revokeObjectURL(u), 60_000); // a tab opened with "פתח" may still be reading it
    setReq(null); setFile(null); setBlobUrl(null);
  }, []);

  const open = !!req;
  useEffect(() => {
    if (!open) return;
    const body = document.body;
    const prevOverflow = body.style.overflow;
    body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => { body.style.overflow = prevOverflow; window.removeEventListener('keydown', onKey); };
  }, [open, close]);

  if (!req) return null;

  const isImage = !!file?.type.startsWith('image/');
  const isPdf = file?.type === 'application/pdf';

  async function handleShare() {
    if (!file) return;
    setActionError('');
    try {
      const outcome = await shareFile(file);
      if (outcome === 'needs-tap') setActionError('לחץ שוב על "שתף" כדי לשלוח.');
    } catch (e) {
      setActionError(toUserMessage(e, 'השיתוף נכשל — נסה שוב.'));
    }
  }

  function handleDownload() {
    if (!file || !blobUrl) return;
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = file.name;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  const btn = 'shrink-0 px-3 py-2 text-sm font-medium rounded-lg disabled:opacity-50';
  return (
    <div role="dialog" aria-modal="true" aria-label={req.title || 'תצוגת מסמך'}
      className="fixed inset-0 z-[70] flex flex-col bg-gray-900/95" dir="rtl">
      <div className="flex items-center gap-2 bg-white border-b border-gray-200 px-3 py-2"
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
        <p className="flex-1 min-w-0 text-sm font-semibold text-gray-900 truncate">{req.title || file?.name || 'מסמך'}</p>
        {canShare && (
          <button type="button" onClick={handleShare} disabled={!file} className={`${btn} bg-orange-500 text-white hover:bg-orange-600`}>
            שתף
          </button>
        )}
        <button type="button" onClick={handleDownload} disabled={!file} className={`${btn} border border-gray-300 text-gray-700 hover:bg-gray-50`}>
          הורד
        </button>
        <button type="button" onClick={close} autoFocus className={`${btn} bg-gray-900 text-white`}>
          סגור ✕
        </button>
      </div>
      {actionError && <p role="alert" className="bg-red-50 text-red-700 text-sm px-4 py-2">{actionError}</p>}

      <div className="flex-1 overflow-auto flex items-start justify-center">
        {error ? (
          <p role="alert" className="m-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        ) : !file || !blobUrl ? (
          <p className="m-6 text-sm text-gray-200">טוען את המסמך...</p>
        ) : isImage ? (
          // eslint-disable-next-line @next/next/no-img-element -- in-memory file
          <img src={blobUrl} alt={req.title || file.name} className="max-w-full h-auto bg-white" />
        ) : (
          <>
            {isPdf && <iframe src={blobUrl} title={req.title || file.name} className="hidden sm:block w-full h-full min-h-[80vh] bg-white border-0" />}
            <div className={`${isPdf ? 'sm:hidden ' : ''}m-6 flex flex-col items-center gap-4 rounded-xl bg-white px-6 py-8 text-center`}>
              <div className="text-5xl" aria-hidden="true">📄</div>
              <p className="text-sm text-gray-800 break-all">{file.name}</p>
              <a href={blobUrl} target="_blank" rel="noopener noreferrer"
                className="px-6 py-3 bg-gray-900 text-white text-sm font-medium rounded-lg">
                פתח את המסמך
              </a>
              {canShare && <p className="text-xs text-gray-500">לשליחה בוואטסאפ או במייל — &quot;שתף&quot; למעלה שולח את הקובץ עצמו.</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
