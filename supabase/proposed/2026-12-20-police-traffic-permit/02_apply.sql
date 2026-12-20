-- 2026-12-20 — Israel Police traffic permit (אישור תנועה משטרת ישראל) for heavy equipment (owner request).
--  1. heavy_equipment.equipment_kind: structured kind of the machine (lib/compliance/equipment-kinds.ts).
--     NULL = not classified yet. 'truck' exempts the machine from the traffic permit.
--  2. police_permit_file_url / police_permit_expiry: the permit file and its expiry, typed by hand from
--     the permit (no automatic one-year validity).
--  3. police_permit_required: default true (required). false = marked "not required" by hand; it never
--     clears the file or the date.
-- Additive only: no data is changed. heavy_equipment already has RLS and no client grants
-- (2026-11-18 hardening); new columns inherit that. safedoc_health_check now requires the 4 columns.
BEGIN;

ALTER TABLE public.heavy_equipment
  ADD COLUMN equipment_kind text CHECK (equipment_kind IS NULL OR equipment_kind IN
    ('excavator','backhoe','mini_excavator','skid_steer','loader','roller','forklift','telehandler','trailer','truck','other')),
  ADD COLUMN police_permit_file_url text,
  ADD COLUMN police_permit_expiry date,
  ADD COLUMN police_permit_required boolean NOT NULL DEFAULT true;

DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.safedoc_health_check()'::regprocedure);
  d := replace(d, $q$('workers', 'noise_exposed')) req(t, c)$q$,
                  $q$('workers', 'noise_exposed'), ('heavy_equipment', 'equipment_kind'), ('heavy_equipment', 'police_permit_file_url'), ('heavy_equipment', 'police_permit_expiry'), ('heavy_equipment', 'police_permit_required')) req(t, c)$q$);
  IF position('police_permit_required' IN d) = 0 THEN
    RAISE EXCEPTION 'safedoc_health_check patch did not apply';
  END IF;
  EXECUTE d;
END $$;

COMMIT;
