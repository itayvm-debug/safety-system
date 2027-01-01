-- NOT RUN. Waits for the owner's approval.
-- Fills workers.citizenship where it is empty, by the format of the passport number only (never by name):
--   AC/AD + 7 digits = תאילנד;  Q/R/S + 6 digits or S/U + 7 digits = ירדן.
-- Everyone else stays empty and is decided one by one. No other column changes.
-- Preflight (read only):
--   select case when passport_number ~ '^A[CD][0-9]{7}$' then 'תאילנד' when passport_number ~ '^([QRS][0-9]{6}|[SU][0-9]{7})$' then 'ירדן' end, count(*)
--   from workers where company_id = '00000000-0000-0000-0000-000000000001' and is_foreign_worker and not is_archived and citizenship is null group by 1;
-- Save the returned ids: the rollback is  update workers set citizenship = null where id in (<those ids>);
update public.workers
set citizenship = case when passport_number ~ '^A[CD][0-9]{7}$' then 'תאילנד' else 'ירדן' end
where company_id = '00000000-0000-0000-0000-000000000001'
  and is_foreign_worker and not is_archived and citizenship is null
  and passport_number ~ '^(A[CD][0-9]{7}|[QRS][0-9]{6}|[SU][0-9]{7})$'
returning id, citizenship;
