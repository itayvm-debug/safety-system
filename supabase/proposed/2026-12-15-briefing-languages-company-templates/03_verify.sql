select settings->'briefingTemplates'->>'sinhala' as sinhala, settings->'briefingTemplates'->>'nepali' as nepali,
       jsonb_object_length(settings->'briefingTemplates') as languages
from companies where id = '00000000-0000-0000-0000-000000000001';
