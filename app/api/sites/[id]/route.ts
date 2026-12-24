import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getCurrentCompanyContext, requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { withCheckHistory } from '@/lib/compliance/site-loader';
import { SITE_SELECT } from '@/lib/compliance/annotate';
import { validateSiteInput } from '@/lib/compliance/site-input';

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;
  const { id } = await params;
  const supabase = createServiceClient();
  const { data, error: dbError } = await supabase
    .from('sites').select(SITE_SELECT).eq('id', id).eq('company_id', context.companyId).maybeSingle();
  if (dbError) return serverErrorResponse(dbError, '/api/sites/[id]');
  if (!data) return NextResponse.json({ error: 'האתר לא נמצא' }, { status: 404 });
  try {
    // The company's name and logo are printed on checks signed in the app; no logo = the name alone
    const [site, company] = await Promise.all([
      withCheckHistory(supabase, context.companyId, data),
      supabase.from('companies').select('logo_url').eq('id', context.companyId).maybeSingle(),
    ]);
    if (company.error) console.error('[sites] logo lookup failed');
    return NextResponse.json({ ...site, company_name: context.companyName, company_logo: (company.data as { logo_url?: string | null } | null)?.logo_url ?? null });
  } catch (e) {
    return serverErrorResponse(e, '/api/sites/[id]');
  }
}

/** Edit name / address / manager, or activate / deactivate. */
export async function PATCH(request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { id } = await params;
  const jsonIn = await readJsonObject(request, ['name', 'address', 'manager_id']);
  if (!jsonIn.ok) return jsonIn.error;

  const supabase = createServiceClient();
  const input = await validateSiteInput(supabase, context.companyId, jsonIn.body, false);
  if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
  if (Object.keys(input.values).length === 0) return NextResponse.json({ error: 'לא שונה אף פרט — אין מה לשמור.' }, { status: 400 });

  const { data, error: dbError } = await supabase
    .from('sites')
    .update({ ...input.values, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('company_id', context.companyId)
    .select(SITE_SELECT)
    .maybeSingle();
  if (dbError) return serverErrorResponse(dbError, '/api/sites/[id]');
  if (!data) return NextResponse.json({ error: 'האתר לא נמצא' }, { status: 404 });
  return NextResponse.json(data);
}

/** Only a site with no recorded checks may be deleted — otherwise deactivate it (history is kept). */
export async function DELETE(_request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { id } = await params;
  const supabase = createServiceClient();
  const { data: site } = await supabase
    .from('sites').select('id').eq('id', id).eq('company_id', context.companyId).maybeSingle();
  if (!site) return NextResponse.json({ error: 'האתר לא נמצא' }, { status: 404 });
  const { count } = await supabase
    .from('site_checks').select('id', { count: 'exact', head: true }).eq('site_id', id).eq('company_id', context.companyId);
  if ((count ?? 1) > 0) {
    return NextResponse.json({ error: 'לאתר יש מסמכים שמורים — אפשר להשבית אותו, לא למחוק.' }, { status: 409 });
  }
  const { error: dbError } = await supabase.from('sites').delete().eq('id', id).eq('company_id', context.companyId);
  if (dbError) return serverErrorResponse(dbError, '/api/sites/[id]');
  return NextResponse.json({ ok: true });
}
