import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole, getCurrentCompanyContext } from '@/lib/auth/company-context';
import { validateFileFields, cleanupAfterChange, replacedPaths } from '@/lib/storage/file-paths';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { isDrivingLicense, ONE_DRIVING_LICENSE_MESSAGE } from '@/lib/workers/driving-license';

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;
  const { companyId } = context;

  const { id } = await params;
  const supabase = createServiceClient();

  const { data: license } = await supabase
    .from('professional_licenses')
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
  const { license_type, license_number, expiry_date, file_url, notes } = body;

  const supabase = createServiceClient();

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

  if (isDrivingLicense(license_type)) {
    const { data: others, error: othersError } = await supabase
      .from('professional_licenses')
      .select('id, license_type')
      .eq('worker_id', license.worker_id);
    if (othersError) return serverErrorResponse(othersError, '/api/professional-licenses/[id]');
    if ((others ?? []).some((l) => l.id !== id && isDrivingLicense(l.license_type))) {
      return NextResponse.json({ error: ONE_DRIVING_LICENSE_MESSAGE }, { status: 409 });
    }
  }

  // P1·1 — the client may only attach a file issued to / owned by this company
  const before = { file_url: (license.file_url ?? null) as string | null };
  const fileCheck = await validateFileFields(supabase, companyId, { file_url }, before);
  if (!fileCheck.ok) return fileCheck.error;

  const updates: Record<string, unknown> = {};
  if (license_type !== undefined) updates.license_type = license_type;
  if (license_number !== undefined) updates.license_number = license_number;
  if (expiry_date !== undefined) updates.expiry_date = expiry_date || null;
  if (file_url !== undefined) updates.file_url = fileCheck.values.file_url;
  if (notes !== undefined) updates.notes = notes;

  const { data, error: dbError } = await supabase
    .from('professional_licenses')
    .update(updates)
    .eq('id', id)
    .eq('worker_id', license.worker_id)
    .select()
    .single();

  if (dbError?.code === '23505') return NextResponse.json({ error: ONE_DRIVING_LICENSE_MESSAGE }, { status: 409 });
  if (dbError) return serverErrorResponse(dbError, '/api/professional-licenses/[id]');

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

  const { error: dbError } = await supabase
    .from('professional_licenses')
    .delete()
    .eq('id', id)
    .eq('worker_id', license.worker_id);

  if (dbError) return serverErrorResponse(dbError, '/api/professional-licenses/[id]');

  // P1·6 — retention gate: the file is kept until a retention policy is decided (AUTO_REMOVE_ON)
  await cleanupAfterChange('record_deleted', supabase, [license.file_url]);
  return NextResponse.json({ success: true });
}
