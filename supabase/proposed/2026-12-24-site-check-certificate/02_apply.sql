-- 2026-12-24 (owner request): the licence / certificate of whoever signs (electrician, scaffold builder), image or PDF. Additive.
ALTER TABLE public.site_checks ADD COLUMN license_file_url text;
CREATE INDEX site_checks_license_file_idx ON public.site_checks (license_file_url) WHERE license_file_url IS NOT NULL;
CREATE OR REPLACE VIEW public.site_checks_latest WITH (security_invoker = true) AS
  SELECT DISTINCT ON (site_id, item_id, check_type) *
  FROM public.site_checks ORDER BY site_id, item_id, check_type, performed_at DESC, created_at DESC;
REVOKE ALL ON public.site_checks_latest FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.site_checks_latest TO service_role;
DO $$
DECLARE d text;
BEGIN
  d := replace(pg_get_functiondef('public.safedoc_health_check()'::regprocedure), $q$('site_checks_latest', 'fixes_id')$q$,
    $q$('site_checks_latest', 'fixes_id'), ('site_checks_latest', 'license_file_url')$q$);
  IF position('license_file_url' IN d) = 0 THEN RAISE EXCEPTION 'safedoc_health_check patch did not apply'; END IF;
  EXECUTE d;
END $$;
NOTIFY pgrst, 'reload schema';
