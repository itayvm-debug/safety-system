-- Rollback of 02_apply. Deploy the previous app version first. Refuses when data was already saved:
--   SELECT id, company_id, employee_number FROM public.workers WHERE employee_number IS NOT NULL;
--   SELECT id, company_id FROM public.heavy_equipment WHERE NOT mandatory_insurance_required;
BEGIN;
DO $$
DECLARE d text;
BEGIN
  IF EXISTS (SELECT 1 FROM public.workers WHERE employee_number IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.heavy_equipment WHERE NOT mandatory_insurance_required) THEN
    RAISE EXCEPTION 'employee numbers or insurance exemptions were saved — export them before rolling back';
  END IF;
  d := pg_get_functiondef('public.safedoc_health_check()'::regprocedure);
  d := replace(d, $q$, ('workers', 'employee_number'), ('heavy_equipment', 'mandatory_insurance_required')) req(t, c)$q$, $q$) req(t, c)$q$);
  EXECUTE d;
END $$;
ALTER TABLE public.heavy_equipment DROP COLUMN mandatory_insurance_required;
ALTER TABLE public.workers DROP COLUMN employee_number;
COMMIT;
