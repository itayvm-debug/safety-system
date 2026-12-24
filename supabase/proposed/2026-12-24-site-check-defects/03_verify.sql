-- Read only. Expected: 5 columns in the table and in the view, no client grants, every old row "ok", health check all true.
SELECT 'columns' k, table_name n, count(*)::text v FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name IN ('site_checks', 'site_checks_latest') AND column_name IN ('result', 'defects', 'fix_note', 'photo_urls', 'fixes_id') GROUP BY 2
UNION ALL SELECT 'client_grants', '', count(*)::text FROM information_schema.role_table_grants
  WHERE table_schema = 'public' AND table_name IN ('site_checks', 'site_checks_latest') AND grantee IN ('anon', 'authenticated', 'PUBLIC')
UNION ALL SELECT 'result', result, count(*)::text FROM public.site_checks GROUP BY 2
UNION ALL SELECT 'health', h.check_name, h.ok || ' ' || h.detail FROM public.safedoc_health_check() h;
