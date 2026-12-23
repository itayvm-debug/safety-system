import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { dateField, optionalText } from '@/lib/validation/fields';
import { siteCheckExpiry, siteCheckType, validAnswers } from '@/lib/compliance/site-checks';
import { freshUploadPath, FILE_REQUIRED_MESSAGE } from '@/lib/compliance/files';

type Params = { params: Promise<{ id: string }> };

/** Records a site document / check. The expiry is computed here from the type's interval. */
export async function POST(request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;
  const { id: siteId } = await params;

  const jsonIn = await readJsonObject(request, ['check_type', 'performed_at', 'file_url', 'notes', 'item_id', 'method', 'signer_name', 'signer_license']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;

  const type = siteCheckType(body.check_type ?? '');
  if (!type) return NextResponse.json({ error: 'סוג המסמך לא תקין' }, { status: 400 });
  const performed = dateField(body.performed_at, 'תאריך', { required: true, notFuture: true, notBefore: '2000-01-01' });
  if (!performed.ok) return NextResponse.json({ error: performed.error }, { status: 400 });
  const notes = optionalText(body.notes, 'הערות', 1000);
  if (!notes.ok) return NextResponse.json({ error: notes.error }, { status: 400 });
  const file = freshUploadPath(body.file_url, companyId);
  if (!file) return NextResponse.json({ error: FILE_REQUIRED_MESSAGE }, { status: 400 });

  // Signed in the app: the role comes from the check type, the name and licence from the form.
  const signed = body.method === 'signed';
  if (signed && !type.sign) return NextResponse.json({ error: 'לבדיקה הזו יש להעלות מסמך.' }, { status: 400 });
  if (signed && !validAnswers(type, body.answers)) return NextResponse.json({ error: 'אפשר לחתום רק אחרי שכל הסעיפים נבדקו ותקינים.' }, { status: 400 });
  const signerName = optionalText(body.signer_name, 'שם הבודק', 120);
  if (!signerName.ok) return NextResponse.json({ error: signerName.error }, { status: 400 });
  const signerLicense = optionalText(body.signer_license, 'מספר רישיון', 60);
  if (!signerLicense.ok) return NextResponse.json({ error: signerLicense.error }, { status: 400 });
  if (signed && !signerName.value) return NextResponse.json({ error: 'יש למלא שם בודק' }, { status: 400 });
  if (signed && type.sign!.license && !signerLicense.value) return NextResponse.json({ error: 'יש למלא מספר רישיון או תעודה' }, { status: 400 });

  const supabase = createServiceClient();
  const { data: site } = await supabase
    .from('sites').select('id').eq('id', siteId).eq('company_id', companyId).maybeSingle();
  if (!site) return NextResponse.json({ error: 'האתר לא נמצא' }, { status: 404 });

  // A check of a board / scaffold / excavation belongs to one item of this site, of the matching kind.
  let itemId: string | null = null;
  if (type.itemKind) {
    const { data: item } = body.item_id
      ? await supabase.from('site_items').select('id, kind, is_active').eq('id', body.item_id).eq('site_id', siteId).eq('company_id', companyId).maybeSingle()
      : { data: null };
    if (!item || (item as { kind: string }).kind !== type.itemKind) {
      return NextResponse.json({ error: 'לא נמצא הפריט באתר — רענן את הדף ונסה שוב.' }, { status: 400 });
    }
    itemId = (item as { id: string }).id;
  }

  const { data, error: dbError } = await supabase
    .from('site_checks')
    .insert({
      company_id: companyId,
      site_id: siteId,
      check_type: type.code,
      item_id: itemId,
      method: signed ? 'signed' : 'document',
      signer_name: signed ? signerName.value : null,
      signer_role: signed ? type.sign!.role : null,
      signer_license: signed ? signerLicense.value : null,
      performed_at: performed.value,
      expiry_date: siteCheckExpiry(type.code, performed.value!),
      file_url: file,
      notes: notes.value,
      created_by: context.userId,
    })
    .select()
    .single();
  if (dbError) return serverErrorResponse(dbError, '/api/sites/[id]/checks');
  return NextResponse.json(data);
}
