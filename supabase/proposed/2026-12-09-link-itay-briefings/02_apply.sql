begin;
with upd as (
  update safety_briefings b set instructor_id = 'd06a565a-664f-4060-a8b8-83c6c1272575'
  from workers w
  where w.id = b.worker_id
    and w.company_id = '00000000-0000-0000-0000-000000000001'
    and b.id in ('ead24dbc-1cf3-4f3d-8120-6ac28449de37','27b80e57-d300-4519-810e-2c17c18162e9','e2918530-8270-49ec-8aa3-c29efd5f1697','a2dab0b7-be13-4837-b39e-356716a79cec','a7b2d3c4-c8e4-4291-b38d-ae14e8af75d5','32bc783d-d1ac-4f17-812b-f6256a679658','e43089fa-044e-4dfe-b9c0-3df1d5575d5f','e3fc0d2f-6057-4545-afc4-676525d2cbb9','56fed09c-084f-4bd3-bd4f-271e1a0d7723','b954dd00-29a9-462f-b3dc-685b476f4b8a','df57e6e6-60ce-43ad-aa62-f04eb20b7e40','da88036d-670b-439b-9721-c79e2788ebe5','d57b62e1-07be-4147-9ff4-17639317df55','65295b9a-ff30-4d07-b139-b15ded0283e7','a8cfe29e-cc12-4493-9046-734d9c138905','c2bdd433-306f-4e13-af13-4ef09226e196','c9d2aab2-076e-49bc-8962-37518554f160','5371dca3-a66e-4c4e-a26f-d5f458b94c23','4c5622c1-d901-4486-90b1-ac36e794c15a')
    and b.instructor_id is null
    and btrim(b.conducted_by) in ('איתי', 'איתי ולדמן')
    and b.briefed_at >= '2026-10-16'
  returning b.id
)
insert into audit_logs (user_id, user_email, action, entity_type, entity_id, metadata)
select null, null, 'briefing.instructor_backfill', 'briefing_instructor', 'd06a565a-664f-4060-a8b8-83c6c1272575',
  jsonb_build_object('reason', 'החלטת בעלים 2026-12-09: קישור בדיעבד של תדריכים שנרשמו בטקסט חופשי איתי/איתי ולדמן',
                     'company_id', '00000000-0000-0000-0000-000000000001',
                     'count', count(*), 'briefing_ids', jsonb_agg(id))
from upd;
commit;
