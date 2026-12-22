-- Expect: columns 2, moved 0 right after apply, rls true, client_access false, service_exec true, health_failures 0.
SELECT (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND column_name='moved_to_id') AS columns,
       (SELECT count(*) FROM public.vehicles) AS vehicles, (SELECT count(*) FROM public.heavy_equipment) AS heavy_equipment,
       (SELECT count(*) FROM public.equipment_moves) AS moved,
       (SELECT relrowsecurity FROM pg_class WHERE oid='public.equipment_moves'::regclass) AS rls,
       has_table_privilege('anon','public.equipment_moves','SELECT') OR has_table_privilege('authenticated','public.equipment_moves','SELECT')
         OR has_function_privilege('anon','public.move_equipment(uuid,uuid,text,text,text,text,uuid,text)','EXECUTE')
         OR has_function_privilege('authenticated','public.move_equipment(uuid,uuid,text,text,text,text,uuid,text)','EXECUTE') AS client_access,
       has_function_privilege('service_role','public.move_equipment(uuid,uuid,text,text,text,text,uuid,text)','EXECUTE') AS service_exec,
       (SELECT count(*) FROM public.safedoc_health_check() WHERE NOT ok) AS health_failures;
