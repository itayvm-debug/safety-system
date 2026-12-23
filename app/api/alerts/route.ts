import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getCurrentCompanyContext } from '@/lib/auth/company-context';
import { buildAllIssues } from '@/lib/documents/issues';
import type { Issue } from '@/lib/documents/issues';
import { withLatestChecks } from '@/lib/compliance/site-loader';
import { WORKER_COMPLIANCE_EMBED, SITE_SELECT, withCompanyCompliance } from '@/lib/compliance/annotate';

const SEVERITY: Record<Issue['status'], number> = {
  expired: 3,
  missing: 2,
  expiring_soon: 1,
};

export async function GET() {
  const { context, error } = await getCurrentCompanyContext();
  if (error) return error;
  const { companyId } = context;

  const supabase = createServiceClient();

  const [workersRes, vehiclesRes, heavyRes, liftingRes, sitesRes] = await Promise.all([
    supabase
      .from('workers')
      .select(`*, documents(*), safety_briefings(*), height_restrictions(*), lifting_machine_appointments(id), professional_licenses(*), manager_licenses(*), vehicles(*, vehicle_licenses(*), vehicle_insurances(*)), ${WORKER_COMPLIANCE_EMBED}, subcontractor:subcontractors!workers_subcontractor_id_fkey(id, name)`)
      .eq('company_id', companyId)
      .eq('is_active', true)
      .eq('is_archived', false)
      .order('full_name'),
    supabase
      .from('vehicles')
      .select(`*, assigned_manager:workers!vehicles_assigned_manager_id_fkey(id, full_name), vehicle_licenses(*), vehicle_insurances(*)`)
      .eq('company_id', companyId)
      .eq('is_active', true)
      .eq('is_archived', false)
      .order('vehicle_number'),
    supabase
      .from('heavy_equipment')
      .select('*, subcontractor:subcontractors(id, name), heavy_equipment_insurances(*)')
      .eq('company_id', companyId)
      .eq('is_active', true)
      .eq('is_archived', false)
      .order('description'),
    supabase
      .from('lifting_equipment')
      .select('*, subcontractor:subcontractors(id, name)')
      .eq('company_id', companyId)
      .eq('is_active', true)
      .eq('is_archived', false)
      .order('description'),
    supabase
      .from('sites')
      .select(SITE_SELECT)
      .eq('company_id', companyId)
      .eq('is_active', true)
      .order('name'),
  ]);

  if (workersRes.error || vehiclesRes.error || heavyRes.error || liftingRes.error || sitesRes.error) {
    return NextResponse.json({ error: 'שגיאה בטעינת נתונים' }, { status: 500 });
  }

  const issues = buildAllIssues(
    await withCompanyCompliance(supabase, companyId, workersRes.data ?? []),
    vehiclesRes.data ?? [],
    heavyRes.data ?? [],
    liftingRes.data ?? [],
    await withLatestChecks(supabase, companyId, sitesRes.data),
  );

  const sorted = issues.sort((a, b) => (SEVERITY[b.status] ?? 0) - (SEVERITY[a.status] ?? 0));

  return NextResponse.json(sorted);
}
