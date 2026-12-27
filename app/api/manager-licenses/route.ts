import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole, getCurrentCompanyContext } from '@/lib/auth/company-context';
import { validateFileFields } from '@/lib/storage/file-paths';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { DRIVING_LICENSE_PLACE_MESSAGE, isDrivingLicense } from '@/lib/workers/driving-license';
import { FOREMAN_REGISTRY_TYPE, foremanRegistryExpiryError } from '@/lib/compliance/foreman';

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
    .from('manager_licenses')
    .select('*')
    .eq('worker_id', workerId)
    .order('created_at', { ascending: false });

  if (dbError) return serverErrorResponse(dbError, '/api/manager-licenses');
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;

  const jsonIn = await readJsonObject(request, ['license_type', 'vehicle_number']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;
  const { worker_id, license_type, file_url, expiry_date, vehicle_number } = body;

  if (!worker_id) return NextResponse.json({ error: 'לא צוין איזה עובד — רענן את הדף ונסה שוב.' }, { status: 400 });
  if (!license_type?.trim()) return NextResponse.json({ error: 'סוג הרישיון נדרש' }, { status: 400 });
  if (isDrivingLicense(license_type)) return NextResponse.json({ error: DRIVING_LICENSE_PLACE_MESSAGE }, { status: 400 });
  if (license_type.trim() === FOREMAN_REGISTRY_TYPE) {
    const regError = foremanRegistryExpiryError(expiry_date);
    if (regError) return NextResponse.json({ error: regError }, { status: 400 });
  }

  const supabase = createServiceClient();

  // Verify worker belongs to this company
  const { data: worker } = await supabase
    .from('workers')
    .select('id')
    .eq('id', worker_id)
    .eq('company_id', companyId)
    .maybeSingle();

  if (!worker) return NextResponse.json({ error: 'עובד לא נמצא' }, { status: 404 });

  // P1·1 — the client may only attach a file issued to / owned by this company
  const fileCheck = await validateFileFields(supabase, companyId, { file_url });
  if (!fileCheck.ok) return fileCheck.error;

  const { data, error: dbError } = await supabase
    .from('manager_licenses')
    .insert({
      worker_id,
      license_type: license_type.trim(),
      file_url: fileCheck.values.file_url ?? null,
      expiry_date: expiry_date || null,
      vehicle_number: vehicle_number?.trim() || null,
    })
    .select()
    .single();

  if (dbError) return serverErrorResponse(dbError, '/api/manager-licenses');
  return NextResponse.json(data, { status: 201 });
}
