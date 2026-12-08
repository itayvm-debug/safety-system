-- Expect: every row ok = true (including 'required tables' and 'safety_briefings.instructor_id').
SELECT * FROM public.safedoc_health_check();
SELECT relrowsecurity FROM pg_class WHERE oid = 'public.briefing_instructors'::regclass;  -- expect true
