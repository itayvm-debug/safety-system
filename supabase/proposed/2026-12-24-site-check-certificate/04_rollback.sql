-- Roll the APP back first. Refuses once a certificate was attached (export first).
DO $$
DECLARE d text;
BEGIN
  IF EXISTS (SELECT 1 FROM public.site_checks WHERE license_file_url IS NOT NULL) THEN RAISE EXCEPTION 'certificates exist - export them before rolling back'; END IF;
  d := replace(pg_get_functiondef('public.safedoc_health_check()'::regprocedure), $q$, ('site_checks_latest', 'license_file_url')$q$, '');
  IF position('license_file_url' IN d) > 0 THEN RAISE EXCEPTION 'health check rollback did not apply'; END IF;
  EXECUTE d;
END $$;
DROP VIEW public.site_checks_latest;
ALTER TABLE public.site_checks DROP COLUMN license_file_url;
CREATE VIEW public.site_checks_latest WITH (security_invoker = true) AS
  SELECT DISTINCT ON (site_id, item_id, check_type) *
  FROM public.site_checks ORDER BY site_id, item_id, check_type, performed_at DESC, created_at DESC;
REVOKE ALL ON public.site_checks_latest FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.site_checks_latest TO service_role;
NOTIFY pgrst, 'reload schema';
