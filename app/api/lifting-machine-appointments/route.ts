import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole, getCurrentCompanyContext } from '@/lib/auth/company-context';
import { optionalPhone } from '@/lib/validation/fields';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { validateFileFields } from '@/lib/storage/file-paths';
import { parseMachines } from '@/lib/lifting-machine-appointments/form';

export async function GET(request: NextRequest) {
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;
  const { companyId } = context;

  const workerId = request.nextUrl.searchParams.get('worker_id');
  const supabase = createServiceClient();

  let query = supabase
    .from('lifting_machine_appointments')
    .select('*')
    .eq('company_id', companyId)
    .order('appointment_date', { ascending: false });

  if (workerId) query = query.eq('worker_id', workerId);

  const { data, error: dbError } = await query;
  if (dbError) return serverErrorResponse(dbError, '/api/lifting-machine-appointments');
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId, username } = context;

  const jsonIn = await readJsonObject(request, ['appointer_address', 'appointer_name', 'appointer_role', 'appointer_zip', 'machine_identifier', 'machine_name', 'manufacturer', 'safe_working_load', 'worker_address', 'worker_father_name', 'worker_profession']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;
  const {
    worker_id, equipment_id,
    machine_name, manufacturer, machine_identifier, safe_working_load, power_type,
    machines,
    appointer_name, appointer_role, appointer_phone, appointer_address, appointer_zip,
    appointment_date, pdf_url,
    operator_signature_b64, appointer_signature_b64,
    worker_father_name, worker_birth_year, worker_profession, worker_address,
  } = body;

  if (!worker_id) return NextResponse.json({ error: 'לא צוין איזה עובד — רענן את הדף ונסה שוב.' }, { status: 400 });
  if (!machine_name?.trim()) return NextResponse.json({ error: 'שם המכונה נדרש' }, { status: 400 });
  if (!appointer_name?.trim()) return NextResponse.json({ error: 'שם הממנה נדרש' }, { status: 400 });
  const appointerPhone = optionalPhone(appointer_phone);
  if (!appointerPhone.ok) return NextResponse.json({ error: appointerPhone.error }, { status: 400 });

  const parsed = parseMachines(machines);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const supabase = createServiceClient();

  // Verify worker belongs to this company
  const { data: worker } = await supabase
    .from('workers')
    .select('id')
    .eq('id', worker_id)
    .eq('company_id', companyId)
    .maybeSingle();

  if (!worker) return NextResponse.json({ error: 'עובד לא נמצא' }, { status: 404 });

  // Every machine that points to an equipment card must belong to this company
  const equipmentIds = [...new Set([equipment_id, ...(parsed.machines ?? []).map((m) => m.equipment_id)].filter(Boolean))] as string[];
  if (equipmentIds.length > 0) {
    const { data: equip } = await supabase
      .from('heavy_equipment')
      .select('id')
      .in('id', equipmentIds)
      .eq('company_id', companyId);

    if ((equip ?? []).length !== equipmentIds.length) return NextResponse.json({ error: 'ציוד לא נמצא' }, { status: 404 });
  }

  // The signed document, already uploaded by the screen: saved together with the record
  const files = await validateFileFields(supabase, companyId, { pdf_url });
  if (!files.ok) return files.error;

  // Upload signatures to Storage
  let operatorSigUrl: string | null = null;
  let appointerSigUrl: string | null = null;

  if (operator_signature_b64) {
    const buffer = Buffer.from(operator_signature_b64.replace(/^data:image\/\w+;base64,/, ''), 'base64');
    const path = `appointment-signatures/${worker_id}-operator-${Date.now()}.png`;
    const { error: sigErr } = await supabase.storage.from('worker-files').upload(path, buffer, { contentType: 'image/png', upsert: true });
    if (!sigErr) operatorSigUrl = path;
  }

  if (appointer_signature_b64) {
    const buffer = Buffer.from(appointer_signature_b64.replace(/^data:image\/\w+;base64,/, ''), 'base64');
    const path = `appointment-signatures/${worker_id}-appointer-${Date.now()}.png`;
    const { error: sigErr } = await supabase.storage.from('worker-files').upload(path, buffer, { contentType: 'image/png', upsert: true });
    if (!sigErr) appointerSigUrl = path;
  }

  // Update worker fields (optional)
  const workerUpdates: Record<string, unknown> = {};
  if (worker_father_name !== undefined) workerUpdates.father_name = worker_father_name?.trim() || null;
  if (worker_birth_year !== undefined) workerUpdates.birth_year = worker_birth_year ? Number(worker_birth_year) : null;
  if (worker_profession !== undefined) workerUpdates.profession = worker_profession?.trim() || null;
  if (worker_address !== undefined) workerUpdates.address = worker_address?.trim() || null;

  if (Object.keys(workerUpdates).length > 0) {
    await supabase.from('workers').update(workerUpdates).eq('id', worker_id).eq('company_id', companyId);
  }

  // Create appointment record with company_id
  const { data, error: dbError } = await supabase
    .from('lifting_machine_appointments')
    .insert({
      company_id: companyId,
      worker_id,
      equipment_id: equipment_id || null,
      machine_name: machine_name.trim(),
      manufacturer: manufacturer?.trim() || null,
      machine_identifier: machine_identifier?.trim() || null,
      safe_working_load: safe_working_load?.trim() || null,
      power_type: power_type || null,
      machines: parsed.machines,
      appointer_name: appointer_name.trim(),
      appointer_role: appointer_role?.trim() || null,
      appointer_phone: appointerPhone.value,
      appointer_address: appointer_address?.trim() || null,
      appointer_zip: appointer_zip?.trim() || null,
      appointment_date: appointment_date || new Date().toISOString().split('T')[0],
      operator_signature_url: operatorSigUrl,
      appointer_signature_url: appointerSigUrl,
      pdf_url: files.values.pdf_url ?? null,
    })
    .select()
    .single();

  if (dbError) {
    // Clean up orphaned signature files that were uploaded before the DB insert failed
    const orphans = [operatorSigUrl, appointerSigUrl].filter((p): p is string => p !== null);
    if (orphans.length > 0) {
      await supabase.storage.from('worker-files').remove(orphans).catch(() => undefined);
    }
    return serverErrorResponse(dbError, '/api/lifting-machine-appointments');
  }

  void username; // used for audit context if needed
  return NextResponse.json(data, { status: 201 });
}
