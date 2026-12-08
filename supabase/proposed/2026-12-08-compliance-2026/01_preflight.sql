-- 2026-12-08 compliance 2026 — read-only preflight. Expect: none of the new objects exist yet.
SELECT to_regclass('public.foreign_worker_trainings') AS fwt,
       to_regclass('public.sites') AS sites,
       to_regclass('public.site_checks') AS site_checks;
SELECT table_name, column_name FROM information_schema.columns
WHERE table_schema = 'public' AND (table_name, column_name) IN (
  ('companies','foreign_training_exempt'), ('companies','foreign_training_exempt_reason'),
  ('workers','first_entry_date'), ('workers','citizenship'),
  ('heavy_equipment','inspection_class'), ('lifting_equipment','inspection_class'));
-- Baseline counts (must be unchanged by 02_apply.sql)
SELECT (SELECT count(*) FROM workers) workers, (SELECT count(*) FROM heavy_equipment) heavy,
       (SELECT count(*) FROM lifting_equipment) lifting, (SELECT count(*) FROM companies) companies;
SELECT * FROM public.safedoc_health_check();
