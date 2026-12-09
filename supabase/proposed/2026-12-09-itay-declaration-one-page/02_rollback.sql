-- Point the record back to the original two-page file (still in storage).
begin;
update briefing_instructors set declaration_pdf_url = 'briefings/1796791366933-e8587e02934a4e790f97fa31c3817d02.pdf'
where id = 'd06a565a-664f-4060-a8b8-83c6c1272575'
  and declaration_pdf_url = 'briefings/1796792237832-04f56ae3459d1a50596411200a41783f.pdf';
insert into audit_logs (action, entity_type, entity_id, metadata)
values ('briefing_instructor.declaration_relayout_rollback', 'briefing_instructor', 'd06a565a-664f-4060-a8b8-83c6c1272575',
        jsonb_build_object('reason', 'rollback of 2026-12-09-itay-declaration-one-page'));
commit;
