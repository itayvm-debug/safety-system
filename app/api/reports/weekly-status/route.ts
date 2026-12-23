import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { createServiceClient } from '@/lib/supabase/server';
import { isAuthorizedCronRequest } from '@/lib/auth/cron';
import { requireCompanyAdminRole } from '@/lib/auth/company-context';
import { buildAllIssues } from '@/lib/documents/issues';
import { withLatestChecks } from '@/lib/compliance/site-loader';
import { WORKER_COMPLIANCE_EMBED, SITE_SELECT, withCompanyCompliance } from '@/lib/compliance/annotate';
import { buildWeeklyReportHtml, buildWeeklyReportSubject } from '@/lib/email/weekly-report';

async function fetchCompanyData(companyId: string) {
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
    throw new Error('שגיאה בטעינת נתונים מה-DB');
  }

  return {
    workers: await withCompanyCompliance(supabase, companyId, workersRes.data ?? []),
    vehicles: vehiclesRes.data ?? [],
    heavyEquipment: heavyRes.data ?? [],
    liftingEquipment: liftingRes.data ?? [],
    sites: await withLatestChecks(supabase, companyId, sitesRes.data),
  };
}

async function fetchCompanyAdminRecipients(
  companyId: string
): Promise<{ id: string; full_name: string; report_email: string }[]> {
  const supabase = createServiceClient();

  const { data: members } = await supabase
    .from('company_members')
    .select('user_id')
    .eq('company_id', companyId)
    .eq('is_active', true);

  if (!members?.length) return [];
  const memberIds = members.map(m => m.user_id);

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, report_email')
    .eq('role', 'admin')
    .eq('is_active', true)
    .in('id', memberIds)
    .not('report_email', 'is', null)
    .neq('report_email', '');

  if (error) throw new Error(error.message);
  return (data ?? []) as { id: string; full_name: string; report_email: string }[];
}

interface ReportResult {
  sent_count:    number;
  failed_count:  number;
  recipients:    string[];
  issues_count:  number;
  resend_id:     string | null;
  errors:        string[];
}

async function runReportForCompany(
  companyId: string,
  companyName: string,
  testRecipient?: string
): Promise<ReportResult> {
  const apiKey    = process.env.RESEND_API_KEY;
  const fromEmail = process.env.REPORT_FROM_EMAIL;
  const appUrl    = process.env.NEXT_PUBLIC_APP_URL ?? '';

  if (!apiKey)    throw new Error('RESEND_API_KEY לא מוגדר ב-environment variables');
  if (!fromEmail) throw new Error('REPORT_FROM_EMAIL לא מוגדר ב-environment variables');

  const { workers, vehicles, heavyEquipment, liftingEquipment, sites } = await fetchCompanyData(companyId);
  const issues = buildAllIssues(workers, vehicles, heavyEquipment, liftingEquipment, sites);
  const html = buildWeeklyReportHtml(issues, appUrl, companyName);

  const recipients = testRecipient
    ? [testRecipient]
    : (await fetchCompanyAdminRecipients(companyId)).map(r => r.report_email);

  // No e-mail addresses in logs — counts only
  console.log('[weekly-report] companyId:', companyId, 'recipients:', recipients.length, 'issues:', issues.length);

  if (recipients.length === 0) {
    return { sent_count: 0, failed_count: 0, recipients: [], issues_count: issues.length, resend_id: null, errors: [] };
  }

  const resend = new Resend(apiKey);

  const { data, error } = await resend.emails.send({
    from: `SafeDoc <${fromEmail}>`,
    to: recipients,
    subject: buildWeeklyReportSubject(companyName),
    html,
  });

  if (error) {
    const msg = typeof error === 'object' && error !== null
      ? ((error as Record<string, unknown>).message as string ?? JSON.stringify(error))
      : String(error);
    console.error('[weekly-report] resend error:', msg);
    return { sent_count: 0, failed_count: recipients.length, recipients, issues_count: issues.length, resend_id: null, errors: [msg] };
  }

  return {
    sent_count:   recipients.length,
    failed_count: 0,
    recipients,
    issues_count: issues.length,
    resend_id:    data?.id ?? null,
    errors:       [],
  };
}

// ─── GET — Vercel Cron (protected by CRON_SECRET) ─────────────────
export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request.headers.get('authorization'))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createServiceClient();
  const { data: companies } = await supabase
    .from('companies')
    .select('id, name')
    .eq('is_active', true);

  if (!companies?.length) {
    return NextResponse.json({ ok: true, message: 'no active companies', sent_count: 0 });
  }

  const results = await Promise.allSettled(
    companies.map(c => runReportForCompany(c.id, c.name))
  );

  const totalSent  = results.reduce((acc, r) => acc + (r.status === 'fulfilled' ? r.value.sent_count  : 0), 0);
  const totalFailed = results.reduce((acc, r) => acc + (r.status === 'fulfilled' ? r.value.failed_count : 1), 0);

  const ok = totalFailed === 0;
  return NextResponse.json({ ok, sent_count: totalSent, failed_count: totalFailed }, { status: ok ? 200 : 500 });
}

// ─── POST — שליחת דוח ידני ע"י אדמין מחובר ───────────────────────
export async function POST(request: NextRequest) {
  const { context, error } = await requireCompanyAdminRole();
  if (error) return error;

  let testRecipient: string | undefined;
  try {
    const body = await request.json().catch(() => ({}));
    if (body.test_email) testRecipient = String(body.test_email).trim();
  } catch {
    // no body — fine
  }

  try {
    const supabase = createServiceClient();
    const { data: company } = await supabase
      .from('companies')
      .select('name')
      .eq('id', context.companyId)
      .single();
    const companyName = company?.name ?? context.companyId;

    const result = await runReportForCompany(context.companyId, companyName, testRecipient);
    const ok = result.failed_count === 0 && result.sent_count > 0;
    return NextResponse.json({ ok, ...result }, { status: result.errors.length > 0 ? 500 : 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'שגיאה לא ידועה';
    console.error('[weekly-report] fatal error:', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
