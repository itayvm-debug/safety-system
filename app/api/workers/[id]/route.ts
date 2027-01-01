import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getCurrentCompanyContext, requireCompanyAdminRole } from '@/lib/auth/company-context';
import { validateSubcontractorOwnership } from '@/lib/subcontractors/ownership';
import { validateFileFields, cleanupAfterChange, replacedPaths } from '@/lib/storage/file-paths';
import {
  employeeNumberField, employeeNumberTakenMessage, findEmployeeNumberOwner, isEmployeeNumberConflict, EMPLOYEE_NUMBER_TAKEN,
} from '@/lib/workers/employee-number';
import { citizenshipField } from '@/lib/workers/country';
import { optionalPhone, optionalText } from '@/lib/validation/fields';
import { normalizeIdentityValue } from '@/lib/workers/normalize';
import { findCompanyDuplicate, duplicateWorkerMessage, DUPLICATE_WORKER_FALLBACK } from '@/lib/workers/duplicate';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';

type Params = { params: Promise<{ id: string }> };

// GET /api/workers/[id] — single worker scoped to active company
export async function GET(_request: NextRequest, { params }: Params) {
  const { id: workerId } = await params;
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;
  const { companyId } = context;

  const supabase = createServiceClient();
  const { data, error: dbError } = await supabase
    .from('workers')
    .select('*, subcontractor:subcontractors!workers_subcontractor_id_fkey(id, name)')
    .eq('id', workerId)
    .eq('company_id', companyId)
    .single();

  if (dbError || !data) return NextResponse.json({ error: 'הפריט לא נמצא — ייתכן שנמחק.' }, { status: 404 });
  return NextResponse.json(data);
}

// Fields that PATCH is allowed to update — company_id and id are never accepted from body
const PATCH_ALLOWED = [
  'is_archived',
  'is_active',
  'is_crane_operator',
  'is_responsible_site_manager',
  'subcontractor_id',
  'responsible_manager_id',
  'photo_url',
] as const;

type PatchField = (typeof PATCH_ALLOWED)[number];

// PATCH /api/workers/[id] — partial update (archive, toggles, assignments, photo)
export async function PATCH(request: NextRequest, { params }: Params) {
  const { id: workerId } = await params;
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;

  const jsonIn = await readJsonObject(request);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;
  const patch: Partial<Record<PatchField, unknown>> = {};
  for (const field of PATCH_ALLOWED) {
    if (field in body) patch[field] = body[field];
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: 'לא שונה אף פרט — אין מה לשמור.' }, { status: 400 });
  }

  const supabase = createServiceClient();

  if ('subcontractor_id' in patch) {
    const subOwnership = await validateSubcontractorOwnership(companyId, patch.subcontractor_id as string | null);
    if (!subOwnership.valid) return subOwnership.error;
  }

  // P1·1 — a client-supplied photo must be issued to / owned by this company
  let before: { photo_url: string | null } | null = null;
  if ('photo_url' in patch) {
    const { data: current } = await supabase
      .from('workers')
      .select('photo_url')
      .eq('id', workerId)
      .eq('company_id', companyId)
      .maybeSingle();
    if (!current) return NextResponse.json({ error: 'הפריט לא נמצא — ייתכן שנמחק.' }, { status: 404 });
    before = current as { photo_url: string | null };

    const fileCheck = await validateFileFields(
      supabase, companyId, { photo_url: patch.photo_url }, { photo_url: before.photo_url },
    );
    if (!fileCheck.ok) return fileCheck.error;
    patch.photo_url = fileCheck.values.photo_url;
  }

  const { data, error: dbError } = await supabase
    .from('workers')
    .update(patch)
    .eq('id', workerId)
    .eq('company_id', companyId)
    .select()
    .maybeSingle();

  if (dbError) return serverErrorResponse(dbError, '/api/workers/[id]');
  if (!data) return NextResponse.json({ error: 'הפריט לא נמצא — ייתכן שנמחק.' }, { status: 404 });

  // P1·6 — retention gate: the file is kept until a retention policy is decided (AUTO_REMOVE_ON)
  if (before) await cleanupAfterChange('file_replaced', supabase, replacedPaths(before, patch));
  return NextResponse.json(data);
}

