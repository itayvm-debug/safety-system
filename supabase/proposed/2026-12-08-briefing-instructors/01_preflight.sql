-- 2026-12-08 briefing instructors — read-only preflight. Expect: table absent, column absent.
SELECT to_regclass('public.briefing_instructors') AS instructors_table;          -- expect NULL
SELECT count(*) AS instructor_id_column FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name = 'safety_briefings' AND column_name = 'instructor_id'; -- expect 0
SELECT count(*) AS briefings FROM public.safety_briefings;                       -- unchanged by the migration
