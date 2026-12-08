import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { dateField, optionalText } from '@/lib/validation/fields';
import { isSiteCheckTypeCode, siteCheckExpiry } from '@/lib/compliance/site-checks';
import { freshUploadPath, FILE_REQUIRED_MESSAGE } from '@/lib/compliance/files';

type Params = { params: Promise<{ id: string }> };

/** Records a site document / check. The expiry is computed here from the type's interval. */
export async function POST(request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;
  const { id: siteId } = await params;

  const jsonIn = await readJsonObject(request, ['check_type', 'performed_at', 'file_url', 'notes']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;

  if (!isSiteCheckTypeCode(body.check_type)) return NextResponse.json({ error: 'סוג המסמך לא תקין' }, { status: 400 });
  const performed = dateField(body.performed_at, 'תאריך', { required: true, notFuture: true, notBefore: '2000-01-01' });
  if (!performed.ok) return NextResponse.json({ error: performed.error }, { status: 400 });
  const notes = optionalText(body.notes, 'הערות', 1000);
  if (!notes.ok) return NextResponse.json({ error: notes.error }, { status: 400 });
  const file = freshUploadPath(body.file_url, companyId);
  if (!file) return NextResponse.json({ error: FILE_REQUIRED_MESSAGE }, { status: 400 });

  const supabase = createServiceClient();
  const { data: site } = await supabase
    .from('sites').select('id').eq('id', siteId).eq('company_id', companyId).maybeSingle();
  if (!site) return NextResponse.json({ error: 'האתר לא נמצא' }, { status: 404 });

  const { data, error: dbError } = await supabase
    .from('site_checks')
    .insert({
      company_id: companyId,
      site_id: siteId,
      check_type: body.check_type,
      performed_at: performed.value,
      expiry_date: siteCheckExpiry(body.check_type, performed.value!),
      file_url: file,
      notes: notes.value,
      created_by: context.userId,
    })
    .select()
    .single();
  if (dbError) return serverErrorResponse(dbError, '/api/sites/[id]/checks');
  return NextResponse.json(data);
}
