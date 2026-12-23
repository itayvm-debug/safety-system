-- Read only. Expected: rls true + no client grants for both tables; every site has a board; health check clean (all rows ok = true).
SELECT 'rls' k, relname n, relrowsecurity::text v FROM pg_class WHERE oid IN ('public.worker_info_summaries'::regclass, 'public.site_items'::regclass)
UNION ALL SELECT 'client_grants', table_name, count(*)::text FROM information_schema.role_table_grants
  WHERE table_schema = 'public' AND table_name IN ('worker_info_summaries', 'site_items') AND grantee IN ('anon', 'authenticated', 'PUBLIC') GROUP BY 2
UNION ALL SELECT 'sites_without_board', '', count(*)::text FROM public.sites s
  WHERE NOT EXISTS (SELECT 1 FROM public.site_items i WHERE i.site_id = s.id AND i.kind = 'electrical_board')
UNION ALL SELECT 'health', h.check_name, h.ok || ' ' || h.detail FROM public.safedoc_health_check() h;
