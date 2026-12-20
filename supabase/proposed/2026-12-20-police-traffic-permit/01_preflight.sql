-- Read-only. Expect: none of the 4 new columns exist yet, health check 14/14 ok,
-- and the row count to compare after 02_apply.
SELECT (SELECT count(*) FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'heavy_equipment'
           AND column_name IN ('equipment_kind', 'police_permit_file_url', 'police_permit_expiry', 'police_permit_required')) AS new_cols,
       (SELECT count(*) FROM public.heavy_equipment) AS heavy_equipment_rows,
       (SELECT count(*) FROM public.heavy_equipment WHERE license_file_url IS NOT NULL) AS with_license_file,
       position($q$('workers', 'noise_exposed')) req(t, c)$q$
         IN pg_get_functiondef('public.safedoc_health_check()'::regprocedure)) AS health_patch_anchor,
       (SELECT count(*) FROM public.safedoc_health_check()) AS health_checks,
       (SELECT count(*) FROM public.safedoc_health_check() WHERE NOT ok) AS health_failures;
-- 2026-12-20 result: new_cols 0, heavy_equipment_rows 21, health_patch_anchor > 0, 14 checks, 0 failures.
