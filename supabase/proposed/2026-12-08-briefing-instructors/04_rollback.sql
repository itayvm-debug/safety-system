-- Rollback (only while no briefing references an instructor — otherwise export them first:
--   SELECT * FROM public.briefing_instructors;  SELECT id, instructor_id FROM public.safety_briefings WHERE instructor_id IS NOT NULL;)
-- Then restore safedoc_health_check from supabase/proposed/2026-12-03-worker-identity-isolation (live version before this change).
BEGIN;
DROP INDEX IF EXISTS public.safety_briefings_instructor_idx;
ALTER TABLE public.safety_briefings DROP COLUMN IF EXISTS instructor_id;
DROP TABLE IF EXISTS public.briefing_instructors;
COMMIT;
