import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { isSiteItemKind } from '@/lib/compliance/site-checks';
import { itemName } from '@/lib/compliance/site-input';

type Params = { params: Promise<{ id: string }> };

/** Adds something on the site that has checks of its own (a board, a scaffold facade, an excavation). */
export async function POST(request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;
  const { id: siteId } = await params;
  const jsonIn = await readJsonObject(request, ['kind', 'name']);
  if (!jsonIn.ok) return jsonIn.error;
  if (!isSiteItemKind(jsonIn.body.kind)) return NextResponse.json({ error: 'יש לבחור מה להוסיף' }, { status: 400 });
  const name = itemName(jsonIn.body.name);
  if (!name.ok) return NextResponse.json({ error: name.error }, { status: 400 });

  const supabase = createServiceClient();
  const { data: site } = await supabase
    .from('sites').select('id').eq('id', siteId).eq('company_id', companyId).maybeSingle();
  if (!site) return NextResponse.json({ error: 'האתר לא נמצא' }, { status: 404 });

  const { data, error: dbError } = await supabase
    .from('site_items')
    .insert({ company_id: companyId, site_id: siteId, kind: jsonIn.body.kind, name: name.value, is_active: true, created_by: context.userId })
    .select()
    .single();
  if (dbError) return serverErrorResponse(dbError, '/api/sites/[id]/items');
  return NextResponse.json(data);
}
