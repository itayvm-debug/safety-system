update companies
set settings = jsonb_set(settings, '{briefingTemplates}',
  (settings->'briefingTemplates') || jsonb_build_object(
    'sinhala', '/briefing-templates/overrides/natan-valdman/sinhala.pdf',
    'nepali',  '/briefing-templates/overrides/natan-valdman/nepali.pdf'))
where id = '00000000-0000-0000-0000-000000000001'
  and settings ? 'briefingTemplates';
