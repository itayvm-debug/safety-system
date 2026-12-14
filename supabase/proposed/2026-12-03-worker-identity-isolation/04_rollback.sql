-- Rollback of 02_apply.sql: the global indexes back, the per-company ones dropped.
-- safedoc_health_check() is deliberately NOT touched: migrations from 2026-12-08 added checks to it,
-- and restoring the 2026-12-03 version would drop them. After this rollback its row
-- 'worker identity unique per company' reports false and alerts by mail - that is correct.
--
-- Re-creating the global indexes FAILS (23505) once a national_id / passport_number exists in two
-- companies, which the business rule allows. The transaction then aborts as a whole and the applied
-- state stays. Check first (expect 0 and 0); if not, stop and ask the owner:
--   cross_company_* columns of 03_verify.sql.
BEGIN;

CREATE UNIQUE INDEX workers_national_id_unique
  ON public.workers USING btree (national_id) WHERE (national_id IS NOT NULL);
CREATE UNIQUE INDEX workers_passport_number_unique
  ON public.workers USING btree (passport_number) WHERE (passport_number IS NOT NULL);

DROP INDEX IF EXISTS public.workers_company_national_id_unique;
DROP INDEX IF EXISTS public.workers_company_passport_number_unique;

COMMIT;
