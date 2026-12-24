-- Roll the APP back first. Refuses once a defect, a repair or a photo was recorded (export them first).
DO $$
DECLARE d text;
BEGIN
  IF EXISTS (SELECT 1 FROM public.site_checks WHERE result = 'defect' OR fixes_id IS NOT NULL OR photo_urls <> '{}') THEN
    RAISE EXCEPTION 'defects, repairs or photos exist - export them before rolling back';
  END IF;
  d := replace(pg_get_functiondef('public.safedoc_health_check()'::regprocedure), $q$, ('site_checks', 'fixes_id'), ('site_checks_latest', 'fixes_id')$q$, '');
  IF position('fixes_id' IN d) > 0 THEN RAISE EXCEPTION 'health check rollback did not apply'; END IF;
  EXECUTE d;
END $$;
DROP VIEW public.site_checks_latest;
ALTER TABLE public.site_checks DROP CONSTRAINT site_checks_fix_check, DROP CONSTRAINT site_checks_defects_check,
  DROP COLUMN fixes_id, DROP COLUMN photo_urls, DROP COLUMN fix_note, DROP COLUMN defects, DROP COLUMN result;
CREATE VIEW public.site_checks_latest WITH (security_invoker = true) AS
  SELECT DISTINCT ON (site_id, item_id, check_type) *
  FROM public.site_checks ORDER BY site_id, item_id, check_type, performed_at DESC, created_at DESC;
REVOKE ALL ON public.site_checks_latest FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.site_checks_latest TO service_role;
NOTIFY pgrst, 'reload schema';
