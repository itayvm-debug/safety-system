/**
 * Shared list search (owner request 2026-12-08): "אחמד עמשה" must find "אחמד מחמוד עמשה".
 * The query is split into words; every word must appear somewhere in the fields, in any order.
 * Case-insensitive; geresh/quote variants (ג'אסם / ג׳אסם) are ignored.
 */
const QUOTES = /[׳״'"`´‘’“”]/g;

export function normalizeSearchText(value: string): string {
  return value.toLowerCase().replace(QUOTES, '').replace(/\s+/g, ' ').trim();
}

export function searchTokens(query: string | null | undefined): string[] {
  return normalizeSearchText(query ?? '').split(' ').filter(Boolean);
}

/** True when the query is empty, or every word in it appears in one of the fields. */
export function matchesSearch(
  query: string | null | undefined,
  fields: ReadonlyArray<string | null | undefined>,
): boolean {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return true;
  const haystack = normalizeSearchText(fields.filter(Boolean).join(' '));
  return tokens.every((t) => haystack.includes(t));
}
