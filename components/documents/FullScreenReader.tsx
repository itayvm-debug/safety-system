'use client';

import { useEffect, type ReactNode } from 'react';

/** Full-screen reading inside the app, with a close button and the step's own "continue" at the bottom. */
export default function FullScreenReader({ title, continueLabel, onContinue, onClose, children }: {
  title: string;
  continueLabel: string;
  onContinue: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  // Lock background scroll and allow Escape while the reader is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label={title}
      className="fixed inset-0 z-[60] flex flex-col bg-gray-100" dir="rtl">
      <div className="flex items-center justify-between gap-2 bg-white border-b border-gray-200 px-4 py-3"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
        <p className="text-sm font-semibold text-gray-900 truncate">{title}</p>
        <button type="button" onClick={onClose} autoFocus
          className="shrink-0 px-4 py-2 bg-gray-900 text-white text-sm font-medium rounded-lg">
          סגור ✕
        </button>
      </div>
      <div className="flex-1 overflow-auto">{children}</div>
      <div className="bg-white border-t border-gray-200 px-4 py-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <button type="button" onClick={() => { onClose(); onContinue(); }}
          className="w-full py-3 bg-orange-500 text-white text-sm font-semibold rounded-lg">
          {continueLabel}
        </button>
      </div>
    </div>
  );
}
