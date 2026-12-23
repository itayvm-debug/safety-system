-- 2026-12-23 (owner request).
--  1. worker_info_summaries: תמצית מידע לעובד (reg. 7), signed together with the general briefing or alone.
--  2. site_items: a board / scaffold facade / excavation on a site, each with checks of its own.
--     site_checks gains item_id and the details of a check signed in the app.
-- Additive. Existing rows keep their meaning; every existing site gets one main electrical board.

DO $$ BEGIN
  -- These two types move from the site to its boards; site-level rows would become invisible.
  IF EXISTS (SELECT 1 FROM public.site_checks WHERE check_type IN ('temp_electric', 'rcd_test')) THEN
    RAISE EXCEPTION 'site-level electrical checks exist - attach them to a board first';
  END IF;
END $$;

CREATE TABLE public.worker_info_summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  worker_id uuid NOT NULL REFERENCES public.workers(id) ON DELETE CASCADE,
  briefing_id uuid REFERENCES public.safety_briefings(id) ON DELETE SET NULL,
  mode text NOT NULL CHECK (mode IN ('system', 'external')),
  occupations text[] NOT NULL CHECK (cardinality(occupations) BETWEEN 1 AND 12),
  language text NOT NULL CHECK (language IN ('hebrew', 'arabic', 'english', 'russian', 'thai', 'sinhala', 'nepali')),
  instructor_id uuid REFERENCES public.briefing_instructors(id) ON DELETE RESTRICT,
  conducted_by text,
  file_url text NOT NULL,
  given_at date NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT worker_info_summaries_system_instructor CHECK (mode <> 'system' OR instructor_id IS NOT NULL)
);
CREATE INDEX worker_info_summaries_worker_idx ON public.worker_info_summaries (worker_id, given_at DESC);
CREATE INDEX worker_info_summaries_company_idx ON public.worker_info_summaries (company_id);
CREATE INDEX worker_info_summaries_file_idx ON public.worker_info_summaries (file_url);
CREATE INDEX worker_info_summaries_briefing_idx ON public.worker_info_summaries (briefing_id);
CREATE INDEX worker_info_summaries_instructor_idx ON public.worker_info_summaries (instructor_id);
ALTER TABLE public.worker_info_summaries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.worker_info_summaries FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.worker_info_summaries TO service_role;

CREATE TABLE public.site_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  site_id uuid NOT NULL REFERENCES public.sites(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('electrical_board', 'scaffold', 'mech_scaffold', 'formwork', 'excavation', 'demolition', 'hoist', 'power_line', 'machine')),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  is_active boolean NOT NULL DEFAULT true,
  recheck_at timestamptz,
  recheck_reason text CHECK (recheck_reason IN ('weather', 'stoppage', 'change', 'defect')),
  reapprove_at timestamptz,
  recheck_undo jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_items_id_site_unique UNIQUE (id, site_id)
);
CREATE INDEX site_items_site_idx ON public.site_items (site_id);
CREATE INDEX site_items_company_idx ON public.site_items (company_id);
ALTER TABLE public.site_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.site_items FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_items TO service_role;

ALTER TABLE public.site_checks
  ADD COLUMN item_id uuid,
  ADD COLUMN method text NOT NULL DEFAULT 'document' CHECK (method IN ('document', 'signed')),
  ADD COLUMN signer_name text CHECK (char_length(signer_name) <= 120),
  ADD COLUMN signer_role text CHECK (char_length(signer_role) <= 120),
  ADD COLUMN signer_license text CHECK (char_length(signer_license) <= 60),
  ADD CONSTRAINT site_checks_item_fkey FOREIGN KEY (item_id, site_id) REFERENCES public.site_items (id, site_id) ON DELETE RESTRICT,
  ADD CONSTRAINT site_checks_signed_has_signer CHECK (method <> 'signed' OR signer_name IS NOT NULL),
  DROP CONSTRAINT site_checks_check_type_check,
  ADD CONSTRAINT site_checks_check_type_check CHECK (check_type IN (
    'safety_plan', 'notice_6a', 'controller_appointment', 'controller_visit', 'implementation_control', 'site_sign',
    'first_aid', 'noise_survey', 'engineering_plans', 'fire_extinguishers',
    'temp_electric', 'rcd_test', 'rcd_weekly', 'scaffold_approval', 'scaffold_weekly', 'scaffold_plan',
    'mech_scaffold_inspection', 'formwork_approval', 'formwork_plan', 'excavation_daily', 'shoring_plan',
    'demolition_plan', 'hoist_check', 'power_line_approval', 'machine_daily'));
CREATE INDEX site_checks_item_idx ON public.site_checks (item_id);

CREATE INDEX site_checks_latest_idx ON public.site_checks (site_id, item_id, check_type, performed_at DESC, created_at DESC);

-- The latest check of every type, per site or item: what the status screens read.
CREATE VIEW public.site_checks_latest WITH (security_invoker = true) AS
  SELECT DISTINCT ON (site_id, item_id, check_type) *
  FROM public.site_checks ORDER BY site_id, item_id, check_type, performed_at DESC, created_at DESC;
REVOKE ALL ON public.site_checks_latest FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.site_checks_latest TO service_role;

INSERT INTO public.site_items (company_id, site_id, kind, name)
  SELECT company_id, id, 'electrical_board', 'לוח חשמל ראשי' FROM public.sites;

DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.safedoc_health_check()'::regprocedure);
  d := replace(d, $q$('equipment_moves', 'target_before')) req(t, c)$q$,
                  $q$('equipment_moves', 'target_before'), ('worker_info_summaries', 'occupations'), ('site_items', 'reapprove_at'), ('site_checks', 'item_id'), ('site_checks_latest', 'item_id')) req(t, c)$q$);
  d := replace(d, $q$'sites', 'site_checks', 'occupational_health_exams']) x$q$,
                  $q$'sites', 'site_checks', 'occupational_health_exams', 'worker_info_summaries', 'site_items']) x$q$);
  IF position('reapprove_at' IN d) = 0 OR position($q$'worker_info_summaries', 'site_items'$q$ IN d) = 0 THEN
    RAISE EXCEPTION 'safedoc_health_check patch did not apply';
  END IF;
  EXECUTE d;
END $$;

NOTIFY pgrst, 'reload schema';
