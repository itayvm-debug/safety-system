select settings->'briefingTemplates'->>'sinhala' as sinhala, settings->'briefingTemplates'->>'nepali' as nepali,
       (select count(*) from jsonb_object_keys(settings->'briefingTemplates')) as languages
from companies where id = '00000000-0000-0000-0000-000000000001';
