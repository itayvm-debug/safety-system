-- Read only. Expected: 0, true.
SELECT (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='site_checks' AND column_name='license_file_url') col,
  position($q$('site_checks_latest', 'fixes_id')$q$ IN pg_get_functiondef('public.safedoc_health_check()'::regprocedure)) > 0 anchor;
