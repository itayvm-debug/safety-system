import type { createServiceClient } from '@/lib/supabase/server';
import { optionalText } from '@/lib/validation/fields';

type Supabase = ReturnType<typeof createServiceClient>;

export type SiteValues = { name?: string; address?: string | null; manager_id?: string | null; is_active?: boolean };

/**
 * Site fields. `creating` requires a name. manager_id must be an active, non-archived worker of the
 * same company marked as a responsible site manager (never trusted from the client).
 */
export async function validateSiteInput(
  supabase: Supabase, companyId: string, body: Record<string, unknown>, creating: boolean,
): Promise<{ ok: true; values: SiteValues } | { ok: false; error: string }> {
  const values: SiteValues = {};
  if (creating || 'name' in body) {
    const name = optionalText(body.name, 'שם האתר', 200);
    if (!name.ok) return name;
    if (!name.value || name.value.length < 2) return { ok: false, error: 'יש למלא שם אתר' };
    values.name = name.value;
  }
  if ('address' in body) {
    const address = optionalText(body.address, 'כתובת', 300);
    if (!address.ok) return address;
    values.address = address.value;
  }
  if ('manager_id' in body) {
    const raw = body.manager_id;
    if (raw === null || raw === '' || raw === undefined) {
      values.manager_id = null;
    } else {
      if (typeof raw !== 'string') return { ok: false, error: 'מנהל העבודה לא נמצא' };
      const { data } = await supabase
        .from('workers')
        .select('id')
        .eq('id', raw)
        .eq('company_id', companyId)
        .eq('is_responsible_site_manager', true)
        .eq('is_archived', false)
        .maybeSingle();
      if (!data) return { ok: false, error: 'מנהל העבודה לא נמצא' };
      values.manager_id = raw;
    }
  }
  if ('is_active' in body) {
    if (typeof body.is_active !== 'boolean') return { ok: false, error: 'ערך לא תקין בשדה פעיל' };
    values.is_active = body.is_active;
  }
  return { ok: true, values };
}

/** The board created with every new site. */
export const DEFAULT_BOARD_NAME = 'לוח חשמל ראשי';

/** Name of an item on the site ("חזית צפונית"). */
export function itemName(value: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const text = optionalText(value, 'השם', 120);
  if (!text.ok) return text;
  return text.value ? { ok: true, value: text.value } : { ok: false, error: 'יש לתת שם לזיהוי באתר' };
}
