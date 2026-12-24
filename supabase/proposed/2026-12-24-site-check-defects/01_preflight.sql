-- Read only. Expected: no new columns yet, both anchors true.
SELECT 'column' k, column_name n, 'exists' v FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'site_checks' AND column_name IN ('result', 'defects', 'fix_note', 'photo_urls', 'fixes_id')
UNION ALL SELECT 'anchor', 'health', (position($q$('site_checks_latest', 'item_id')$q$ IN pg_get_functiondef('public.safedoc_health_check()'::regprocedure)) > 0)::text
UNION ALL SELECT 'checks', check_type, count(*)::text FROM public.site_checks GROUP BY 2;
