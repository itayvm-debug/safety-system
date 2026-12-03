/**
 * Duplicate ID / passport within the active company.
 *
 * Owner report 2026-12-03: editing a worker's passport said "עובד עם מזהה זה כבר קיים בחברה" with no
 * name. The number belonged to a third, inactive worker (hidden from the default list), so the owner
 * thought the check was still seeing a worker he had just deleted. Within the same company the name
 * and status are the company's own data, so the message names the worker and where to find them.
 * Never say "במערכת", and never look outside the company (multi-tenant isolation).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export interface DuplicateWorker {
  id: string;
  full_name: string | null;
  is_active: boolean | null;
  is_archived: boolean | null;
}

/** Generic message — the DB unique-index fallback, where the other row is not looked up. */
export const DUPLICATE_WORKER_FALLBACK = 'עובד עם מזהה זה כבר קיים בחברה';

export function duplicateWorkerMessage(w: DuplicateWorker, isForeign: boolean): string {
  const what = isForeign ? 'מספר הדרכון' : 'מספר תעודת הזהות';
  const name = (w.full_name ?? '').trim() || 'ללא שם';
  const where = w.is_archived
    ? ' — העובד בארכיון (מסך העובדים ← ארכיון)'
    : w.is_active === false
      ? ' — העובד לא פעיל (מסך העובדים ← "הצג לא פעילים")'
      : '';
  return `${what} הזה כבר רשום בחברה אצל העובד "${name}"${where}. אם זה אותו אדם — תקן או מחק את הרשומה הכפולה.`;
}

/** The other worker in this company with the same identity value (excluding `excludeId`), or null. */
export async function findCompanyDuplicate(
  supabase: SupabaseClient,
  companyId: string,
  { isForeign, value, excludeId }: { isForeign: boolean; value: string; excludeId?: string },
): Promise<DuplicateWorker | null> {
  let q = supabase
    .from('workers')
    .select('id, full_name, is_active, is_archived')
    .eq(isForeign ? 'passport_number' : 'national_id', value)
    .eq('company_id', companyId);
  if (excludeId) q = q.neq('id', excludeId);
  const { data } = await q.limit(1).maybeSingle();
  return (data as DuplicateWorker | null) ?? null;
}
