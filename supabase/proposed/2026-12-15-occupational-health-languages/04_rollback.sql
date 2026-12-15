-- Rollback of 02_apply. Refuses to drop the exams table when it holds rows (medical records):
-- export them first. A briefing saved in sinhala / nepali blocks restoring the 5-language CHECK — on purpose.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.occupational_health_exams) THEN
    RAISE EXCEPTION 'occupational_health_exams has rows — export them before rolling back';
  END IF;
END $$;

DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.safedoc_health_check()'::regprocedure);
  d := replace(d, $q$, 'occupational_health_exams']$q$, $q$]$q$);
  d := replace(d, $q$, ('workers', 'noise_exposed')) req(t, c)$q$, $q$) req(t, c)$q$);
  d := regexp_replace(d, E'\n\n  SELECT pg_get_constraintdef\\(oid\\) INTO v FROM pg_constraint WHERE conname = ''safety_briefings_language_check'';.*?RETURN NEXT;\n', E'\n', 's');
  EXECUTE d;
END $$;

ALTER TABLE public.safety_briefings DROP CONSTRAINT safety_briefings_language_check;
ALTER TABLE public.safety_briefings ADD CONSTRAINT safety_briefings_language_check
  CHECK (language IN ('hebrew', 'arabic', 'english', 'russian', 'thai'));

DROP TABLE public.occupational_health_exams;
ALTER TABLE public.workers DROP COLUMN noise_exposed;
COMMIT;
