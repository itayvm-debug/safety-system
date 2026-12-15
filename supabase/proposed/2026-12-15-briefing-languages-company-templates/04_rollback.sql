update companies
set settings = jsonb_set(settings, '{briefingTemplates}', (settings->'briefingTemplates') - 'sinhala' - 'nepali')
where id = '00000000-0000-0000-0000-000000000001';
