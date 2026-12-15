import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getCurrentCompanyContext, requireCompanyAdminRole } from '@/lib/auth/company-context';
import { validateFileFields } from '@/lib/storage/file-paths';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';

export async function GET(request: NextRequest) {
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;
  const { companyId } = context;

  const vehicleId = request.nextUrl.searchParams.get('vehicle_id');
  if (!vehicleId) return NextResponse.json({ error: 'לא צוין איזה רכב — רענן את הדף ונסה שוב.' }, { status: 400 });

  const supabase = createServiceClient();

  // Verify parent vehicle belongs to this company
  const { data: vehicle } = await supabase
    .from('vehicles')
    .select('id')
    .eq('id', vehicleId)
    .eq('company_id', companyId)
    .maybeSingle();
  if (!vehicle) return NextResponse.json({ error: 'רכב לא נמצא' }, { status: 404 });

  const { data, error: dbError } = await supabase
    .from('vehicle_insurances')
    .select('*')
    .eq('vehicle_id', vehicleId)
    .eq('company_id', companyId)
    .order('insurance_type');

  if (dbError) return serverErrorResponse(dbError, '/api/vehicle-insurances');
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;

  const jsonIn = await readJsonObject(request, ['insurance_type']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;
  const { vehicle_id, insurance_type, file_url, expiry_date } = body;

  if (!vehicle_id) return NextResponse.json({ error: 'לא צוין איזה רכב — רענן את הדף ונסה שוב.' }, { status: 400 });
  if (!insurance_type?.trim()) return NextResponse.json({ error: 'סוג ביטוח נדרש' }, { status: 400 });

  const supabase = createServiceClient();

  // Verify parent vehicle belongs to this company
  const { data: vehicle } = await supabase
    .from('vehicles')
    .select('id')
    .eq('id', vehicle_id)
    .eq('company_id', companyId)
    .maybeSingle();
  if (!vehicle) return NextResponse.json({ error: 'רכב לא נמצא' }, { status: 404 });

  // P1·1 — the client may only attach a file issued to / owned by this company
  const fileCheck = await validateFileFields(supabase, companyId, { file_url });
  if (!fileCheck.ok) return fileCheck.error;

  const { data, error: dbError } = await supabase
    .from('vehicle_insurances')
    .insert({
      vehicle_id,
      company_id: companyId,
      insurance_type: insurance_type.trim(),
      file_url: fileCheck.values.file_url ?? null,
      expiry_date: expiry_date || null,
    })
    .select()
    .single();

  if (dbError) return serverErrorResponse(dbError, '/api/vehicle-insurances');
  return NextResponse.json(data, { status: 201 });
}
