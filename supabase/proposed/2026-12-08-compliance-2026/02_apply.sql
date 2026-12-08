-- 2026-12-08 compliance 2026 (owner request: "להתאים את הכל"). Sources: the risk-management-plan skill's
-- regulations map (construction regulations as amended from 16.10.2026, information & training regulations).
--  1. companies.foreign_training_exempt(+_reason): a company may be temporarily exempt from the 8-hour
--     foreign-worker training (reg. 3א, temporary order 16.10.2026–15.10.2028). Eilat has no recognized
--     training institution yet (owner, 2026-12-08) — set for the Eilat company in 02b.
--  2. workers.first_entry_date / citizenship: needed for the 3א deadline and the training-register appendix.
--  3. foreign_worker_trainings: the 3א training record (institution, date, hours, certificate file).
--  4. heavy_equipment / lifting_equipment.inspection_class: the authorized-inspector interval (6/14/26 months).
--  5. sites + site_checks: site-level duties (safety plan, 6א notice, safety controller, electrical checks…).
-- Additive only: no existing row changes (except the Eilat exemption flag in 02b).
BEGIN;

ALTER TABLE public.companies
  ADD COLUMN foreign_training_exempt boolean NOT NULL DEFAULT false,
  ADD COLUMN foreign_training_exempt_reason text
    CHECK (foreign_training_exempt_reason IS NULL OR length(foreign_training_exempt_reason) <= 500);

ALTER TABLE public.workers
  ADD COLUMN first_entry_date date,
  ADD COLUMN citizenship text CHECK (citizenship IS NULL OR length(btrim(citizenship)) BETWEEN 2 AND 60);