// PUT /api/workers/[id] — full replacement of editable worker fields
export async function PUT(request: NextRequest, { params }: Params) {
  const { id: workerId } = await params;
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
  const notes = optionalText(body.notes, 'הערות', 2000);
  const projectName = optionalText(body.project_name, 'שם הפרויקט', 200);
  const employeeNumber = employeeNumberField(body.employee_number);
  const citizenship = citizenshipField(body.citizenship);
  for (const f of [notes, projectName, employeeNumber, citizenship]) {
    if (!f.ok) return NextResponse.json({ error: f.error }, { status: 400 });
  }

  const isForeign = !!is_foreign_worker;
  const nationalIdNorm = normalizeIdentityValue(national_id);
  const passportNorm   = normalizeIdentityValue(passport_number);

  if (!isForeign && !nationalIdNorm)
    return NextResponse.json({ error: 'מספר תעודת זהות נדרש' }, { status: 400 });
  if (isForeign && !passportNorm)
    return NextResponse.json({ error: 'מספר דרכון נדרש' }, { status: 400 });

  const supabase = createServiceClient();

  // An unchanged phone saved before validation existed is kept as is (looked up only when needed)
  let phone = optionalPhone(body.phone);
  if (!phone.ok) {
    const { data: current } = await supabase
      .from('workers').select('phone').eq('id', workerId).eq('company_id', companyId).maybeSingle();
    phone = optionalPhone(body.phone, (current as { phone: string | null } | null)?.phone ?? null);
    if (!phone.ok) return NextResponse.json({ error: phone.error }, { status: 400 });
  }

  // Duplicate check scoped to this company, excluding the worker being updated — names the other worker
  const identityValue = isForeign ? passportNorm : nationalIdNorm;
  if (identityValue) {
    const existing = await findCompanyDuplicate(supabase, companyId, { isForeign, value: identityValue, excludeId: workerId });
    if (existing) {
      return NextResponse.json({ error: duplicateWorkerMessage(existing, isForeign), existing_worker_id: existing.id }, { status: 409 });
    }
  }

  // Not sent (a tab opened before this field existed) = keep the stored number
  const employeeNo = employeeNumber.ok ? employeeNumber.value : null;
  if (employeeNo) {
    const owner = await findEmployeeNumberOwner(supabase, companyId, employeeNo, workerId);
    if (owner) return NextResponse.json({ error: employeeNumberTakenMessage(owner) }, { status: 409 });
  }

  const { data, error: dbError } = await supabase
    .from('workers')
    .update({
      ...(body.employee_number !== undefined ? { employee_number: employeeNo } : {}),
      ...(isForeign && body.citizenship !== undefined && citizenship.ok ? { citizenship: citizenship.value } : {}),
      full_name:         fullName.value,
      worker_type:       isForeign ? 'foreign' : 'israeli',
      is_foreign_worker: isForeign,
      national_id:       isForeign ? null : nationalIdNorm,
      passport_number:   isForeign ? passportNorm : null,
      id_number:         isForeign ? passportNorm : nationalIdNorm,
      phone:             phone.value,
      notes:             notes.ok ? notes.value : null,
      project_name:      projectName.ok ? projectName.value : null,
    })
    .eq('id', workerId)
    .eq('company_id', companyId)
    .select()
    .single();

  if (dbError) {
    if (isEmployeeNumberConflict(dbError)) return NextResponse.json({ error: EMPLOYEE_NUMBER_TAKEN }, { status: 409 });
    if (dbError.code === '23505') return NextResponse.json({ error: DUPLICATE_WORKER_FALLBACK }, { status: 409 });
    return serverErrorResponse(dbError, '/api/workers/[id]');
  }
  if (!data) return NextResponse.json({ error: 'הפריט לא נמצא — ייתכן שנמחק.' }, { status: 404 });

  // P0·4 — a foreign worker's work visa is always required (same rule as POST /api/documents).
  // Only the flag changes; files and expiry dates are left untouched. Idempotent, so a retry repairs it.
  if (isForeign) {
    const { error: visaError } = await supabase
      .from('documents')
      .update({ is_required: true })
      .eq('worker_id', workerId)
      .eq('company_id', companyId)
      .eq('doc_type', 'work_visa');
    if (visaError) {
      console.error('[workers] work_visa is_required sync failed:', visaError.message);
      return NextResponse.json({ error: 'פרטי העובד נשמרו, אך עדכון אשרת העבודה נכשל. נסה לשמור שוב.' }, { status: 500 });
    }
  }

  return NextResponse.json(data);
}

