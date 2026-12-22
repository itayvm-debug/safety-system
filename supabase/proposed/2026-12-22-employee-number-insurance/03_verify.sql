-- Expect: new_cols 2, same counts as 01_preflight, filled 0, not_required 0 right after apply,
-- RLS on, no client privilege, no health failures.
SELECT (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public'
         AND ((table_name = 'workers' AND column_name = 'employee_number')
           OR (table_name = 'heavy_equipment' AND column_name = 'mandatory_insurance_required'))) AS new_cols,
       (SELECT count(*) FROM public.workers) AS workers,
       (SELECT count(*) FROM public.workers WHERE employee_number IS NOT NULL) AS filled,
       (SELECT count(*) FROM public.heavy_equipment) AS heavy_equipment,
       (SELECT count(*) FROM public.heavy_equipment WHERE NOT mandatory_insurance_required) AS not_required,
       (SELECT bool_and(relrowsecurity) FROM pg_class WHERE oid IN ('public.workers'::regclass, 'public.heavy_equipment'::regclass)) AS rls,
       has_table_privilege('authenticated', 'public.workers', 'SELECT') OR has_table_privilege('anon', 'public.workers', 'SELECT')
         OR has_table_privilege('authenticated', 'public.heavy_equipment', 'SELECT') OR has_table_privilege('anon', 'public.heavy_equipment', 'SELECT') AS client_select,
       (SELECT count(*) FROM pg_indexes WHERE indexname = 'workers_company_employee_number_unique') AS unique_index,
       (SELECT count(*) FROM public.safedoc_health_check() WHERE NOT ok) AS health_failures;
