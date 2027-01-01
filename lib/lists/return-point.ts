/**
 * חזרה מכרטיס לרשימה אל אותו מקום (בקשת בעלים 2027-01-01).
 * נשמר בלחיצה על שורה ונקרא פעם אחת בפתיחת הרשימה. sessionStorage — לטאב הזה בלבד;
 * נמחק ב-clearAllSnapshots (כניסה, יציאה, החלפת חברה), כי החיפוש יכול להכיל שם או ת"ז.
 */
export const RETURN_PREFIX = 'safedoc_return_';
const MAX_AGE_MS = 60 * 60 * 1000;

export interface ReturnPoint<V> {
  /** The row that was opened. */
  id: string;
  /** Where the row was on the screen, px from the top of the viewport. */
  top: number;
  /** Search and filters as they were. */
  view: V;
}

export function saveReturnPoint<V>(list: string, point: ReturnPoint<V>): void {
  try {
    sessionStorage.setItem(RETURN_PREFIX + list, JSON.stringify({ ...point, ts: Date.now() }));
  } catch {
    // storage unavailable — the list just opens at the top
  }
}

/** Reads and removes: a later visit that did not start from a row opens normally. */
export function takeReturnPoint<V>(list: string): ReturnPoint<V> | null {
  try {
    const raw = sessionStorage.getItem(RETURN_PREFIX + list);
    if (!raw) return null;
    sessionStorage.removeItem(RETURN_PREFIX + list);
    const p = JSON.parse(raw) as ReturnPoint<V> & { ts: number };
    if (!p.id || !p.view || !(Date.now() - p.ts <= MAX_AGE_MS)) return null;
    return { id: p.id, top: p.top, view: p.view };
  } catch {
    return null;
  }
}

export function clearReturnPoints(): void {
  try {
    Object.keys(sessionStorage).filter((k) => k.startsWith(RETURN_PREFIX)).forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // storage unavailable — nothing to clear
  }
}
