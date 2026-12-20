import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { validateSubcontractorOwnership } from '@/lib/subcontractors/ownership';
import { readJsonObject } from '@/lib/http/json-body';
import { serverErrorResponse } from '@/lib/http/api-errors';
import { validateInspectionWrite } from '@/lib/compliance/inspection-classes';
import { validateEquipmentKindWrite } from '@/lib/compliance/equipment-kinds';

export async function GET() {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;

  const supabase = createServiceClient();
  const { data, error: dbError } = await supabase
    .from('heavy_equipment')
    .select('*, subcontractor:subcontractors(id, name), heavy_equipment_insurances(*)')
    .eq('company_id', context.companyId)
    .eq('is_archived', false)
    .order('description');

  if (dbError) return serverErrorResponse(dbError, '/api/heavy-equipment');
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;

  const jsonIn = await readJsonObject(request, ['description', 'license_number', 'machine_identifier', 'manufacturer', 'power_type', 'project_name']);
  if (!jsonIn.ok) return jsonIn.error;
  const body = jsonIn.body;
  const { description, license_number, subcontractor_id, project_name,
          manufacturer, machine_identifier, safe_working_load, power_type } = body;

  if (!description?.trim()) return NextResponse.json({ error: 'תיאור נדרש' }, { status: 400 });
  const inspection = validateInspectionWrite(body);
  if (!inspection.ok) return NextResponse.json({ error: inspection.error }, { status: 400 });
  const kind = validateEquipmentKindWrite(body);
  if (!kind.ok) return NextResponse.json({ error: kind.error }, { status: 400 });

  const supabase = createServiceClient();

  const subOwnership = await validateSubcontractorOwnership(context.companyId, subcontractor_id);
  if (!subOwnership.valid) return subOwnership.error;

  // בדיקת כפילות על מספר רישוי — per-company (tenant-local)
  if (license_number?.trim()) {
    const { data: existing } = await supabase
      .from('heavy_equipment')
      .select('id')
      .eq('company_id', context.companyId)
      .eq('license_number', license_number.trim())
      .maybeSingle();
    if (existing) return NextResponse.json({ error: 'כלי עבודה עם מספר רישוי זה כבר קיים במערכת' }, { status: 409 });
  }

  const { data, error: dbError } = await supabase
    .from('heavy_equipment')
    .insert({
      company_id: context.companyId,
      description: description.trim(),
      license_number: license_number?.trim() || null,
      subcontractor_id: subcontractor_id || null,
      project_name: project_name?.trim() || null,
      manufacturer: manufacturer?.trim() || null,
      machine_identifier: machine_identifier?.trim() || null,
      safe_working_load: safe_working_load ?? null,
      power_type: power_type?.trim() || null,
      inspection_class: inspection.inspectionClass ?? null,
      // אישור תנועה: police_permit_required = ברירת המחדל של ה-DB (true) — כלי חדש מתחיל "נדרש"
      equipment_kind: kind.kind ?? null,
    })
    .select()
    .single();

  if (dbError) return serverErrorResponse(dbError, '/api/heavy-equipment');
  return NextResponse.json(data, { status: 201 });
}
