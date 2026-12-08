-- Expect: every check ok; counts equal to 01_preflight; only the Eilat company exempt.
SELECT * FROM public.safedoc_health_check();
SELECT (SELECT count(*) FROM workers) workers, (SELECT count(*) FROM heavy_equipment) heavy,
       (SELECT count(*) FROM lifting_equipment) lifting, (SELECT count(*) FROM companies) companies;
SELECT id, name, foreign_training_exempt, foreign_training_exempt_reason FROM companies ORDER BY created_at;
SELECT c.relname, c.relrowsecurity FROM pg_class c
WHERE c.relnamespace = 'public'::regnamespace AND c.relname IN ('foreign_worker_trainings', 'sites', 'site_checks');
