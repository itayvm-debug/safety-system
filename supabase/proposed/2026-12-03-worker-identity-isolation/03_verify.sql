-- 2026-12-03 worker identity isolation — VERIFY. READ ONLY. Copy of supabase/verify_worker_identity_isolation.sql.
-- Expect after 02_apply.sql: APPLIED, 1, 1, 0, 0, health_check_ok true.


WITH
idx AS (
  SELECT
    count(*) FILTER (WHERE c.relname = 'workers_company_national_id_unique'
                       AND ix.indisunique AND ix.indisvalid AND ix.indnatts = 2) AS company_national_id_idx,
    count(*) FILTER (WHERE c.relname = 'workers_company_passport_number_unique'
                       AND ix.indisunique AND ix.indisvalid AND ix.indnatts = 2) AS company_passport_idx,
    count(*) FILTER (WHERE c.relname IN ('workers_national_id_unique', 'workers_passport_number_unique')) AS global_idx
  FROM pg_index ix
  JOIN pg_class c ON c.oid = ix.indexrelid
  WHERE ix.indrelid = 'public.workers'::regclass
),
intra AS (
  SELECT
    (SELECT count(*) FROM (SELECT 1 FROM public.workers WHERE national_id IS NOT NULL
                           GROUP BY company_id, national_id HAVING count(*) > 1) t)
  + (SELECT count(*) FROM (SELECT 1 FROM public.workers WHERE passport_number IS NOT NULL
                           GROUP BY company_id, passport_number HAVING count(*) > 1) t) AS dups
),
cross_company AS (
  SELECT
    (SELECT count(*) FROM (SELECT 1 FROM public.workers WHERE national_id IS NOT NULL
                           GROUP BY national_id HAVING count(DISTINCT company_id) > 1) t) AS national_id_values,
    (SELECT count(*) FROM (SELECT 1 FROM public.workers WHERE passport_number IS NOT NULL
                           GROUP BY passport_number HAVING count(DISTINCT company_id) > 1) t) AS passport_values
)
SELECT
  CASE
    WHEN i.company_national_id_idx = 1 AND i.company_passport_idx = 1 AND i.global_idx = 0 THEN 'APPLIED'
    WHEN i.company_national_id_idx = 0 AND i.company_passport_idx = 0 AND i.global_idx = 2 THEN 'NOT APPLIED'
    ELSE 'PARTIAL'
  END                       AS migration_state,
  i.company_national_id_idx,
  i.company_passport_idx,
  i.global_idx              AS global_indexes_left,
  d.dups                    AS intra_company_dups,
  x.national_id_values      AS cross_company_national_id_values,
  x.passport_values         AS cross_company_passport_values,
  (SELECT ok FROM public.safedoc_health_check() WHERE check_name = 'worker identity unique per company') AS health_check_ok
FROM idx i, intra d, cross_company x;
