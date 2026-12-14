-- 2026-12-03 worker identity isolation — preflight. READ ONLY.
-- Same checks as supabase/preview_worker_identity_isolation.sql, in one result.
-- Expect (run 2026-12-03): the two global indexes present, intra_nid / intra_pass absent (0 rows),
-- empty_strings 0, null_company 0, totals "132 workers, 46 nid, 81 passport".
-- intra_* rows would make 02_apply.sql abort (its guard raises) — resolve them first.
SELECT 'index' AS k, indexname || ' :: ' || indexdef AS v FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'workers'
UNION ALL
SELECT 'intra_nid', company_id || ' / count ' || count(*) FROM public.workers WHERE national_id IS NOT NULL GROUP BY company_id, national_id HAVING count(*) > 1
UNION ALL
SELECT 'intra_pass', company_id || ' / count ' || count(*) FROM public.workers WHERE passport_number IS NOT NULL GROUP BY company_id, passport_number HAVING count(*) > 1
UNION ALL
SELECT 'cross_nid', count(*)::text FROM (SELECT national_id FROM public.workers WHERE national_id IS NOT NULL GROUP BY national_id HAVING count(DISTINCT company_id) > 1) t
UNION ALL
SELECT 'empty_strings', count(*)::text FROM public.workers
WHERE national_id = '' OR passport_number = '' OR national_id <> btrim(national_id) OR passport_number <> btrim(passport_number)
UNION ALL
SELECT 'null_company', count(*)::text FROM public.workers WHERE company_id IS NULL
UNION ALL
SELECT 'totals', (SELECT count(*) FROM public.workers) || ' workers, '
  || (SELECT count(*) FROM public.workers WHERE national_id IS NOT NULL) || ' nid, '
  || (SELECT count(*) FROM public.workers WHERE passport_number IS NOT NULL) || ' passport';
