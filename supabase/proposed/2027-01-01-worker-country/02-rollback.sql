-- Every row filled by 01 was empty before. Keeps any value the owner changed since.
update public.workers set citizenship = null
where company_id = '00000000-0000-0000-0000-000000000001' and is_foreign_worker
  and ((citizenship = 'תאילנד' and passport_number ~ '^A[CD][0-9]{7}$')
    or (citizenship = 'ירדן' and passport_number ~ '^([QRS][0-9]{6}|[SU][0-9]{7})$'))
returning id;
