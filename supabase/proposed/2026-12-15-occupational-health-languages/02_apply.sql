-- 2026-12-15 — occupational health check (owner decision) + two briefing languages.
--  1. workers.noise_exposed: NULL = decided by the profession list (lib/compliance/occupational-health.ts),
--     true / false = set by hand on the worker card.
--  2. occupational_health_exams: occupational physician exam (date + fitness certificate). History is kept
--     (noise-exposure medical results are kept for years — never overwritten, never auto-deleted).
--  3. safety_briefings.language: + 'sinhala' (Sri Lanka), 'nepali'.
--  4. safedoc_health_check(): requires the new table, column and languages.
-- Additive only: no existing row changes.
BEGIN;

ALTER TABLE public.workers ADD COLUMN noise_exposed boolean;

CREATE TABLE public.occupational_health_exams (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  uuid NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  worker_id   uuid NOT NULL REFERENCES public.workers(id) ON DELETE RESTRICT,
  exam_date   date NOT NULL,
  file_url    text NOT NULL,
  notes       text CHECK (notes IS NULL OR length(notes) <= 500),
  created_by  uuid,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX occupational_health_exams_worker_idx ON public.occupational_health_exams (worker_id);
CREATE INDEX occupational_health_exams_company_idx ON public.occupational_health_exams (company_id);
ALTER TABLE public.occupational_health_exams ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.occupational_health_exams FROM anon, authenticated;

ALTER TABLE public.safety_briefings DROP CONSTRAINT safety_briefings_language_check;
ALTER TABLE public.safety_briefings ADD CONSTRAINT safety_briefings_language_check
  CHECK (language IN ('hebrew', 'arabic', 'english', 'russian', 'thai', 'sinhala', 'nepali'));

DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.safedoc_health_check()'::regprocedure);
  d := replace(d, $q$'sites', 'site_checks']$q$, $q$'sites', 'site_checks', 'occupational_health_exams']$q$);
  d := replace(d, $q$('lifting_equipment', 'inspection_class')) req(t, c)$q$,
                  $q$('lifting_equipment', 'inspection_class'), ('workers', 'noise_exposed')) req(t, c)$q$);
  d := replace(d, E'RETURN NEXT;\nEND;\n',
    E'RETURN NEXT;\n\n  SELECT pg_get_constraintdef(oid) INTO v FROM pg_constraint WHERE conname = ''safety_briefings_language_check'';\n'
    || E'  check_name := ''briefing languages''; ok := coalesce(v LIKE ''%sinhala%'' AND v LIKE ''%nepali%'', false);\n'
    || E'  detail := CASE WHEN ok THEN ''7 languages'' ELSE ''sinhala/nepali missing'' END; RETURN NEXT;\nEND;\n');
  IF position('occupational_health_exams' IN d) = 0 OR position('noise_exposed' IN d) = 0
     OR position('briefing languages' IN d) = 0 THEN
    RAISE EXCEPTION 'safedoc_health_check patch did not apply';
  END IF;
  EXECUTE d;
END $$;

COMMIT;
