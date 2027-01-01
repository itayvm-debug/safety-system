-- Run AFTER the deployment. Moves the expiry dates written in workers.notes into documents (no file).
-- RUN in Production 2027-01-01: 30 workers (26 active), all dates equal to the notes.
-- The notes are first copied to worker_shabak_notes_backup (service role only).
CREATE TABLE public.worker_shabak_notes_backup (
  worker_id uuid PRIMARY KEY, notes text NOT NULL, backed_up_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.worker_shabak_notes_backup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.worker_shabak_notes_backup FROM PUBLIC, anon, authenticated;

DO $$
DECLARE n int; m int;
BEGIN
  -- Only notes that hold nothing else
  INSERT INTO public.worker_shabak_notes_backup (worker_id, notes)
    SELECT id, notes FROM public.workers
    WHERE notes ~ '^\s*אישור שב"כ \(תוקף: \d{4}-\d{2}-\d{2}\)( - מסמך בתיקייה מקומית)?\s*$';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF EXISTS (SELECT 1 FROM public.workers w WHERE w.notes ~ 'שב.{0,3}כ' AND NOT EXISTS
    (SELECT 1 FROM public.worker_shabak_notes_backup b WHERE b.worker_id = w.id)) THEN RAISE EXCEPTION 'a note in another format'; END IF;

  INSERT INTO public.documents (company_id, worker_id, doc_type, file_url, expiry_date, is_required)
    SELECT w.company_id, w.id, 'shabak_permit', NULL, substring(b.notes FROM '\d{4}-\d{2}-\d{2}')::date, true
    FROM public.worker_shabak_notes_backup b JOIN public.workers w ON w.id = b.worker_id;
  GET DIAGNOSTICS m = ROW_COUNT;
  IF m <> n THEN RAISE EXCEPTION 'copied % of %', m, n; END IF;

  UPDATE public.workers w
    SET notes = CASE WHEN b.notes LIKE '%מסמך בתיקייה מקומית%' THEN 'אישור שב"כ: המסמך בתיקייה מקומית' END
    FROM public.worker_shabak_notes_backup b WHERE b.worker_id = w.id;
END $$;
