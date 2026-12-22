-- Read-only. Expect: new_objects 0, anchor > 0, health_failures 0.
SELECT (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND column_name='moved_to_id' AND table_name IN ('vehicles','heavy_equipment'))
     + (SELECT count(*) FROM pg_class WHERE oid = to_regclass('public.equipment_moves')) AS new_objects,
       (SELECT count(*) FROM public.vehicles) AS vehicles, (SELECT count(*) FROM public.heavy_equipment) AS heavy_equipment,
       position($q$('heavy_equipment', 'mandatory_insurance_required')) req(t, c)$q$ IN pg_get_functiondef('public.safedoc_health_check()'::regprocedure)) AS anchor,
       (SELECT count(*) FROM public.safedoc_health_check() WHERE NOT ok) AS health_failures;
