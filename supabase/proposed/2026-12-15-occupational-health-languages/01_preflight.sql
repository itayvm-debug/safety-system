-- Read-only. Expect: no occupational_health_exams table, no workers.noise_exposed,
-- the language CHECK still the 5 original languages, and the counts to compare after 02_apply.
SELECT to_regclass('public.occupational_health_exams') AS exams_table,
       (SELECT count(*) FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'workers' AND column_name = 'noise_exposed') AS noise_col,
       (SELECT pg_get_constraintdef(oid) FROM pg_constraint
         WHERE conname = 'safety_briefings_language_check') AS language_check,
       (SELECT count(*) FROM public.safety_briefings) AS briefings,
       (SELECT count(*) FROM public.workers) AS workers,
       (SELECT count(*) FROM public.safedoc_health_check() WHERE NOT ok) AS health_failures;
