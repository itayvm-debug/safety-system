-- Read only. Expected: 2 columns, 0 client grants, no failing health check.
SELECT 'columns' k, count(*)::text v FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('site_checks','site_checks_latest') AND column_name='license_file_url'
UNION ALL SELECT 'client_grants', count(*)::text FROM information_schema.role_table_grants WHERE table_schema='public' AND table_name IN ('site_checks','site_checks_latest') AND grantee IN ('anon','authenticated','PUBLIC')
UNION ALL SELECT 'health_bad ' || h.check_name, h.detail FROM public.safedoc_health_check() h WHERE NOT h.ok;
