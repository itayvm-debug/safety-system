'use client';

import { useState, useRef, useCallback } from 'react';
import { uploadFile as uploadToStorage, UploadError, UPLOAD_MAX_LABEL, isUploadableFile, UNSUPPORTED_FILE_MESSAGE } from '@/lib/uploads/client-upload';
import { toUserMessage } from '@/lib/http/user-messages';

interface Props {
  folder: string;
  onUploaded: (path: string, fileName: string) => void;
  label?: string;
  currentFileName?: string;
  required?: boolean;
  disabled?: boolean;
  variant?: 'zone' | 'button';
  /** Accessible name of the upload control, e.g. "קובץ תדריך בטיחות". Falls back to label. */
  ariaLabel?: string;
}

/** A photo straight from a phone camera is fine — it is shrunk before upload (lib/uploads). */
const MAX_RAW_BYTES = 40 * 1024 * 1024;

export default function FileUploadZone({
  folder,
  onUploaded,
  label,
  currentFileName,
  required,
  disabled,
  variant = 'zone',
  ariaLabel,
}: Props) {
  const accessibleName = `העלאת ${ariaLabel ?? label ?? 'קובץ'}`;
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [uploadedName, setUploadedName] = useState(currentFileName ?? '');
  const inputRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback(async (raw: File) => {
    setError('');
    // Any photo is accepted (HEIC from an iPhone is converted); empty types are read from the extension.
    if (!isUploadableFile(raw)) {
      setError(UNSUPPORTED_FILE_MESSAGE);
      return;
    }
    if (raw.size > MAX_RAW_BYTES) {
      setError('הקובץ גדול מ-40MB ולא ניתן להעלות אותו. צלם את המסמך שוב או סרוק אותו ברזולוציה נמוכה יותר.');
      return;
    }

    setUploading(true);
    setProgress(raw.type.startsWith('image/') ? 'מכין ומעלה תמונה...' : 'מעלה...');
    try {
      const path = await uploadToStorage(raw, folder);
      setUploadedName(raw.name);
      onUploaded(path, raw.name);
    } catch (e) {
      setError(e instanceof UploadError ? e.message : toUserMessage(e, 'שגיאה בהעלאה — נסה שנית.'));
    } finally {
      setUploading(false);
      setProgress('');
    }
  }, [folder, onUploaded]);

  function handleInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = '';
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  }

  const uploaded = !!uploadedName;

  if (variant === 'button') {
    return (
      <span
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) processFile(f); }}
      >
        <button
          type="button"
          onClick={() => !disabled && !uploading && inputRef.current?.click()}
          disabled={disabled || uploading}
          aria-label={accessibleName}
          className={`text-sm px-3 py-1.5 border rounded-lg text-gray-500 hover:bg-gray-50 disabled:opacity-50 transition-colors ${dragOver ? 'border-orange-400 bg-orange-50 text-orange-600' : 'border-gray-200'}`}
        >
          {uploading ? progress : dragOver ? 'שחרר כאן' : uploaded ? 'החלף מסמך' : 'העלה מסמך'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="hidden"
          onChange={handleInput}
          disabled={disabled || uploading}
          aria-label={accessibleName}
          tabIndex={-1}
        />
        {error && <span role="alert" className="text-xs text-red-600 block mt-1">{error}</span>}
      </span>
    );
  }

  return (
    <div className="space-y-1.5">
      {label && (
        <label className="text-xs text-gray-500 font-medium">
          {label}{required && <span className="text-red-500 mr-1">*</span>}
        </label>
      )}

      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => !disabled && !uploading && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled && !uploading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={accessibleName}
        aria-disabled={disabled || uploading || undefined}
        className={`
          relative flex flex-col items-center justify-center gap-2
          border-2 border-dashed rounded-xl px-4 py-5 transition-all cursor-pointer
          ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
          ${dragOver ? 'border-orange-400 bg-orange-50' : uploaded ? 'border-green-300 bg-green-50' : 'border-gray-200 bg-gray-50 hover:border-orange-300 hover:bg-orange-50'}
        `}
      >
        {uploading ? (
          <>
            <svg className="w-6 h-6 text-orange-400 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
            <span className="text-sm text-orange-500 font-medium">{progress}</span>
          </>
        ) : uploaded ? (
          <>
            <svg className="w-6 h-6 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="text-sm text-green-700 font-medium text-center break-all">{uploadedName}</span>
            <span className="text-xs text-gray-400">לחץ להחלפת הקובץ</span>
          </>
        ) : (
          <>
            <svg className="w-7 h-7 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            <span className="text-sm text-gray-500 text-center">
              גרור לכאן או <span className="text-orange-500 font-medium">בחר קובץ</span>
            </span>
            <span className="text-xs text-gray-400">תמונה (מוקטנת אוטומטית) או PDF עד {UPLOAD_MAX_LABEL}</span>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="hidden"
          onChange={handleInput}
          disabled={disabled || uploading}
          aria-label={accessibleName}
          tabIndex={-1}
        />
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
      )}
    </div>
  );
}
