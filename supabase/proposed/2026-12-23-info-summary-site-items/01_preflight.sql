-- Read only. Expected: both tables absent, both anchors true, and no temp_electric / rcd_test rows (2026-12-23: none).
SELECT 'exists' k, c n, to_regclass('public.' || c)::text v FROM unnest(ARRAY['worker_info_summaries', 'site_items']) c
UNION ALL SELECT 'anchor', a, (position(a IN pg_get_functiondef('public.safedoc_health_check()'::regprocedure)) > 0)::text
  FROM unnest(ARRAY[$q$('equipment_moves', 'target_before')) req(t, c)$q$, $q$'sites', 'site_checks', 'occupational_health_exams']) x$q$]) a
UNION ALL SELECT 'checks', check_type, count(*)::text FROM public.site_checks GROUP BY 2
UNION ALL SELECT 'sites', company_id::text, count(*)::text FROM public.sites GROUP BY 2;
