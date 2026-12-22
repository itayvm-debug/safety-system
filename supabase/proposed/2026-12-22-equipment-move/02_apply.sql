-- 2026-12-22 (owner request): move a record between heavy equipment and vehicles.
-- The source row is never deleted: it is archived with moved_to_id = the record that replaced it. Moving
-- back re-activates that same row, so data that exists on one side only (inspection, police permit,
-- subcontractor, manager, notes) is not lost. equipment_moves keeps the target as it was before.
BEGIN;

ALTER TABLE public.vehicles        ADD COLUMN moved_to_id uuid, ADD CONSTRAINT vehicles_moved_is_archived        CHECK (moved_to_id IS NULL OR is_archived);
ALTER TABLE public.heavy_equipment ADD COLUMN moved_to_id uuid, ADD CONSTRAINT heavy_equipment_moved_is_archived CHECK (moved_to_id IS NULL OR is_archived);

CREATE TABLE public.equipment_moves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  direction text NOT NULL CHECK (direction IN ('to_vehicle', 'to_heavy')),
  source_id uuid NOT NULL,
  target_id uuid NOT NULL,
  merged boolean NOT NULL,
  target_before jsonb,
  moved_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX equipment_moves_company_idx ON public.equipment_moves (company_id, created_at DESC);
ALTER TABLE public.equipment_moves ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.equipment_moves FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.equipment_moves TO service_role;

CREATE FUNCTION public.move_equipment(
  p_company_id uuid, p_source_id uuid, p_direction text,
  p_name text, p_number text, p_kind text, p_merge_into uuid, p_by text
) RETURNS uuid LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $fn$
DECLARE
  h heavy_equipment%ROWTYPE; v vehicles%ROWTYPE; lic vehicle_licenses%ROWTYPE;
  t uuid; before_row jsonb; is_merge boolean := p_merge_into IS NOT NULL;
