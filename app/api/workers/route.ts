import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getCurrentCompanyContext, requireCompanyAdminRole } from '@/lib/auth/company-context';
import { normalizeIdentityValue } from '@/lib/workers/normalize';
import { findCompanyDuplicate, duplicateWorkerMessage, DUPLICATE_WORKER_FALLBACK } from '@/lib/workers/duplicate';
import {
  employeeNumberField, employeeNumberTakenMessage, findEmployeeNumberOwner, isEmployeeNumberConflict, EMPLOYEE_NUMBER_TAKEN,
} from '@/lib/workers/employee-number';
import { citizenshipField } from '@/lib/workers/country';
import { optionalPhone, optionalText } from '@/lib/validation/fields';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { WORKER_COMPLIANCE_EMBED, withCompanyCompliance } from '@/lib/compliance/annotate';

export async function GET(request: NextRequest) {
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;
  const { companyId } = context;

  const { searchParams } = new URL(request.url);
  const managersOnly = searchParams.get('managers') === 'true';
  const subcontractorId = searchParams.get('subcontractor_id');
  const supabase = createServiceClient();

  let query = supabase
    .from('workers')
    .select(managersOnly
      ? 'id, full_name, subcontractor_id'
      : subcontractorId
        ? 'id, full_name'
        : `*, documents(*), safety_briefings(*), height_restrictions(*), professional_licenses(*), lifting_machine_appointments(id), manager_licenses(*), vehicles(*, vehicle_licenses(*), vehicle_insurances(*)), ${WORKER_COMPLIANCE_EMBED}, subcontractor:subcontractors!workers_subcontractor_id_fkey(id, name)`)
    .eq('company_id', companyId)
    .order('full_name');

  query = query.eq('is_archived', false);

  if (managersOnly) {
    query = query.eq('is_responsible_site_manager', true).eq('is_active', true);
  }
  if (subcontractorId) {
    query = query.eq('subcontractor_id', subcontractorId).eq('is_active', true);
  }

  const { data, error: dbError } = await query;
  if (dbError) return serverErrorResponse(dbError, '/api/workers');
  if (managersOnly || subcontractorId) return NextResponse.json(data);
  return NextResponse.json(await withCompanyCompliance(supabase, companyId, (data ?? []) as object[]));
}

export async function POST(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;

  const jsonIn = await readJsonObject(request);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;
  const { is_foreign_worker, national_id, passport_number } = body;

  const fullName = optionalText(body.full_name, 'שם מלא', 200);
  if (!fullName.ok) return NextResponse.json({ error: fullName.error }, { status: 400 });
  if (!fullName.value) return NextResponse.json({ error: 'שם מלא נדרש' }, { status: 400 });
  const phone = optionalPhone(body.phone);
  const notes = optionalText(body.notes, 'הערות', 2000);
  const projectName = optionalText(body.project_name, 'שם הפרויקט', 200);
  const employeeNumber = employeeNumberField(body.employee_number);
  const citizenship = citizenshipField(body.citizenship);
  for (const f of [phone, notes, projectName, employeeNumber, citizenship]) {
    if (!f.ok) return NextResponse.json({ error: f.error }, { status: 400 });
  }

  const isForeign = !!is_foreign_worker;
  const nationalIdNorm   = normalizeIdentityValue(national_id);
  const passportNorm     = normalizeIdentityValue(passport_number);

  if (!isForeign && !nationalIdNorm)
    return NextResponse.json({ error: 'מספר תעודת זהות נדרש' }, { status: 400 });
  if (isForeign && !passportNorm)
    return NextResponse.json({ error: 'מספר דרכון נדרש' }, { status: 400 });

  const supabase = createServiceClient();

  // Duplicate check scoped to this company only.
  // Same identity in a different company is allowed — do not reveal cross-company existence.
  const identityValue = isForeign ? passportNorm : nationalIdNorm;
  if (identityValue) {
    const existing = await findCompanyDuplicate(supabase, companyId, { isForeign, value: identityValue });
    if (existing) {
      return NextResponse.json({ error: duplicateWorkerMessage(existing, isForeign), existing_worker_id: existing.id }, { status: 409 });
    }
  }

  const employeeNo = employeeNumber.ok ? employeeNumber.value : null;
  if (employeeNo) {
    const owner = await findEmployeeNumberOwner(supabase, companyId, employeeNo);
    if (owner) return NextResponse.json({ error: employeeNumberTakenMessage(owner) }, { status: 409 });
  }

  const { data, error: dbError } = await supabase
    .from('workers')
    .insert({
      company_id: companyId,
      full_name: fullName.value,
      worker_type: isForeign ? 'foreign' : 'israeli',
      is_foreign_worker: isForeign,
      national_id: nationalIdNorm,
      passport_number: passportNorm,
      id_number: nationalIdNorm ?? passportNorm,
      employee_number: employeeNo,
      citizenship: isForeign && citizenship.ok ? citizenship.value : null,
      phone: phone.ok ? phone.value : null,
      notes: notes.ok ? notes.value : null,
      project_name: projectName.ok ? projectName.value : null,
    })
    .select()
    .single();

  if (dbError) {
    // 23505 here means the DB composite index caught a race-condition duplicate
    // within this company.  Do not expose "in the system" — only "in this company".
    if (isEmployeeNumberConflict(dbError)) return NextResponse.json({ error: EMPLOYEE_NUMBER_TAKEN }, { status: 409 });
    if (dbError.code === '23505') return NextResponse.json({ error: DUPLICATE_WORKER_FALLBACK }, { status: 409 });
    return serverErrorResponse(dbError, '/api/workers');
  }
  return NextResponse.json(data, { status: 201 });
}
