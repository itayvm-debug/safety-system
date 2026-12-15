import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { addYears } from 'date-fns';
import { validateFileFields, cleanupAfterChange } from '@/lib/storage/file-paths';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';

export async function POST(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;

  const jsonIn = await readJsonObject(request, ['conducted_by']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;
  const { worker_id, language, conducted_by, file_url, signature_url } = body;

  if (!worker_id) return NextResponse.json({ error: 'לא צוין איזה עובד — רענן את הדף ונסה שוב.' }, { status: 400 });
  if (!language)  return NextResponse.json({ error: 'שפה נדרשת' }, { status: 400 });

  const supabase = createServiceClient();

  // Verify worker belongs to this company
  const { data: worker } = await supabase
    .from('workers')
    .select('id')
    .eq('id', worker_id)
    .eq('company_id', companyId)
    .maybeSingle();

  if (!worker) return NextResponse.json({ error: 'עובד לא נמצא' }, { status: 404 });

  // P1·1 — the client may only attach files issued to / owned by this company
  const fileCheck = await validateFileFields(supabase, companyId, { file_url, signature_url });
  if (!fileCheck.ok) return fileCheck.error;

  const issued_at = new Date();
  const expires_at = addYears(issued_at, 1);

  const { data, error: dbError } = await supabase
    .from('height_restrictions')
    .insert({
      worker_id,
      language,
      conducted_by: conducted_by?.trim() || null,
      file_url: fileCheck.values.file_url ?? null,
      signature_url: fileCheck.values.signature_url ?? null,
      issued_at: issued_at.toISOString(),
      expires_at: expires_at.toISOString(),
    })
    .select()
    .single();

  if (dbError) return serverErrorResponse(dbError, '/api/height-restrictions');
  return NextResponse.json(data, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;

  const jsonIn = await readJsonObject(request);
  if (!jsonIn.ok) return jsonIn.error;
  const { restriction_id } = jsonIn.body;
  if (!restriction_id) return NextResponse.json({ error: 'לא צוין איזה איסור עבודה בגובה — רענן את הדף ונסה שוב.' }, { status: 400 });

  const supabase = createServiceClient();

  // Verify the restriction's worker belongs to this company
  const { data: rec } = await supabase
    .from('height_restrictions')
    .select('worker_id, file_url, signature_url')
    .eq('id', restriction_id)
    .single();

  if (!rec) return NextResponse.json({ error: 'הגבלה לא נמצאה' }, { status: 404 });

  const { data: worker } = await supabase
    .from('workers')
    .select('id')
    .eq('id', rec.worker_id)
    .eq('company_id', companyId)
    .maybeSingle();

  if (!worker) return NextResponse.json({ error: 'הגבלה לא נמצאה' }, { status: 404 });

  // Delete DB record first — if this fails, storage stays intact (no broken references)
  const { error: dbError } = await supabase
    .from('height_restrictions')
    .delete()
    .eq('id', restriction_id);

  if (dbError) return serverErrorResponse(dbError, '/api/height-restrictions');

  // Storage cleanup is non-fatal; record is already deleted. Shared objects are kept.
  await cleanupAfterChange('height_restriction_deleted', supabase, [rec.file_url, rec.signature_url]);

  return NextResponse.json({ success: true });
}