// DELETE /api/workers/[id] — permanent deletion (worker must be archived first)
export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id: workerId } = await params;
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;
  const { companyId } = context;

  const supabase = createServiceClient();

  // 1. Load worker scoped to active company — cross-company returns 404
  const { data: workerRaw, error: fetchErr } = await supabase
    .from('workers')
    .select('id, company_id, is_archived, photo_url')
    .eq('id', workerId)
    .eq('company_id', companyId)
    .single();

  if (fetchErr || !workerRaw) return NextResponse.json({ error: 'הפריט לא נמצא — ייתכן שנמחק.' }, { status: 404 });

  const worker = workerRaw as { id: string; company_id: string; is_archived: boolean; photo_url: string | null };

  if (!worker.is_archived) {
    return NextResponse.json(
      { error: 'יש להעביר את העובד לארכיון לפני מחיקה לצמיתות.' },
      { status: 409 }
    );
  }

  // 2. Collect storage paths from all child tables before deletion
  const storagePaths: string[] = [];
  if (worker.photo_url) storagePaths.push(worker.photo_url);

  function collectPaths(rows: Record<string, unknown>[] | null, ...cols: string[]) {
    if (!rows) return;
    for (const row of rows) {
      for (const col of cols) {
        const val = row[col];
        if (typeof val === 'string' && val) storagePaths.push(val);
      }
    }
  }

  const [
    { data: docs },
    { data: briefings },
    { data: heights },
    { data: appointments },
    { data: profLicenses },
    { data: mgrLicenses },
    { data: summaries },
  ] = await Promise.all([
    supabase.from('documents').select('file_url').eq('worker_id', workerId),
    supabase.from('safety_briefings').select('file_url, signature_url').eq('worker_id', workerId),
    supabase.from('height_restrictions').select('file_url, signature_url').eq('worker_id', workerId),
    supabase.from('lifting_machine_appointments').select('operator_signature_url, appointer_signature_url, pdf_url').eq('worker_id', workerId),
    supabase.from('professional_licenses').select('file_url').eq('worker_id', workerId),
    supabase.from('manager_licenses').select('file_url').eq('worker_id', workerId),
    supabase.from('worker_info_summaries').select('file_url').eq('worker_id', workerId),
  ]);

  collectPaths(docs as Record<string, unknown>[] | null, 'file_url');
  collectPaths(briefings as Record<string, unknown>[] | null, 'file_url', 'signature_url');
  collectPaths(heights as Record<string, unknown>[] | null, 'file_url', 'signature_url');
  collectPaths(appointments as Record<string, unknown>[] | null, 'operator_signature_url', 'appointer_signature_url', 'pdf_url');
  collectPaths(profLicenses as Record<string, unknown>[] | null, 'file_url');
  collectPaths(mgrLicenses as Record<string, unknown>[] | null, 'file_url');
  collectPaths(summaries as Record<string, unknown>[] | null, 'file_url');

  // 3. Explicit pre-deletion: entity_notes (polymorphic, no FK to workers)
  await supabase.from('entity_notes').delete().eq('entity_type', 'worker').eq('entity_id', workerId);

  // 4. Explicit pre-deletion: professional_licenses (FK cascade unconfirmed)
  await supabase.from('professional_licenses').delete().eq('worker_id', workerId);

  // 5. Explicit pre-deletion: manager_licenses (FK cascade unconfirmed)
  await supabase.from('manager_licenses').delete().eq('worker_id', workerId);

  // 6. Detach this worker as responsible_manager_id on other workers
  await supabase.from('workers').update({ responsible_manager_id: null }).eq('responsible_manager_id', workerId);

  // 7. Delete worker row.
  //    Cascade handles: documents, safety_briefings, worker_info_summaries, height_restrictions, lifting_machine_appointments
  //    SET NULL handles: vehicles.assigned_manager_id
  //    Preserved: audit_logs (append-only, polymorphic, no FK)
  const { error: deleteErr } = await supabase
    .from('workers')
    .delete()
    .eq('id', workerId)
    .eq('company_id', companyId);

  if (deleteErr) return serverErrorResponse(deleteErr, '/api/workers/[id]');

  // 8. Clean up storage — non-fatal; DB deletion already committed.
  //    Objects still referenced by another row are kept.
  await cleanupAfterChange('worker_permanently_deleted', supabase, storagePaths);

  return NextResponse.json({ ok: true });
}