CREATE TABLE public.foreign_worker_trainings (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id     uuid NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  worker_id      uuid NOT NULL REFERENCES public.workers(id) ON DELETE RESTRICT,
  training_date  date NOT NULL,
  institution    text NOT NULL CHECK (length(btrim(institution)) BETWEEN 2 AND 200),
  hours          numeric(4,1) NOT NULL CHECK (hours >= 8 AND hours <= 80),
  language       text CHECK (language IS NULL OR length(language) <= 60),
  file_url       text NOT NULL,
  created_by     uuid,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX foreign_worker_trainings_worker_idx ON public.foreign_worker_trainings (worker_id);
CREATE INDEX foreign_worker_trainings_company_idx ON public.foreign_worker_trainings (company_id);
ALTER TABLE public.foreign_worker_trainings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.foreign_worker_trainings FROM anon, authenticated;

ALTER TABLE public.heavy_equipment
  ADD COLUMN inspection_class text CHECK (inspection_class IS NULL OR inspection_class IN ('accessory','tower_crane','aerial_platform','mechanized_scaffold','mobile_crane','forklift','telehandler','winch','pile_driver','air_receiver','none'));
ALTER TABLE public.lifting_equipment
  ADD COLUMN inspection_class text CHECK (inspection_class IS NULL OR inspection_class IN ('accessory','tower_crane','aerial_platform','mechanized_scaffold','mobile_crane','forklift','telehandler','winch','pile_driver','air_receiver','none'));

CREATE TABLE public.sites (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  name        text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 200),
  address     text CHECK (address IS NULL OR length(address) <= 300),
  manager_id  uuid REFERENCES public.workers(id) ON DELETE SET NULL,
  is_active   boolean NOT NULL DEFAULT true,
  created_by  uuid,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sites_company_idx ON public.sites (company_id);
ALTER TABLE public.sites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sites FROM anon, authenticated;

CREATE TABLE public.site_checks (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    uuid NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  site_id       uuid NOT NULL REFERENCES public.sites(id) ON DELETE RESTRICT,
  check_type    text NOT NULL CHECK (check_type IN ('safety_plan','notice_6a','controller_appointment','controller_visit','implementation_control','site_sign','temp_electric','rcd_test','first_aid','noise_survey','engineering_plans')),
  performed_at  date NOT NULL,
  expiry_date   date,
  file_url      text NOT NULL,
  notes         text CHECK (notes IS NULL OR length(notes) <= 1000),
  created_by    uuid,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX site_checks_site_idx ON public.site_checks (site_id);
CREATE INDEX site_checks_company_idx ON public.site_checks (company_id);
ALTER TABLE public.site_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.site_checks FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.safedoc_health_check()
 RETURNS TABLE(check_name text, ok boolean, detail text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v text;
  n bigint;
BEGIN
  SELECT string_agg(x, ', ') INTO v FROM unnest(ARRAY[
    'public.rate_limit_check(text,text,integer,integer,inet,uuid)',
    'public.rate_limit_cleanup(integer)']) x
  WHERE to_regprocedure(x) IS NULL;
  check_name := 'required functions'; ok := v IS NULL; detail := coalesce('missing: ' || v, 'present'); RETURN NEXT;

  SELECT string_agg(x, ', ') INTO v FROM unnest(ARRAY[
    'rate_limit_events', 'companies', 'company_members', 'profiles', 'workers', 'documents',
    'safety_briefings', 'height_restrictions', 'professional_licenses', 'manager_licenses',
    'vehicles', 'vehicle_licenses', 'vehicle_insurances', 'heavy_equipment', 'heavy_equipment_insurances',
    'lifting_equipment', 'lifting_machine_appointments', 'subcontractors', 'entity_notes',
    'site_feedback', 'legal_acceptances', 'audit_logs', 'user_mfa_factors', 'app_error_events',
    'briefing_instructors', 'foreign_worker_trainings', 'sites', 'site_checks']) x
  WHERE to_regclass('public.' || x) IS NULL;
  check_name := 'required tables'; ok := v IS NULL; detail := coalesce('missing: ' || v, 'present'); RETURN NEXT;

  -- Columns the code reads (2026-12-08 instructors; 2026-12-08 compliance-2026).
  SELECT string_agg(t || '.' || c, ', ') INTO v FROM (VALUES
    ('safety_briefings', 'instructor_id'),
    ('companies', 'foreign_training_exempt'), ('companies', 'foreign_training_exempt_reason'),
    ('workers', 'first_entry_date'), ('workers', 'citizenship'),
    ('heavy_equipment', 'inspection_class'), ('lifting_equipment', 'inspection_class')) req(t, c)
  WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns ic
                    WHERE ic.table_schema = 'public' AND ic.table_name = req.t AND ic.column_name = req.c);
  check_name := 'required columns'; ok := v IS NULL; detail := coalesce('missing: ' || v, 'present'); RETURN NEXT;

  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO v
  FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity;
  check_name := 'RLS on every table'; ok := v IS NULL; detail := coalesce('RLS off: ' || v, 'all on'); RETURN NEXT;

  SELECT string_agg(DISTINCT c.relname, ', ') INTO v
  FROM pg_class c
  CROSS JOIN unnest(ARRAY['anon', 'authenticated']) r
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
    AND (has_table_privilege(r::name, c.oid, 'SELECT') OR has_table_privilege(r::name, c.oid, 'INSERT')
         OR has_table_privilege(r::name, c.oid, 'UPDATE') OR has_table_privilege(r::name, c.oid, 'DELETE')
         OR has_table_privilege(r::name, c.oid, 'TRUNCATE'));
  check_name := 'no client table access'; ok := v IS NULL; detail := coalesce('client access: ' || v, 'none'); RETURN NEXT;

  SELECT string_agg(p.oid::regprocedure::text, ', ') INTO v
  FROM pg_proc p
  WHERE p.pronamespace = 'public'::regnamespace AND p.prorettype <> 'trigger'::regtype
    AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'));
  check_name := 'no client-callable functions'; ok := v IS NULL; detail := coalesce('callable: ' || v, 'none'); RETURN NEXT;

  SELECT string_agg(tablename || '.' || policyname, ', ') INTO v
  FROM pg_policies
  WHERE schemaname IN ('public', 'storage')
    AND (qual = 'true' OR with_check = 'true')
    AND NOT (roles = ARRAY['service_role']::name[]);
  check_name := 'no USING (true) policies'; ok := v IS NULL; detail := coalesce(v, 'none'); RETURN NEXT;

  SELECT string_agg(DISTINCT da.defaclobjtype::text || '->' || pg_get_userbyid(a.grantee), ', ') INTO v
  FROM pg_default_acl da CROSS JOIN LATERAL aclexplode(da.defaclacl) a
  WHERE da.defaclrole = 'postgres'::regrole AND da.defaclnamespace = 'public'::regnamespace
    AND a.grantee <> 0 AND pg_get_userbyid(a.grantee) IN ('anon', 'authenticated');
  check_name := 'closed defaults for new objects'; ok := v IS NULL; detail := coalesce('open: ' || v, 'closed'); RETURN NEXT;

  SELECT count(*) INTO n FROM storage.buckets WHERE id = 'worker-files' AND NOT public;
  check_name := 'worker-files bucket private'; ok := n = 1; detail := CASE WHEN n = 1 THEN 'private' ELSE 'missing or public' END; RETURN NEXT;

  SELECT count(*) INTO n FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects';
  check_name := 'no storage.objects policies'; ok := n = 0; detail := n || ' policies'; RETURN NEXT;

  SELECT count(*) INTO n FROM public.rate_limit_events WHERE created_at < now() - interval '72 hours';
  check_name := 'rate-limit cleanup running'; ok := n = 0; detail := n || ' events older than 72h'; RETURN NEXT;

  IF to_regclass('public.app_error_events') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.app_error_events WHERE created_at < now() - interval ''35 days''' INTO n;
    check_name := 'error-event cleanup running'; ok := n = 0; detail := n || ' events older than 35 days'; RETURN NEXT;
  END IF;

  -- Worker identity is unique per company, never globally (2026-12-03, supabase/proposed/2026-12-03-worker-identity-isolation).
  -- The global indexes blocked company B from registering a worker that company A already has.
  SELECT string_agg(x, ', ') INTO v FROM (
    SELECT 'missing ' || i AS x
    FROM unnest(ARRAY['workers_company_national_id_unique', 'workers_company_passport_number_unique']) i
    WHERE NOT EXISTS (
      SELECT 1 FROM pg_index ix JOIN pg_class c ON c.oid = ix.indexrelid
      WHERE c.relnamespace = 'public'::regnamespace AND c.relname = i
        AND ix.indrelid = to_regclass('public.workers') AND ix.indisunique AND ix.indisvalid AND ix.indnatts = 2)
    UNION ALL
    SELECT 'global ' || i
    FROM unnest(ARRAY['workers_national_id_unique', 'workers_passport_number_unique']) i
    WHERE to_regclass('public.' || i) IS NOT NULL) t;
  check_name := 'worker identity unique per company'; ok := v IS NULL; detail := coalesce(v, 'per-company indexes only'); RETURN NEXT;
END;
$function$;
REVOKE ALL ON FUNCTION public.safedoc_health_check() FROM PUBLIC, anon, authenticated;

COMMIT;
