'use client';

/** The signer's certificate (photo or PDF): a new file, or the one saved on an earlier check of the site. */
import { useRef, useState } from 'react';
import type { SiteCheck } from '@/types';
import { prepareUploadFile, uploadFile, UploadError } from '@/lib/uploads/client-upload';
import { toUserMessage } from '@/lib/http/user-messages';
import { formatDateIL } from '@/lib/utils/date';

/** file = null: saved earlier, fetched only when the document is made. */
export interface Certificate { path: string; label: string; file: File | null }

export default function CertificateField({ value, onChange, onBusy, saved = [], onUseSaved }: {
  value: Certificate | null; onChange: (c: Certificate | null) => void; onBusy: (busy: boolean) => void;
  /** Earlier checks with a certificate, one per file */
  saved?: SiteCheck[]; onUseSaved?: (c: SiteCheck) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function add(raw: File) {
    setError(''); setBusy(true); onBusy(true);
    try {
      const file = await prepareUploadFile(raw);
      onChange({ path: await uploadFile(file, 'documents'), label: raw.name, file });
    } catch (e) {
      setError(e instanceof UploadError ? e.message : toUserMessage(e, 'העלאת התעודה נכשלה. נסה שוב.'));
    } finally {
      setBusy(false); onBusy(false);
    }
  }

  return (
    <div>
      <span className="block text-xs text-gray-500 mb-1">תעודה או רישיון של הבודק: תמונה או PDF (רשות)</span>
      {value ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-800">
          <span className="min-w-0 truncate">התעודה צורפה: {value.label}</span>
          <button type="button" onClick={() => onChange(null)} className="shrink-0 text-gray-600">הסר</button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => input.current?.click()}
            className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-sm text-gray-600 hover:border-orange-300 disabled:opacity-50">
            {busy ? 'מעלה...' : '+ צרף תעודה'}
          </button>
          {saved.map((c) => (
            <button key={c.id} type="button" disabled={busy} onClick={() => onUseSaved?.(c)}
              className="rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 hover:border-orange-300 disabled:opacity-50">
              התעודה של {c.signer_name} (מ-{formatDateIL(c.performed_at)})
            </button>
          ))}
        </div>
      )}
      <input ref={input} type="file" accept="image/*,application/pdf" className="hidden" tabIndex={-1} aria-label="תעודה או רישיון של הבודק"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void add(f); }} />
      {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
