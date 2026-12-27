-- 2026-12-27 (owner request): one driving licence per worker, kept in professional_licenses only.
-- Every changed or removed row is first copied to worker_license_dedup_backup (service role only). Files stay in Storage.
CREATE TABLE public.worker_license_dedup_backup (
  source_table text NOT NULL, row_id uuid NOT NULL, row_data jsonb NOT NULL,
  backed_up_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (source_table, row_id)
);
ALTER TABLE public.worker_license_dedup_backup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.worker_license_dedup_backup FROM PUBLIC, anon, authenticated;

DO $$
DECLARE n int;
BEGIN
  -- The manager copy goes only when the professional one has a file and is valid for at least as long
  INSERT INTO public.worker_license_dedup_backup (source_table, row_id, row_data)
    SELECT 'manager_licenses', m.id, to_jsonb(m) FROM public.manager_licenses m
    WHERE m.license_type ~ '^רי?שיון נהיגה' AND EXISTS (
      SELECT 1 FROM public.professional_licenses p WHERE p.worker_id = m.worker_id AND p.license_type ~ '^רי?שיון נהיגה'
        AND p.file_url IS NOT NULL AND p.expiry_date >= m.expiry_date);
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'expected 1 duplicate, found %', n; END IF;
  DELETE FROM public.manager_licenses m USING public.worker_license_dedup_backup b
    WHERE b.source_table = 'manager_licenses' AND b.row_id = m.id;
  IF EXISTS (SELECT 1 FROM public.manager_licenses WHERE license_type ~ '^רי?שיון נהיגה') THEN RAISE EXCEPTION 'driving licences left in manager_licenses'; END IF;

  -- An English label from an old import, shown to users as is
  INSERT INTO public.worker_license_dedup_backup (source_table, row_id, row_data)
    SELECT 'professional_licenses', p.id, to_jsonb(p) FROM public.professional_licenses p WHERE p.license_type = 'driver';
  UPDATE public.professional_licenses SET license_type = 'רישיון נהיגה' WHERE license_type = 'driver';
END $$;

-- Same rule as isDrivingLicense() in lib/workers/driving-license.ts
CREATE UNIQUE INDEX professional_licenses_one_driving_idx ON public.professional_licenses (worker_id)
  WHERE license_type = 'driver' OR license_type ~ '^רי?שיון נהיגה';
