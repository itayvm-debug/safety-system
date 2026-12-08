-- Rollback of 2026-12-08 compliance 2026. Drops ONLY the objects 02_apply.sql created.
-- Data entered into the new tables/columns is lost: export it first if any exists.
BEGIN;
DROP TABLE IF EXISTS public.site_checks;
DROP TABLE IF EXISTS public.sites;
DROP TABLE IF EXISTS public.foreign_worker_trainings;
ALTER TABLE public.lifting_equipment DROP COLUMN IF EXISTS inspection_class;
ALTER TABLE public.heavy_equipment DROP COLUMN IF EXISTS inspection_class;
ALTER TABLE public.workers DROP COLUMN IF EXISTS citizenship;
ALTER TABLE public.workers DROP COLUMN IF EXISTS first_entry_date;
ALTER TABLE public.companies DROP COLUMN IF EXISTS foreign_training_exempt_reason;
ALTER TABLE public.companies DROP COLUMN IF EXISTS foreign_training_exempt;
-- Then restore safedoc_health_check() from supabase/proposed/2026-12-08-briefing-instructors/02_apply.sql.
COMMIT;
