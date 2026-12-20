-- Rollback of 02_apply. Refuses when a permit file, expiry, "not required" mark or kind was already
-- saved (that would drop business data): export those rows first, e.g.
--   SELECT id, company_id, description, equipment_kind, police_permit_file_url, police_permit_expiry,
--          police_permit_required FROM public.heavy_equipment
--    WHERE equipment_kind IS NOT NULL OR police_permit_file_url IS NOT NULL
--       OR police_permit_expiry IS NOT NULL OR NOT police_permit_required;
-- Deploy the previous app version first (the code reads and writes these columns).
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.heavy_equipment
              WHERE equipment_kind IS NOT NULL OR police_permit_file_url IS NOT NULL
                 OR police_permit_expiry IS NOT NULL OR NOT police_permit_required) THEN
    RAISE EXCEPTION 'heavy_equipment has saved traffic-permit data — export it before rolling back';
  END IF;
END $$;

DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.safedoc_health_check()'::regprocedure);
  d := replace(d, $q$, ('heavy_equipment', 'equipment_kind'), ('heavy_equipment', 'police_permit_file_url'), ('heavy_equipment', 'police_permit_expiry'), ('heavy_equipment', 'police_permit_required')) req(t, c)$q$,
                  $q$) req(t, c)$q$);
  EXECUTE d;
END $$;

ALTER TABLE public.heavy_equipment
  DROP COLUMN police_permit_required,
  DROP COLUMN police_permit_expiry,
  DROP COLUMN police_permit_file_url,
  DROP COLUMN equipment_kind;
COMMIT;
