-- 2026-12-08 briefing instructors (תקנות מסירת מידע והדרכת עובדים, תיקון 2026, תקנה 3(א3) + התוספת הראשונה).
-- A briefing may only be given by a "בעל מקצוע מתאים" who signed the First-Schedule declaration.
-- briefing_instructors: per company; the declaration is signed digitally in the app (declaration PDF +
-- signature in the worker-files bucket). Signed rows are never edited (the API locks them) or deleted
-- while a briefing references them (FK RESTRICT). safety_briefings.instructor_id: NULL for older rows.
BEGIN;

CREATE TABLE public.briefing_instructors (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id            uuid NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  full_name             text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 2 AND 120),
  id_number             text NOT NULL CHECK (length(btrim(id_number)) BETWEEN 5 AND 20),
  role                  text NOT NULL CHECK (length(btrim(role)) BETWEEN 2 AND 120),
  experience            text NOT NULL CHECK (length(btrim(experience)) BETWEEN 2 AND 2000),
  training              text NOT NULL CHECK (length(btrim(training)) BETWEEN 2 AND 2000),
  other_qualifications  text CHECK (other_qualifications IS NULL OR length(other_qualifications) <= 2000),
  phone                 text NOT NULL CHECK (length(btrim(phone)) BETWEEN 9 AND 20),
  email                 text CHECK (email IS NULL OR length(email) <= 200),
  topics                text[] NOT NULL DEFAULT '{}',
  other_topics          text CHECK (other_topics IS NULL OR length(other_topics) <= 500),
  declaration_pdf_url   text,
  signature_url         text,
  signed_at             timestamptz,
  is_active             boolean NOT NULL DEFAULT true,
  created_by            uuid,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT briefing_instructors_has_topic CHECK (cardinality(topics) > 0 OR other_topics IS NOT NULL),
  CONSTRAINT briefing_instructors_signed_complete CHECK (
    (signed_at IS NULL) = (declaration_pdf_url IS NULL) AND (signed_at IS NULL) = (signature_url IS NULL))
);
CREATE INDEX briefing_instructors_company_idx ON public.briefing_instructors (company_id);
ALTER TABLE public.briefing_instructors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.briefing_instructors FROM anon, authenticated;

ALTER TABLE public.safety_briefings
  ADD COLUMN instructor_id uuid REFERENCES public.briefing_instructors(id) ON DELETE RESTRICT;
CREATE INDEX safety_briefings_instructor_idx ON public.safety_briefings (instructor_id);

-- Health check: the table and the column are required by the code.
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
    'briefing_instructors']) x
  WHERE to_regclass('public.' || x) IS NULL;
  check_name := 'required tables'; ok := v IS NULL; detail := coalesce('missing: ' || v, 'present'); RETURN NEXT;

  SELECT count(*) INTO n FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'safety_briefings' AND column_name = 'instructor_id';
  check_name := 'safety_briefings.instructor_id'; ok := n = 1; detail := CASE WHEN n = 1 THEN 'present' ELSE 'missing' END; RETURN NEXT;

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
