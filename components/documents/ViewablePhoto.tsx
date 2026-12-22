'use client';

import { openStoredFile } from '@/lib/storage/file-viewer';

/**
 * A photo thumbnail that opens the full photo in the in-app viewer (owner request 2026-12-22).
 * Used in the lists, where the row is itself a link: the tap must not also open the card.
 */
export default function ViewablePhoto({ src, path, title, className }: {
  src: string; path: string; title: string; className: string;
}) {
  return (
    <button
      type="button"
      aria-label={`צפייה בתמונה — ${title}`}
      title="צפייה בתמונה"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); openStoredFile(path, title); }}
      className="block shrink-0 cursor-zoom-in"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL, not optimizable */}
      <img src={src} alt="" className={className} />
    </button>
  );
}

/** The visible "צפה בתמונה" under the photo in a card. */
export function ViewPhotoLink({ path, title }: { path: string | null; title: string }) {
  if (!path) return null;
  return (
    <button type="button" onClick={() => openStoredFile(path, title)}
      className="mt-2 block w-full text-center text-xs font-medium text-orange-600 hover:text-orange-700">
      צפה בתמונה
    </button>
  );
}
