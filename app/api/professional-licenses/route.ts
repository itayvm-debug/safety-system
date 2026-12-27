import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole, getCurrentCompanyContext } from '@/lib/auth/company-context';
import { validateFileFields, cleanupAfterChange } from '@/lib/storage/file-paths';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { isDrivingLicense, ONE_DRIVING_LICENSE_MESSAGE } from '@/lib/workers/driving-license';

export async function GET(request: NextRequest) {
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;
  const { companyId } = context;

  const workerId = request.nextUrl.searchParams.get('worker_id');
  if (!workerId) return NextResponse.json({ error: 'לא צוין איזה עובד — רענן את הדף ונסה שוב.' }, { status: 400 });

  const supabase = createServiceClient();

  // Verify worker belongs to this company
  const { data: worker } = await supabase
    .from('workers')
    .select('id')
    .eq('id', workerId)
    .eq('company_id', companyId)
    .maybeSingle();

  if (!worker) return NextResponse.json({ error: 'עובד לא נמצא' }, { status: 404 });

  const { data, error: dbError } = await supabase
    .from('professional_licenses')
    .select('*')
    .eq('worker_id', workerId)
    .order('created_at', { ascending: false });

  if (dbError) return serverErrorResponse(dbError, '/api/professional-licenses');
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;

  const jsonIn = await readJsonObject(request, ['license_number', 'license_type', 'notes']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;
  const { worker_id, license_type, license_number, expiry_date, file_url, notes } = body;

  if (!worker_id) return NextResponse.json({ error: 'לא צוין איזה עובד — רענן את הדף ונסה שוב.' }, { status: 400 });
  if (!license_type?.trim()) return NextResponse.json({ error: 'סוג הרישיון נדרש' }, { status: 400 });
  if (!expiry_date) return NextResponse.json({ error: 'תאריך תוקף נדרש לרישיון מקצועי' }, { status: 400 });

  const supabase = createServiceClient();

  // Verify worker belongs to this company
  const { data: worker } = await supabase
    .from('workers')
    .select('id')
    .eq('id', worker_id)
    .eq('company_id', companyId)
    .maybeSingle();

  if (!worker) return NextResponse.json({ error: 'עובד לא נמצא' }, { status: 404 });

  if (isDrivingLicense(license_type)) {
    const { data: others, error: othersError } = await supabase
      .from('professional_licenses')
      .select('id, license_type')
      .eq('worker_id', worker_id);
    if (othersError) return serverErrorResponse(othersError, '/api/professional-licenses');
    if ((others ?? []).some((l) => isDrivingLicense(l.license_type))) {
      return NextResponse.json({ error: ONE_DRIVING_LICENSE_MESSAGE }, { status: 409 });
    }
  }

  // P1·1 — the client may only attach a file issued to / owned by this company
  const fileCheck = await validateFileFields(supabase, companyId, { file_url });
  if (!fileCheck.ok) return fileCheck.error;

  const { data, error: dbError } = await supabase
    .from('professional_licenses')
    .insert({
      worker_id,
      license_type: license_type.trim(),
      license_number: license_number?.trim() || null,
      expiry_date: expiry_date || null,
      file_url: fileCheck.values.file_url ?? null,
      notes: notes?.trim() || null,
    })
    .select()
    .single();

  // Two requests at once: the unique index refuses the second
  if (dbError?.code === '23505') return NextResponse.json({ error: ONE_DRIVING_LICENSE_MESSAGE }, { status: 409 });
  if (dbError) return serverErrorResponse(dbError, '/api/professional-licenses');
  return NextResponse.json(data, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;

  const jsonIn = await readJsonObject(request);
  if (!jsonIn.ok) return jsonIn.error;
  const { id } = jsonIn.body;
  if (!id) return NextResponse.json({ error: 'לא צוין איזה רישיון — רענן את הדף ונסה שוב.' }, { status: 400 });

  const supabase = createServiceClient();

  // Verify ownership via worker chain
  const { data: license } = await supabase
    .from('professional_licenses')
    .select('worker_id, file_url')
    .eq('id', id)
    .maybeSingle();

  if (!license) return NextResponse.json({ error: 'רישיון לא נמצא' }, { status: 404 });

  const { data: worker } = await supabase
    .from('workers')
    .select('id')
    .eq('id', license.worker_id)
    .eq('company_id', companyId)
    .maybeSingle();

  if (!worker) return NextResponse.json({ error: 'רישיון לא נמצא' }, { status: 404 });

  const { error: dbError } = await supabase.from('professional_licenses').delete().eq('id', id);
  if (dbError) return serverErrorResponse(dbError, '/api/professional-licenses');

  // P1·6 — retention gate: the file is kept until a retention policy is decided (AUTO_REMOVE_ON)
  await cleanupAfterChange('record_deleted', supabase, [license.file_url]);
  return NextResponse.json({ success: true });
}
