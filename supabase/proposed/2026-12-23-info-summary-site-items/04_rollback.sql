-- Roll the APP back first (the new code reads these tables). Refuses to run once real records exist,
-- so a signed summary or check is never lost; then export them before dropping.
DO $$
DECLARE d text;
BEGIN
  IF EXISTS (SELECT 1 FROM public.worker_info_summaries) OR EXISTS (SELECT 1 FROM public.site_checks WHERE item_id IS NOT NULL OR method = 'signed' OR check_type = 'fire_extinguishers') THEN
    RAISE EXCEPTION 'signed records exist - export them before rolling back';
  END IF;
  d := pg_get_functiondef('public.safedoc_health_check()'::regprocedure);
  d := replace(d, $q$, ('worker_info_summaries', 'occupations'), ('site_items', 'reapprove_at'), ('site_checks', 'item_id'), ('site_checks_latest', 'item_id')$q$, '');
  d := replace(d, $q$, 'worker_info_summaries', 'site_items'$q$, '');
  IF position('worker_info_summaries' IN d) > 0 OR position('site_items' IN d) > 0 THEN RAISE EXCEPTION 'health check rollback did not apply'; END IF;
  EXECUTE d;
  DROP VIEW public.site_checks_latest;
  DROP INDEX public.site_checks_latest_idx;
  ALTER TABLE public.site_checks
    DROP CONSTRAINT site_checks_item_fkey, DROP CONSTRAINT site_checks_signed_has_signer, DROP CONSTRAINT site_checks_check_type_check,
    DROP COLUMN item_id, DROP COLUMN method, DROP COLUMN signer_name, DROP COLUMN signer_role, DROP COLUMN signer_license,
    ADD CONSTRAINT site_checks_check_type_check CHECK (check_type IN ('safety_plan', 'notice_6a', 'controller_appointment', 'controller_visit',
      'implementation_control', 'site_sign', 'temp_electric', 'rcd_test', 'first_aid', 'noise_survey', 'engineering_plans'));
  DROP TABLE public.site_items;
  DROP TABLE public.worker_info_summaries;
END $$;
NOTIFY pgrst, 'reload schema';
