/**
 * Checks of sites. A daily / weekly check adds hundreds of rows a year, and PostgREST returns at most
 * 1,000 rows, so status screens read only the latest check of every type and item (view
 * site_checks_latest). The site page also gets the recent history.
 */
import type { createServiceClient } from '@/lib/supabase/server';
import type { Site, SiteCheck } from '@/types';
import { SITE_CHECK_COLUMNS } from './annotate';

type Supabase = ReturnType<typeof createServiceClient>;
const PAGE = 1000;
const HISTORY = 500;

/** Throws when the checks cannot be read: a site without its checks would look like "everything missing". */
export async function withLatestChecks(supabase: Supabase, companyId: string, rows: unknown[] | null): Promise<Site[]> {
  const sites = (rows ?? []) as Site[];
  if (sites.length === 0) return [];
  const bySite = new Map<string, SiteCheck[]>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('site_checks_latest').select(SITE_CHECK_COLUMNS).eq('company_id', companyId).order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    const page = (data ?? []) as unknown as SiteCheck[];
    for (const c of page) bySite.set(c.site_id, [...(bySite.get(c.site_id) ?? []), c]);
    if (page.length < PAGE) break;
  }
  return sites.map((s) => ({ ...s, site_checks: bySite.get(s.id) ?? [] }));
}

/** One site: the latest check of everything, plus the last 500 records for the history lists. */
export async function withCheckHistory(supabase: Supabase, companyId: string, row: unknown): Promise<Site> {
  const site = row as Site;
  const load = (table: string, limit: number) => supabase
    .from(table).select(SITE_CHECK_COLUMNS).eq('company_id', companyId).eq('site_id', site.id)
    .order('performed_at', { ascending: false }).order('created_at', { ascending: false }).limit(limit);
  const [latest, history] = await Promise.all([load('site_checks_latest', PAGE), load('site_checks', HISTORY)]);
  if (latest.error || history.error) throw latest.error ?? history.error;
  const all = new Map([...(latest.data ?? []), ...(history.data ?? [])].map((c) => [(c as unknown as SiteCheck).id, c as unknown as SiteCheck]));
  return { ...site, site_checks: [...all.values()] };
}
