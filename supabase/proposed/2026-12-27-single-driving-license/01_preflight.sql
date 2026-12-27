-- Read only. Expected 2026-12-27: manager_driving 1, manager_driving_without_professional 0, driver_label 13, workers_with_two 0, manager_newer 0.
WITH p AS (SELECT * FROM public.professional_licenses WHERE license_type = 'driver' OR license_type ~ '^רי?שיון נהיגה'),
     m AS (SELECT * FROM public.manager_licenses WHERE license_type ~ '^רי?שיון נהיגה')
SELECT (SELECT count(*) FROM m) manager_driving,
  (SELECT count(*) FROM m WHERE NOT EXISTS (SELECT 1 FROM p WHERE p.worker_id = m.worker_id)) manager_driving_without_professional,
  (SELECT count(*) FROM p WHERE license_type = 'driver') driver_label,
  (SELECT count(*) FROM (SELECT worker_id FROM p GROUP BY 1 HAVING count(*) > 1) x) workers_with_two,
  (SELECT count(*) FROM m JOIN p USING (worker_id) WHERE m.expiry_date > p.expiry_date OR p.file_url IS NULL) manager_newer;
