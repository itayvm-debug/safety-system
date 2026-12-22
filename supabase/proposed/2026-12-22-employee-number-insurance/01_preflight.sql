-- Read-only. Expect: new_cols 0, anchor > 0, no health failures; keep the counts for 03_verify.
SELECT (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public'
         AND ((table_name = 'workers' AND column_name = 'employee_number')
           OR (table_name = 'heavy_equipment' AND column_name = 'mandatory_insurance_required'))) AS new_cols,
       (SELECT count(*) FROM public.workers) AS workers,
       (SELECT count(*) FROM public.heavy_equipment) AS heavy_equipment,
       position($q$('heavy_equipment', 'police_permit_required')) req(t, c)$q$
         IN pg_get_functiondef('public.safedoc_health_check()'::regprocedure)) AS health_patch_anchor,
       (SELECT count(*) FROM public.safedoc_health_check() WHERE NOT ok) AS health_failures;
