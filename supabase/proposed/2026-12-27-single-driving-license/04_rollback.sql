-- Roll the APP back first. Puts back the removed row and the old labels.
DROP INDEX public.professional_licenses_one_driving_idx;
INSERT INTO public.manager_licenses
  SELECT (jsonb_populate_record(NULL::public.manager_licenses, row_data)).* FROM public.worker_license_dedup_backup WHERE source_table = 'manager_licenses'
  ON CONFLICT (id) DO NOTHING;
UPDATE public.professional_licenses p SET license_type = b.row_data->>'license_type'
  FROM public.worker_license_dedup_backup b
  WHERE b.source_table = 'professional_licenses' AND b.row_id = p.id AND p.license_type = 'רישיון נהיגה';
-- Keep worker_license_dedup_backup until the result was checked.
