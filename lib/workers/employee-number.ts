/**
 * מספר עובד — המספר הפנימי של החברה (בקשת בעלים 2026-12-22). רשות.
 * נשאר קבוע גם כשהדרכון מתחלף, ולכן הוא לא מחליף את הת"ז/דרכון אלא נוסף אליהם.
 * ייחודי בתוך החברה (אינדקס workers_company_employee_number_unique); מותר שיחזור בחברה אחרת.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { optionalText, type FieldResult } from '@/lib/validation/fields';
import type { DuplicateWorker } from './duplicate';

export const EMPLOYEE_NUMBER_LABEL = 'מספר עובד';
export const EMPLOYEE_NUMBER_MAX = 20;
export const EMPLOYEE_NUMBER_TAKEN = 'מספר העובד הזה כבר רשום בחברה אצל עובד אחר — בחר מספר אחר.';

export function employeeNumberField(value: unknown): FieldResult {
  return optionalText(value, EMPLOYEE_NUMBER_LABEL, EMPLOYEE_NUMBER_MAX);
}

export function isEmployeeNumberConflict(error: { code?: string; message?: string }): boolean {
  return error.code === '23505' && (error.message ?? '').includes('employee_number');
}

/** The other worker of this company who already has the number, or null. */
export async function findEmployeeNumberOwner(
  supabase: SupabaseClient, companyId: string, value: string, excludeId?: string,
): Promise<DuplicateWorker | null> {
  let q = supabase.from('workers').select('id, full_name, is_active, is_archived')
    .eq('employee_number', value).eq('company_id', companyId);
  if (excludeId) q = q.neq('id', excludeId);
  const { data } = await q.limit(1).maybeSingle();
  return (data as DuplicateWorker | null) ?? null;
}

export function employeeNumberTakenMessage(w: DuplicateWorker): string {
  const name = (w.full_name ?? '').trim() || 'ללא שם';
  const where = w.is_archived ? ' (בארכיון)' : w.is_active === false ? ' (לא פעיל)' : '';
  return `מספר העובד הזה כבר רשום בחברה אצל "${name}"${where} — בחר מספר אחר.`;
}

export function isExactEmployeeNumber(w: { employee_number?: string | null }, query: string | undefined): boolean {
  const q = (query ?? '').trim().toLowerCase();
  return !!q && (w.employee_number ?? '').toLowerCase() === q;
}

/** חיפוש "12" מוצא גם ת"ז שמכילה 12 — מי שזה בדיוק מספר העובד שלו מופיע ראשון. הסדר האחר נשמר. */
export function exactEmployeeNumberFirst<W extends { employee_number?: string | null }>(list: W[], query: string | undefined): W[] {
  const exact = list.filter((w) => isExactEmployeeNumber(w, query));
  return exact.length === 0 ? list : [...exact, ...list.filter((w) => !isExactEmployeeNumber(w, query))];
}
