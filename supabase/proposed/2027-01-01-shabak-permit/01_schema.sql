-- 2027-01-01 (owner decision): אישור שב"כ becomes a worker document. Additive; run BEFORE the deployment.
-- RUN in Production 2027-01-01.
ALTER TABLE public.documents DROP CONSTRAINT documents_doc_type_check;
ALTER TABLE public.documents ADD CONSTRAINT documents_doc_type_check
  CHECK (doc_type = ANY (ARRAY['id_document', 'height_permit', 'work_visa', 'shabak_permit']));

-- Daily health check: the code depends on the new type.
DO $do$
DECLARE def text := pg_get_functiondef('public.safedoc_health_check()'::regprocedure);
  tail text := E'RETURN NEXT;\nEND;\n$function$';
BEGIN
  IF position('worker document types' IN def) > 0 THEN RETURN; END IF;
  IF position(tail IN def) = 0 THEN RAISE EXCEPTION 'unexpected health check body'; END IF;
  EXECUTE replace(def, tail, $add$RETURN NEXT;

  SELECT pg_get_constraintdef(oid) INTO v FROM pg_constraint WHERE conname = 'documents_doc_type_check';
  check_name := 'worker document types'; ok := coalesce(v LIKE '%shabak_permit%', false);
  detail := CASE WHEN ok THEN 'shabak_permit allowed' ELSE 'shabak_permit missing' END; RETURN NEXT;
END;
$function$$add$);
END $do$;
