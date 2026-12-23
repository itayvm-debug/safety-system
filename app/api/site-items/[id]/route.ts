import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { siteItemKind, type RecheckReason } from '@/lib/compliance/site-checks';
import { itemName } from '@/lib/compliance/site-input';

type Params = { params: Promise<{ id: string }> };

/** Rename, activate / deactivate, or report an event that requires a new check (null = reported by mistake). */
export async function PATCH(request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { id } = await params;
  const jsonIn = await readJsonObject(request, ['name', 'recheck_reason']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;

  const supabase = createServiceClient();
  const { data: item } = await supabase
    .from('site_items').select('id, kind, recheck_at, recheck_reason, reapprove_at, recheck_undo').eq('id', id).eq('company_id', context.companyId).maybeSingle();
  if (!item) return NextResponse.json({ error: 'הפריט לא נמצא' }, { status: 404 });

  const values: Record<string, unknown> = {};
  if (body.name !== undefined) {
    const name = itemName(body.name);
    if (!name.ok) return NextResponse.json({ error: name.error }, { status: 400 });
    values.name = name.value;
  }
  if (body.is_active !== undefined) {
    if (typeof body.is_active !== 'boolean') return NextResponse.json({ error: 'ערך לא תקין' }, { status: 400 });
    values.is_active = body.is_active;
  }
  if (body.recheck_reason === null) {
    // Undo of the last report only: an earlier, genuine report (a change, for example) stays in force.
    const undo = (item as { recheck_undo: Record<string, unknown> | null }).recheck_undo;
    if (!undo) return NextResponse.json({ error: 'אין דיווח שאפשר לבטל. רענן את הדף ונסה שוב.' }, { status: 409 });
    values.recheck_at = undo.recheck_at ?? null;
    values.recheck_reason = undo.recheck_reason ?? null;
    values.reapprove_at = undo.reapprove_at ?? null;
    values.recheck_undo = null;
  } else if (body.recheck_reason !== undefined) {
    const events = siteItemKind((item as { kind: string }).kind)?.events ?? [];
    if (!events.includes(body.recheck_reason as RecheckReason)) return NextResponse.json({ error: 'יש לבחור מה קרה' }, { status: 400 });
    const now = new Date().toISOString();
    const before = item as { recheck_at?: string | null; recheck_reason?: string | null; reapprove_at?: string | null };
    values.recheck_undo = { recheck_at: before.recheck_at ?? null, recheck_reason: before.recheck_reason ?? null, reapprove_at: before.reapprove_at ?? null };
    values.recheck_at = now;
    values.recheck_reason = body.recheck_reason;
    if (body.recheck_reason === 'change') values.reapprove_at = now;
  }
  if (Object.keys(values).length === 0) return NextResponse.json({ error: 'לא שונה אף פרט — אין מה לשמור.' }, { status: 400 });

  const { data, error: dbError } = await supabase
    .from('site_items').update(values).eq('id', id).eq('company_id', context.companyId).select().single();
  if (dbError) return serverErrorResponse(dbError, '/api/site-items/[id]');
  return NextResponse.json(data);
}

/** Only an item with no recorded checks — otherwise deactivate it (history is kept). */
export async function DELETE(_request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { id } = await params;
  const supabase = createServiceClient();
  const { data: item } = await supabase
    .from('site_items').select('id').eq('id', id).eq('company_id', context.companyId).maybeSingle();
  if (!item) return NextResponse.json({ error: 'הפריט לא נמצא' }, { status: 404 });
  const { count } = await supabase
    .from('site_checks').select('id', { count: 'exact', head: true }).eq('item_id', id).eq('company_id', context.companyId);
  if ((count ?? 1) > 0) return NextResponse.json({ error: 'לפריט יש בדיקות שמורות — אפשר להשבית אותו, לא למחוק.' }, { status: 409 });
  const { error: dbError } = await supabase.from('site_items').delete().eq('id', id).eq('company_id', context.companyId);
  if (dbError) return serverErrorResponse(dbError, '/api/site-items/[id]');
  return NextResponse.json({ ok: true });
}
