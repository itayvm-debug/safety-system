import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole, getCurrentCompanyContext } from '@/lib/auth/company-context';
import { validateFileFields, cleanupAfterChange, replacedPaths } from '@/lib/storage/file-paths';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { DRIVING_LICENSE_PLACE_MESSAGE, isDrivingLicense } from '@/lib/workers/driving-license';

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;
  const { companyId } = context;

  const { id } = await params;
  const supabase = createServiceClient();

  const { data: license } = await supabase
    .from('manager_licenses')
    .select('*')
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

  return NextResponse.json(license);
}

export function POST() {
  return NextResponse.json({ error: 'Method not allowed' }, { status: 405 });
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;

  const { id } = await params;
  const jsonIn = await readJsonObject(request);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;
  const { license_type, file_url, expiry_date, vehicle_number } = body;
  if (isDrivingLicense(license_type)) return NextResponse.json({ error: DRIVING_LICENSE_PLACE_MESSAGE }, { status: 400 });

  const supabase = createServiceClient();

  const { data: license } = await supabase
    .from('manager_licenses')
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

  // P1·1 — the client may only attach a file issued to / owned by this company
  const before = { file_url: (license.file_url ?? null) as string | null };
  const fileCheck = await validateFileFields(supabase, companyId, { file_url }, before);
  if (!fileCheck.ok) return fileCheck.error;

  const updates: Record<string, unknown> = {};
  if (license_type !== undefined) updates.license_type = license_type;
  if (file_url !== undefined) updates.file_url = fileCheck.values.file_url;
  if (expiry_date !== undefined) updates.expiry_date = expiry_date;
  if (vehicle_number !== undefined) updates.vehicle_number = vehicle_number;

  const { data, error: dbError } = await supabase
    .from('manager_licenses')
    .update(updates)
    .eq('id', id)
    .eq('worker_id', license.worker_id)
    .select()
    .single();

  if (dbError) return serverErrorResponse(dbError, '/api/manager-licenses/[id]');

  // P1·6 — retention gate: the file is kept until a retention policy is decided (AUTO_REMOVE_ON)
  await cleanupAfterChange('file_replaced', supabase, replacedPaths(before, updates));
  return NextResponse.json(data);
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;

  const { id } = await params;
  const supabase = createServiceClient();

  const { data: license } = await supabase
    .from('manager_licenses')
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

  const { error: dbError } = await supabase
    .from('manager_licenses')
    .delete()
    .eq('id', id)
    .eq('worker_id', license.worker_id);

  if (dbError) return serverErrorResponse(dbError, '/api/manager-licenses/[id]');

  // P1·6 — retention gate: the file is kept until a retention policy is decided (AUTO_REMOVE_ON)
  await cleanupAfterChange('record_deleted', supabase, [license.file_url]);
  return NextResponse.json({ success: true });
}
