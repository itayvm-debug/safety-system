-- Applied 2026-12-09. Guarded: only if the record still points to the old file.
begin;
with upd as (
  update briefing_instructors set declaration_pdf_url = 'briefings/1796792237832-04f56ae3459d1a50596411200a41783f.pdf'
  where id = 'd06a565a-664f-4060-a8b8-83c6c1272575'
    and company_id = '00000000-0000-0000-0000-000000000001'
    and declaration_pdf_url = 'briefings/1796791366933-e8587e02934a4e790f97fa31c3817d02.pdf'
  returning id
)
insert into audit_logs (action, entity_type, entity_id, metadata)
select 'briefing_instructor.declaration_relayout', 'briefing_instructor', id,
  jsonb_build_object('reason', 'החלטת בעלים 2026-12-09: אותה הצהרה חתומה בעמוד אחד (חיבור שני העמודים המקוריים, אותם פיקסלים); הקובץ הישן נשמר',
                     'old_path', 'briefings/1796791366933-e8587e02934a4e790f97fa31c3817d02.pdf',
                     'new_path', 'briefings/1796792237832-04f56ae3459d1a50596411200a41783f.pdf')
from upd;
commit;
