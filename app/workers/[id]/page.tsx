import { createServiceClient } from '@/lib/supabase/server';
import { getPageCompanyContext } from '@/lib/auth/company-context';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { WorkerWithDocuments } from '@/types';
import WorkerDetail from '@/components/workers/WorkerDetail';
import { WORKER_COMPLIANCE_EMBED, withCompanyCompliance } from '@/lib/compliance/annotate';

export const dynamic = 'force-dynamic';

export default async function WorkerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const { context, error } = await getPageCompanyContext();
  if (error) redirect('/select-company');
  const { companyId, companyRole } = context;
  const canManage = companyRole !== 'member';

  const supabase = createServiceClient();

  const { data, error: fetchError } = await supabase
    .from('workers')
    .select(`*, documents(*), safety_briefings(*), ${WORKER_COMPLIANCE_EMBED}, subcontractor:subcontractors!workers_subcontractor_id_fkey(id, name)`)
    .eq('id', id)
    .eq('company_id', companyId)
    .single();

  if (fetchError || !data) notFound();

  const workerCompanyId = data.company_id as string;

  const [
    { data: heightData },
    { data: appointmentsData },
    { data: licensesData },
    { data: managerLicensesData },
    { data: vehiclesData },
    { data: company },
  ] = await Promise.all([
    supabase.from('height_restrictions').select('*').eq('worker_id', id).order('created_at', { ascending: false }),
    supabase.from('lifting_machine_appointments').select('*').eq('worker_id', id).eq('company_id', workerCompanyId).order('appointment_date', { ascending: false }),
    supabase.from('professional_licenses').select('*').eq('worker_id', id).order('created_at', { ascending: false }),
    supabase.from('manager_licenses').select('*').eq('worker_id', id).order('created_at', { ascending: false }),
    supabase.from('vehicles').select('*, vehicle_licenses(*), vehicle_insurances(*)').eq('assigned_manager_id', id).order('created_at', { ascending: false }),
    supabase.from('companies').select('logo_url').eq('id', companyId).maybeSingle(),
  ]);

  const [annotated] = await withCompanyCompliance(supabase, companyId, [data as object]);
  const worker = {
    ...annotated,
    height_restrictions: heightData ?? [],
    lifting_machine_appointments: appointmentsData ?? [],
    professional_licenses: licensesData ?? [],
    manager_licenses: managerLicensesData ?? [],
    vehicles: vehiclesData ?? [],
  } as WorkerWithDocuments;

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <Link href="/workers" className="text-gray-400 hover:text-gray-600 text-sm">
          ← רשימת עובדים
        </Link>
      </div>
      <WorkerDetail worker={worker} canManage={canManage} companyLogo={(company as { logo_url?: string | null } | null)?.logo_url ?? null} />
    </div>
  );
}
