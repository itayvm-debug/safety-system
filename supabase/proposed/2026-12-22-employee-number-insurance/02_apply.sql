-- 2026-12-22 (owner request). Additive only; no existing row changes meaning.
--  1. workers.employee_number: the company's own internal number. Optional, stays when the passport
--     changes. Unique inside a company (the same number in another company is allowed).
--  2. heavy_equipment.mandatory_insurance_required: default true. false = "not required" (covered by the
--     site / company policy). Never clears an insurance file or date. Heavy equipment only.
-- Both tables already have RLS and no client grants; new columns inherit that.
BEGIN;

ALTER TABLE public.workers ADD COLUMN employee_number text
  CHECK (employee_number IS NULL OR (employee_number = btrim(employee_number) AND char_length(employee_number) BETWEEN 1 AND 20));
CREATE UNIQUE INDEX workers_company_employee_number_unique
  ON public.workers (company_id, employee_number) WHERE employee_number IS NOT NULL;

ALTER TABLE public.heavy_equipment
  ADD COLUMN mandatory_insurance_required boolean NOT NULL DEFAULT true;

DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.safedoc_health_check()'::regprocedure);
  d := replace(d, $q$('heavy_equipment', 'police_permit_required')) req(t, c)$q$,
                  $q$('heavy_equipment', 'police_permit_required'), ('workers', 'employee_number'), ('heavy_equipment', 'mandatory_insurance_required')) req(t, c)$q$);
  IF position('mandatory_insurance_required' IN d) = 0 THEN
    RAISE EXCEPTION 'safedoc_health_check patch did not apply';
  END IF;
  EXECUTE d;
END $$;

COMMIT;
