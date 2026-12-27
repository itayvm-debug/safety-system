-- Read only. Expected: 0, 0, 14, 1, 0, 0.
SELECT (SELECT count(*) FROM public.manager_licenses WHERE license_type ~ '^רי?שיון נהיגה') manager_driving,
  (SELECT count(*) FROM public.professional_licenses WHERE license_type = 'driver') driver_label,
  (SELECT count(*) FROM public.worker_license_dedup_backup) backed_up,
  (SELECT count(*) FROM pg_indexes WHERE indexname = 'professional_licenses_one_driving_idx') idx,
  (SELECT count(*) FROM information_schema.role_table_grants WHERE table_name = 'worker_license_dedup_backup' AND grantee IN ('anon','authenticated','PUBLIC')) client_grants,
  (SELECT count(*) FROM public.safedoc_health_check() WHERE NOT ok) health_bad;
