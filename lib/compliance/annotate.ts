/**
 * Server-side: attach the company's compliance settings to loaded workers.
 *
 * The status engine is shared by server pages and client lists (which read /api/workers, also from the
 * offline snapshot), so the company's temporary exemption from the 3א foreign-worker training travels
 * inside each worker object (`foreign_training_exempt`). Every server loader that returns workers for
 * status MUST pass them through `annotateWorkers` — enforced by lib/compliance/__tests__/compliance-2026.test.ts.
 * A failed lookup counts as "not exempt": the issue is shown, never hidden.
 */
import type { createServiceClient } from '@/lib/supabase/server';

type Supabase = ReturnType<typeof createServiceClient>;

export interface CompanyCompliance {
  foreign_training_exempt: boolean;
  foreign_training_exempt_reason: string | null;
}

/** PostgREST embeds for the status engine (workers → trainings, sites → checks + manager). */
export const FOREIGN_TRAINING_EMBED =
  'foreign_worker_trainings(id,company_id,worker_id,training_date,institution,hours,language,file_url,created_at,updated_at)';
/** בדיקות רופא תעסוקתי (2026-12-15). */
export const OCCUPATIONAL_EXAM_EMBED =
  'occupational_health_exams(id,company_id,worker_id,exam_date,file_url,notes,created_at,updated_at)';
/** תמצית מידע לעובד (2026-12-23). */
export const INFO_SUMMARY_EMBED =
  'worker_info_summaries(id,company_id,worker_id,briefing_id,mode,occupations,language,instructor_id,conducted_by,file_url,given_at,created_at)';
/** Everything the worker status engine reads beyond the base embeds — use this in every full-worker loader. */
export const WORKER_COMPLIANCE_EMBED = `${FOREIGN_TRAINING_EMBED}, ${OCCUPATIONAL_EXAM_EMBED}, ${INFO_SUMMARY_EMBED}`;
/** Site + items. The checks come from lib/compliance/site-loader.ts. */
export const SITE_SELECT =
  '*, site_items!site_items_site_id_fkey(id,company_id,site_id,kind,name,is_active,recheck_at,recheck_reason,reapprove_at,recheck_undo,created_at), manager:workers!sites_manager_id_fkey(id,full_name)';
export const SITE_CHECK_COLUMNS =
  'id,company_id,site_id,check_type,performed_at,expiry_date,file_url,notes,created_at,item_id,method,signer_name,signer_role,signer_license,result,defects,fix_note,fixes_id,photo_urls,license_file_url';

export async function loadCompanyCompliance(supabase: Supabase, companyId: string): Promise<CompanyCompliance> {
  let data: unknown = null;
  let error: unknown = null;
  try {
    ({ data, error } = await supabase
      .from('companies')
      .select('foreign_training_exempt, foreign_training_exempt_reason')
      .eq('id', companyId)
      .maybeSingle());
  } catch (e) {
    error = e;
  }
  if (error || !data) {
    if (error) console.error('[compliance] company settings lookup failed');
    return { foreign_training_exempt: false, foreign_training_exempt_reason: null };
  }
  const row = data as { foreign_training_exempt: boolean | null; foreign_training_exempt_reason: string | null };
  return {
    foreign_training_exempt: row.foreign_training_exempt === true,
    foreign_training_exempt_reason: row.foreign_training_exempt_reason ?? null,
  };
}

export function annotateWorkers<T extends object>(workers: T[], c: CompanyCompliance): T[] {
  return workers.map((w) => ({
    ...w,
    foreign_training_exempt: c.foreign_training_exempt,
    foreign_training_exempt_reason: c.foreign_training_exempt_reason,
  }));
}

/** Load + annotate in one call — for loaders that have the supabase client and company id at hand. */
export async function withCompanyCompliance<T extends object>(
  supabase: Supabase, companyId: string, workers: T[],
): Promise<T[]> {
  return annotateWorkers(workers, await loadCompanyCompliance(supabase, companyId));
}
