import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getCurrentCompanyContext, requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { withLatestChecks } from '@/lib/compliance/site-loader';
import { SITE_SELECT } from '@/lib/compliance/annotate';
import { DEFAULT_BOARD_NAME, validateSiteInput } from '@/lib/compliance/site-input';

/** The company's sites with their checks (active and inactive). */
export async function GET() {
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;
  const supabase = createServiceClient();
  const { data, error: dbError } = await supabase
    .from('sites')
    .select(SITE_SELECT)
    .eq('company_id', context.companyId)
    .order('name');
  if (dbError) return serverErrorResponse(dbError, '/api/sites');
  try {
    return NextResponse.json(await withLatestChecks(supabase, context.companyId, data));
  } catch (e) {
    return serverErrorResponse(e, '/api/sites');
  }
}

export async function POST(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const jsonIn = await readJsonObject(request, ['name', 'address', 'manager_id']);
  if (!jsonIn.ok) return jsonIn.error;

  const supabase = createServiceClient();
  const input = await validateSiteInput(supabase, context.companyId, jsonIn.body, true);
  if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });

  const { data, error: dbError } = await supabase
    .from('sites')
    .insert({ ...input.values, company_id: context.companyId, created_by: context.userId })
    .select(SITE_SELECT)
    .single();
  if (dbError) return serverErrorResponse(dbError, '/api/sites');

  // Every building site has a temporary electrical board — its checks are required from day one.
  const site = data as unknown as { id: string };
  const { data: board, error: itemError } = await supabase
    .from('site_items')
    .insert({ company_id: context.companyId, site_id: site.id, kind: 'electrical_board', name: DEFAULT_BOARD_NAME, is_active: true, created_by: context.userId })
    .select()
    .single();
  if (itemError) {
    await supabase.from('sites').delete().eq('id', site.id).eq('company_id', context.companyId);
    return serverErrorResponse(itemError, '/api/sites');
  }
  return NextResponse.json({ ...site, site_items: [board], site_checks: [] });
}
