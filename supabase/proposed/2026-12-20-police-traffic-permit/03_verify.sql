-- Expect: 4 columns, every existing row required = true with no kind/file/date, same row count as
-- 01_preflight, no client privilege, RLS on, and the health check passing (14/14).
SELECT (SELECT count(*) FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'heavy_equipment'
           AND column_name IN ('equipment_kind', 'police_permit_file_url', 'police_permit_expiry', 'police_permit_required')) AS new_cols,
       (SELECT count(*) FROM public.heavy_equipment) AS heavy_equipment_rows,
       (SELECT count(*) FROM public.heavy_equipment WHERE police_permit_required) AS required_rows,
       (SELECT count(*) FROM public.heavy_equipment
         WHERE equipment_kind IS NOT NULL OR police_permit_file_url IS NOT NULL OR police_permit_expiry IS NOT NULL) AS filled_rows,
       (SELECT count(*) FROM public.heavy_equipment WHERE license_file_url IS NOT NULL) AS with_license_file,
       (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.heavy_equipment'::regclass) AS rls,
       has_table_privilege('authenticated', 'public.heavy_equipment', 'SELECT') AS client_select,
       has_table_privilege('anon', 'public.heavy_equipment', 'SELECT') AS anon_select;
SELECT * FROM public.safedoc_health_check();
