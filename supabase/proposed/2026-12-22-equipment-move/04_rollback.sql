-- Rollback of 02_apply. Deploy the previous app version first. Refuses once something was moved.
-- To undo one move: move the record back in the app; for a merge, equipment_moves.target_before holds the target as it was.
BEGIN;
DO $$
DECLARE d text;
BEGIN
  IF EXISTS (SELECT 1 FROM public.equipment_moves) THEN RAISE EXCEPTION 'records were already moved — move them back first'; END IF;
  d := pg_get_functiondef('public.safedoc_health_check()'::regprocedure);
  d := replace(d, $q$, ('vehicles', 'moved_to_id'), ('heavy_equipment', 'moved_to_id'), ('equipment_moves', 'target_before')) req(t, c)$q$, $q$) req(t, c)$q$);
  EXECUTE d;
END $$;
DROP FUNCTION public.move_equipment(uuid, uuid, text, text, text, text, uuid, text);
DROP TABLE public.equipment_moves;
ALTER TABLE public.vehicles DROP COLUMN moved_to_id;
ALTER TABLE public.heavy_equipment DROP COLUMN moved_to_id;
COMMIT;