BEGIN
  IF p_direction = 'to_vehicle' THEN
    SELECT * INTO h FROM heavy_equipment WHERE id = p_source_id AND company_id = p_company_id AND NOT is_archived FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'source not found' USING ERRCODE = 'P0002'; END IF;
    IF is_merge THEN
      SELECT id INTO t FROM vehicles WHERE id = p_merge_into AND company_id = p_company_id AND NOT is_archived FOR UPDATE;
      IF t IS NULL THEN RAISE EXCEPTION 'target not found' USING ERRCODE = 'P0002'; END IF;
    ELSE
      SELECT id INTO t FROM vehicles WHERE moved_to_id = h.id AND company_id = p_company_id ORDER BY archived_at DESC NULLS LAST LIMIT 1 FOR UPDATE;
    END IF;
    IF t IS NOT NULL THEN
      SELECT to_jsonb(x) || jsonb_build_object(
        'licenses',   (SELECT jsonb_agg(to_jsonb(l)) FROM vehicle_licenses l WHERE l.vehicle_id = x.id),
        'insurances', (SELECT jsonb_agg(to_jsonb(i)) FROM vehicle_insurances i WHERE i.vehicle_id = x.id))
        INTO before_row FROM vehicles x WHERE x.id = t;
    END IF;

    IF is_merge THEN
      UPDATE vehicles SET image_url = coalesce(image_url, h.image_url), project_name = coalesce(project_name, h.project_name), updated_at = now() WHERE id = t;
      SELECT * INTO lic FROM vehicle_licenses WHERE vehicle_id = t ORDER BY (file_url IS NOT NULL) DESC, expiry_date DESC NULLS LAST LIMIT 1;
      IF h.license_file_url IS NOT NULL THEN
        IF lic.id IS NULL THEN
          INSERT INTO vehicle_licenses (company_id, vehicle_id, file_url, expiry_date) VALUES (p_company_id, t, h.license_file_url, h.license_expiry);
        ELSIF lic.file_url IS NULL OR coalesce(h.license_expiry, '-infinity') > coalesce(lic.expiry_date, '-infinity') THEN
          UPDATE vehicle_licenses SET file_url = h.license_file_url, expiry_date = h.license_expiry, updated_at = now() WHERE id = lic.id;
        END IF;
      END IF;
      INSERT INTO vehicle_insurances AS c (company_id, vehicle_id, insurance_type, file_url, expiry_date)
        SELECT p_company_id, t, insurance_type, file_url, expiry_date FROM heavy_equipment_insurances WHERE heavy_equipment_id = h.id AND file_url IS NOT NULL
        ON CONFLICT (vehicle_id, insurance_type) DO UPDATE SET file_url = excluded.file_url, expiry_date = excluded.expiry_date, updated_at = now()
        WHERE c.file_url IS NULL OR coalesce(excluded.expiry_date, '-infinity') > coalesce(c.expiry_date, '-infinity');
    ELSE
      IF t IS NULL THEN
        INSERT INTO vehicles (company_id, vehicle_type, vehicle_number, model, image_url, project_name, is_active)
          VALUES (p_company_id, p_name, p_number, h.manufacturer, h.image_url, h.project_name, h.is_active) RETURNING id INTO t;
      ELSE
        UPDATE vehicles SET vehicle_type = p_name, vehicle_number = p_number, image_url = h.image_url, project_name = h.project_name,
          is_active = h.is_active, is_archived = false, archived_at = NULL, archived_by = NULL, moved_to_id = NULL, updated_at = now() WHERE id = t;
        DELETE FROM vehicle_licenses WHERE vehicle_id = t;
        DELETE FROM vehicle_insurances WHERE vehicle_id = t;
      END IF;
      IF h.license_file_url IS NOT NULL OR h.license_expiry IS NOT NULL THEN
        INSERT INTO vehicle_licenses (company_id, vehicle_id, file_url, expiry_date) VALUES (p_company_id, t, h.license_file_url, h.license_expiry);
      END IF;
      INSERT INTO vehicle_insurances (company_id, vehicle_id, insurance_type, file_url, expiry_date)
        SELECT p_company_id, t, insurance_type, file_url, expiry_date FROM heavy_equipment_insurances WHERE heavy_equipment_id = h.id;
    END IF;
    UPDATE entity_notes SET entity_type = 'vehicle', entity_id = t WHERE entity_type = 'heavy_equipment' AND entity_id = h.id AND company_id = p_company_id;
    UPDATE heavy_equipment SET is_archived = true, archived_at = now(), archived_by = p_by, moved_to_id = t WHERE id = h.id;

  ELSIF p_direction = 'to_heavy' THEN
    SELECT * INTO v FROM vehicles WHERE id = p_source_id AND company_id = p_company_id AND NOT is_archived FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'source not found' USING ERRCODE = 'P0002'; END IF;
    SELECT * INTO lic FROM vehicle_licenses WHERE vehicle_id = v.id ORDER BY (file_url IS NOT NULL) DESC, expiry_date DESC NULLS LAST LIMIT 1;
    IF is_merge THEN
      SELECT id INTO t FROM heavy_equipment WHERE id = p_merge_into AND company_id = p_company_id AND NOT is_archived FOR UPDATE;
      IF t IS NULL THEN RAISE EXCEPTION 'target not found' USING ERRCODE = 'P0002'; END IF;
    ELSE
      SELECT id INTO t FROM heavy_equipment WHERE moved_to_id = v.id AND company_id = p_company_id ORDER BY archived_at DESC NULLS LAST LIMIT 1 FOR UPDATE;
    END IF;
    IF t IS NOT NULL THEN
      SELECT to_jsonb(x) || jsonb_build_object('insurances', (SELECT jsonb_agg(to_jsonb(i)) FROM heavy_equipment_insurances i WHERE i.heavy_equipment_id = x.id))
        INTO before_row FROM heavy_equipment x WHERE x.id = t;
    END IF;

    IF is_merge THEN
      UPDATE heavy_equipment SET image_url = coalesce(image_url, v.image_url), project_name = coalesce(project_name, v.project_name) WHERE id = t;
      UPDATE heavy_equipment SET license_file_url = lic.file_url, license_expiry = lic.expiry_date
        WHERE id = t AND lic.file_url IS NOT NULL
          AND (license_file_url IS NULL OR coalesce(lic.expiry_date, '-infinity') > coalesce(license_expiry, '-infinity'));
      INSERT INTO heavy_equipment_insurances AS c (company_id, heavy_equipment_id, insurance_type, file_url, expiry_date)
        SELECT p_company_id, t, insurance_type, file_url, expiry_date FROM vehicle_insurances WHERE vehicle_id = v.id AND file_url IS NOT NULL
        ON CONFLICT (heavy_equipment_id, insurance_type) DO UPDATE SET file_url = excluded.file_url, expiry_date = excluded.expiry_date
        WHERE c.file_url IS NULL OR coalesce(excluded.expiry_date, '-infinity') > coalesce(c.expiry_date, '-infinity');
    ELSE
      IF t IS NULL THEN
        INSERT INTO heavy_equipment (company_id, description, license_number, equipment_kind, image_url, project_name, is_active, license_file_url, license_expiry)
          VALUES (p_company_id, p_name, p_number, p_kind, v.image_url, v.project_name, v.is_active, lic.file_url, lic.expiry_date) RETURNING id INTO t;
      ELSE
        UPDATE heavy_equipment SET description = p_name, license_number = p_number, equipment_kind = coalesce(p_kind, equipment_kind),
          image_url = v.image_url, project_name = v.project_name, is_active = v.is_active, license_file_url = lic.file_url, license_expiry = lic.expiry_date,
          is_archived = false, archived_at = NULL, archived_by = NULL, moved_to_id = NULL WHERE id = t;
        DELETE FROM heavy_equipment_insurances WHERE heavy_equipment_id = t;
      END IF;
      INSERT INTO heavy_equipment_insurances (company_id, heavy_equipment_id, insurance_type, file_url, expiry_date)
        SELECT p_company_id, t, insurance_type, file_url, expiry_date FROM vehicle_insurances WHERE vehicle_id = v.id;
    END IF;
    UPDATE entity_notes SET entity_type = 'heavy_equipment', entity_id = t WHERE entity_type = 'vehicle' AND entity_id = v.id AND company_id = p_company_id;
    UPDATE vehicles SET is_archived = true, archived_at = now(), archived_by = p_by, moved_to_id = t, updated_at = now() WHERE id = v.id;
  ELSE
    RAISE EXCEPTION 'bad direction';
  END IF;

  INSERT INTO equipment_moves (company_id, direction, source_id, target_id, merged, target_before, moved_by)
    VALUES (p_company_id, p_direction, p_source_id, t, is_merge, before_row, p_by);
  RETURN t;
END $fn$;
REVOKE ALL ON FUNCTION public.move_equipment(uuid, uuid, text, text, text, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.move_equipment(uuid, uuid, text, text, text, text, uuid, text) TO service_role;

DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.safedoc_health_check()'::regprocedure);
  d := replace(d, $q$('heavy_equipment', 'mandatory_insurance_required')) req(t, c)$q$,
                  $q$('heavy_equipment', 'mandatory_insurance_required'), ('vehicles', 'moved_to_id'), ('heavy_equipment', 'moved_to_id'), ('equipment_moves', 'target_before')) req(t, c)$q$);
  IF position('target_before' IN d) = 0 THEN RAISE EXCEPTION 'safedoc_health_check patch did not apply'; END IF;
  EXECUTE d;
END $$;

COMMIT;
