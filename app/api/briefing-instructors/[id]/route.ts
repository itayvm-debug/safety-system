import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { SIGNED_LOCKED_MESSAGE, validateInstructorInput } from '@/lib/briefings/instructors';

type Params = { params: Promise<{ id: string }> };

const TEXT_FIELDS = ['full_name', 'id_number', 'role', 'experience', 'training', 'other_qualifications', 'phone', 'email', 'other_topics'];

async function loadOwn(id: string, companyId: string) {
  const supabase = createServiceClient();
  const { data } = await supabase
    .from('briefing_instructors')
    .select('id, signed_at')
    .eq('id', id)
    .eq('company_id', companyId)
    .maybeSingle();
  return { supabase, existing: data as { id: string; signed_at: string | null } | null };
}

/**
 * { is_active } — activate / deactivate (always allowed).
 * Declaration details — only while the declaration is unsigned: a signed declaration is a signed
 * document and is never changed.
 */
export async function PATCH(request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { id } = await params;

  const jsonIn = await readJsonObject(request, TEXT_FIELDS);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;

  const { supabase, existing } = await loadOwn(id, context.companyId);
  if (!existing) return NextResponse.json({ error: 'המדריך לא נמצא' }, { status: 404 });

  let update: Record<string, unknown>;
  if (Object.keys(body).length === 1 && 'is_active' in body) {
    if (typeof body.is_active !== 'boolean') return NextResponse.json({ error: 'ערך לא תקין' }, { status: 400 });
    update = { is_active: body.is_active };
  } else {
    if (existing.signed_at) return NextResponse.json({ error: SIGNED_LOCKED_MESSAGE }, { status: 409 });
    const input = validateInstructorInput(body);
    if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
    update = input.values;
  }

  const { data, error: dbError } = await supabase
    .from('briefing_instructors')
    .update({ ...update, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('company_id', context.companyId)
    .select()
    .single();
  if (dbError) return serverErrorResponse(dbError, '/api/briefing-instructors/[id]');
  return NextResponse.json(data);
}

/** Only an unsigned draft is deleted; a signed declaration is kept (deactivate it instead). */
export async function DELETE(_request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { id } = await params;

  const { supabase, existing } = await loadOwn(id, context.companyId);
  if (!existing) return NextResponse.json({ error: 'המדריך לא נמצא' }, { status: 404 });
  if (existing.signed_at) {
    return NextResponse.json({ error: 'הצהרה חתומה אינה נמחקת — אפשר להשבית את המדריך.' }, { status: 409 });
  }

  const { error: dbError } = await supabase
    .from('briefing_instructors')
    .delete()
    .eq('id', id)
    .eq('company_id', context.companyId)
    .is('signed_at', null);
  if (dbError) return serverErrorResponse(dbError, '/api/briefing-instructors/[id]');
  return NextResponse.json({ success: true });
}
