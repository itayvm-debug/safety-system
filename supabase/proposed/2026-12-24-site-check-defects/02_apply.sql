-- 2026-12-24 (owner request): a check can be recorded as "not in order" with what was found and photos,
-- and the repair is a record of its own that points at the defect. Additive; existing rows are "ok".
ALTER TABLE public.site_checks
  ADD COLUMN result text NOT NULL DEFAULT 'ok' CONSTRAINT site_checks_result_check CHECK (result IN ('ok', 'defect')),
  ADD COLUMN defects jsonb,
  ADD COLUMN fix_note text CONSTRAINT site_checks_fix_note_check CHECK (char_length(fix_note) <= 1000),
  ADD COLUMN photo_urls text[] NOT NULL DEFAULT '{}' CONSTRAINT site_checks_photos_check CHECK (cardinality(photo_urls) <= 4),
  -- RESTRICT: a defect whose repair was recorded cannot be deleted
  ADD COLUMN fixes_id uuid CONSTRAINT site_checks_fixes_fkey REFERENCES public.site_checks (id) ON DELETE RESTRICT,
  ADD CONSTRAINT site_checks_defects_check CHECK (
    CASE WHEN result = 'defect' THEN defects IS NOT NULL AND jsonb_typeof(defects) = 'array' AND defects <> '[]'::jsonb ELSE defects IS NULL END),
  ADD CONSTRAINT site_checks_fix_check CHECK (fixes_id IS NULL OR (result = 'ok' AND fix_note IS NOT NULL));
CREATE UNIQUE INDEX site_checks_fixes_unique ON public.site_checks (fixes_id) WHERE fixes_id IS NOT NULL;

CREATE OR REPLACE VIEW public.site_checks_latest WITH (security_invoker = true) AS
  SELECT DISTINCT ON (site_id, item_id, check_type) *
  FROM public.site_checks ORDER BY site_id, item_id, check_type, performed_at DESC, created_at DESC;
REVOKE ALL ON public.site_checks_latest FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.site_checks_latest TO service_role;

DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.safedoc_health_check()'::regprocedure);
  d := replace(d, $q$('site_checks_latest', 'item_id')$q$, $q$('site_checks_latest', 'item_id'), ('site_checks', 'fixes_id'), ('site_checks_latest', 'fixes_id')$q$);
  IF position($q$('site_checks_latest', 'fixes_id')$q$ IN d) = 0 THEN RAISE EXCEPTION 'safedoc_health_check patch did not apply'; END IF;
  EXECUTE d;
END $$;

NOTIFY pgrst, 'reload schema';
