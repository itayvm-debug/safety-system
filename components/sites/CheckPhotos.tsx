'use client';

/** Photos added to a site check: shrunk and uploaded at once, shown small, and printed in the signed document. */
import { useRef, useState } from 'react';
import { prepareUploadFile, uploadFile, UploadError } from '@/lib/uploads/client-upload';
import { toUserMessage } from '@/lib/http/user-messages';
import { MAX_CHECK_PHOTOS } from '@/lib/compliance/site-checks';

export interface CheckPhoto { path: string; url: string }

export default function CheckPhotos({ photos, onChange, onBusy, label }: {
  photos: CheckPhoto[]; onChange: (update: (prev: CheckPhoto[]) => CheckPhoto[]) => void; onBusy: (busy: boolean) => void; label: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function add(files: File[]) {
    const room = MAX_CHECK_PHOTOS - photos.length;
    setError(files.length > room ? `אפשר לצרף עד ${MAX_CHECK_PHOTOS} תמונות.` : '');
    setBusy(true); onBusy(true);
    try {
      for (const raw of files.slice(0, room)) {
        const file = await prepareUploadFile(raw);
        if (!file.type.startsWith('image/')) throw new UploadError('אפשר לצרף כאן רק תמונות.');
        const path = await uploadFile(file, 'documents');
        onChange((prev) => [...prev, { path, url: URL.createObjectURL(file) }]);
      }
    } catch (e) {
      setError(e instanceof UploadError ? e.message : toUserMessage(e, 'העלאת התמונה נכשלה. נסה שוב.'));
    } finally {
      setBusy(false); onBusy(false);
    }
  }

  return (
    <div>
      <span className="block text-xs text-gray-500 mb-1">{label}</span>
      <div className="flex flex-wrap items-center gap-2">
        {photos.map((p, i) => (
          <span key={p.path} className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview (blob:) */}
            <img src={p.url} alt={`תמונה ${i + 1}`} className="h-16 w-16 rounded-lg border border-gray-200 object-cover" />
            <button type="button" aria-label={`הסר תמונה ${i + 1}`} onClick={() => onChange((prev) => prev.filter((x) => x.path !== p.path))}
              className="absolute -top-2 -left-2 h-6 w-6 rounded-full border border-gray-300 bg-white text-sm leading-none text-gray-600">×</button>
          </span>
        ))}
        {photos.length < MAX_CHECK_PHOTOS && (
          <button type="button" disabled={busy} onClick={() => input.current?.click()}
            className="h-16 rounded-lg border border-dashed border-gray-300 px-3 text-sm text-gray-600 hover:border-orange-300 disabled:opacity-50">
            {busy ? 'מעלה...' : '+ צלם או בחר תמונה'}
          </button>
        )}
        <input ref={input} type="file" accept="image/*" multiple className="hidden" tabIndex={-1} aria-label={label}
          onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) void add(files); }} />
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
