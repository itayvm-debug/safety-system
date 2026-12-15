-- Expect: table + column present, 7 languages, the same counts as 01_preflight, no health failures.
SELECT to_regclass('public.occupational_health_exams') AS exams_table,
       (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.occupational_health_exams'::regclass) AS rls,
       has_table_privilege('authenticated', 'public.occupational_health_exams', 'SELECT') AS client_select,
       (SELECT count(*) FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'workers' AND column_name = 'noise_exposed') AS noise_col,
       (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'safety_briefings_language_check') AS language_check,
       (SELECT count(*) FROM public.safety_briefings) AS briefings,
       (SELECT count(*) FROM public.workers) AS workers;
SELECT * FROM public.safedoc_health_check();
