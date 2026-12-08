import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getCurrentCompanyContext, requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { SITE_SELECT } from '@/lib/compliance/annotate';
import { validateSiteInput } from '@/lib/compliance/site-input';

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
  return NextResponse.json(data ?? []);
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
  return NextResponse.json(data);
}
