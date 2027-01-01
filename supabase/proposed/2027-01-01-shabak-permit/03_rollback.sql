-- Data: puts the notes back (only where nobody changed them since) and removes permits that still have no file.
UPDATE public.workers w SET notes = b.notes FROM public.worker_shabak_notes_backup b
  WHERE b.worker_id = w.id AND (w.notes IS NULL OR w.notes = 'אישור שב"כ: המסמך בתיקייה מקומית');
DELETE FROM public.documents d USING public.worker_shabak_notes_backup b
  WHERE d.worker_id = b.worker_id AND d.doc_type = 'shabak_permit' AND d.file_url IS NULL;
-- Schema: the wider constraint is harmless. To restore it, no shabak_permit row may remain.
