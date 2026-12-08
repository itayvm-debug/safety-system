-- Owner decision 2026-12-08: Eilat is temporarily exempt from the 3א foreign-worker training (no recognized
-- training institution in the city). One row: the Eilat company. Backup: the flag was false (column is new).
-- Rollback: UPDATE public.companies SET foreign_training_exempt = false, foreign_training_exempt_reason = NULL
--           WHERE id = '00000000-0000-0000-0000-000000000001';
UPDATE public.companies
SET foreign_training_exempt = true,
    foreign_training_exempt_reason = 'אילת — אין עדיין מוסד הדרכה מוכר בעיר; חריגה זמנית'
WHERE id = '00000000-0000-0000-0000-000000000001' AND address LIKE '%אילת%';
