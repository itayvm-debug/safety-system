/**
 * תמצית מידע לעובד (תקנה 7 לתקנות מסירת מידע והדרכת עובדים) — הקטלוג: לכל עיסוק, ציוד מגן ופרקי
 * התדריך הכללי שנוגעים לו. הטקסטים עצמם ב-7 שפות בקובצי ה-JSON שבתיקייה הזו (מפתחות זהים, נבדק
 * ב-lib/briefings/__tests__/info-summary.test.ts); הפרקים הנוספים נלקחים מתוכן התדריך הכללי
 * (scripts/briefing-docs/content) — מקור אחד לשני המסמכים.
 *
 * הקודים נשמרים ב-worker_info_summaries.occupations — לא לשנות קוד קיים.
 */
export interface Occupation {
  code: string;
  label: string;
  topics: readonly string[];
  ppe: readonly string[];
  /** Pictures (public/info-summary/<id>-bad|-good.png), one pair per risk row, in the order of the rows. */
  scenes: readonly string[];
  /** "Before you start" list. */
  checks: readonly string[];
}

/** Worn in every job on a construction site. */
export const BASE_PPE = ['helmet', 'shoes', 'vest'] as const;

export const OCCUPATIONS: readonly Occupation[] = [
  { code: 'labourer', label: 'פועל בניין כללי', topics: ['waste', 'hygiene', 'plant', 'height'], ppe: ['gloves', 'eyes', 'dust_mask'],
    scenes: ['nails', 'hole_cover', 'block_lift', 'load_over'], checks: ['brief', 'ppe', 'tidy', 'edges'] },
  { code: 'formwork', label: 'טפסן', topics: ['formwork', 'height', 'tools', 'lifting'], ppe: ['gloves', 'eyes', 'ears', 'harness'],
    scenes: ['fw_collapse', 'edge_fall', 'fw_strip', 'panel_wind'], checks: ['plan', 'support', 'edges', 'harness'] },
  { code: 'rebar', label: 'ברזלן', topics: ['formwork', 'lifting', 'height'], ppe: ['gloves', 'eyes', 'harness'],
    scenes: ['rebar_caps', 'rebar_load', 'bender', 'rod_power'], checks: ['edges', 'lifting_gear', 'tool', 'tidy'] },
  { code: 'concrete', label: 'עובד בטון ויציקות', topics: ['formwork', 'height', 'electric', 'plant'], ppe: ['boots', 'gloves', 'eyes', 'harness'],
    scenes: ['pump_hose', 'concrete_burn', 'fw_pour', 'vibrator'], checks: ['permit', 'support', 'water_eye', 'cable'] },
  { code: 'scaffolder', label: 'בונה פיגומים', topics: ['height', 'lifting', 'electric'], ppe: ['harness', 'gloves'],
    scenes: ['sc_harness', 'sc_anchor', 'sc_drop', 'rod_power'], checks: ['plan', 'ground', 'harness', 'below'] },
  { code: 'mason', label: 'בנאי בלוקים', topics: ['height', 'dust', 'hygiene', 'tools'], ppe: ['gloves', 'eyes', 'dust_mask', 'ears'],
    scenes: ['wall_collapse', 'bucket_stand', 'block_lift', 'cut_wet'], checks: ['scaffold', 'edges', 'dust', 'tidy'] },
  { code: 'plasterer', label: 'טייח', topics: ['height', 'hazmat', 'electric'], ppe: ['eyes', 'gloves', 'dust_mask'],
    scenes: ['eye_splash', 'sc_mobile', 'plaster_pump', 'overhead'], checks: ['scaffold', 'water_eye', 'tool', 'tidy'] },
  { code: 'tiler', label: 'רצף', topics: ['dust', 'tools', 'noise', 'height'], ppe: ['knees', 'eyes', 'ears', 'dust_mask', 'gloves'],
    scenes: ['cut_wet', 'disc_guard', 'knees', 'edge_fall'], checks: ['tool', 'cable', 'dust', 'edges'] },
  { code: 'painter', label: 'צבע', topics: ['hazmat', 'height'], ppe: ['chem_mask', 'eyes', 'gloves', 'dust_mask'],
    scenes: ['paint_fumes', 'paint_fire', 'ladder_lean', 'spray_gun'], checks: ['hazmat', 'fire', 'scaffold', 'ppe'] },
  { code: 'drywall', label: 'גבסן ותקרות אקוסטיות', topics: ['height', 'tools', 'dust', 'electric'], ppe: ['gloves', 'eyes', 'dust_mask', 'ears'],
    scenes: ['board_two', 'bucket_stand', 'knife_cut', 'hidden_cable'], checks: ['scaffold', 'utilities', 'tool', 'tidy'] },
  { code: 'carpenter', label: 'נגר', topics: ['tools', 'noise', 'electric', 'height'], ppe: ['eyes', 'ears', 'dust_mask'],
    scenes: ['saw_table', 'saw_kick', 'wood_dust', 'bad_cable'], checks: ['tool', 'cable', 'extraction', 'tidy'] },
  { code: 'waterproofing', label: 'עובד איטום', topics: ['height', 'hot_work', 'hazmat', 'confined', 'excavation'], ppe: ['gloves', 'eyes', 'chem_mask', 'harness'],
    scenes: ['torch_burn', 'manhole', 'roof_back', 'trench_collapse'], checks: ['fire', 'hazmat', 'confined', 'edges'] },
  { code: 'electrician', label: 'חשמלאי', topics: ['electric', 'height'], ppe: ['gloves', 'eyes', 'insulated', 'face', 'dust_mask'],
    scenes: ['loto', 'panel_live', 'panel_check', 'ladder_elec'], checks: ['license', 'isolated', 'tool', 'scaffold'] },
  { code: 'plumber', label: 'אינסטלטור', topics: ['hot_work', 'confined', 'excavation', 'height', 'tools'], ppe: ['gloves', 'eyes', 'gas_meter', 'rescue', 'breath'],
    scenes: ['solder_fire', 'pipe_pressure', 'sewer_entry', 'trench_collapse'], checks: ['fire', 'confined', 'tool', 'tidy'] },
  { code: 'welder', label: 'רתך ומסגר', topics: ['hot_work', 'height', 'electric', 'tools'], ppe: ['welding', 'gloves', 'eyes', 'ears'],
    scenes: ['weld_mask', 'weld_fume', 'cylinders', 'weld_shock'], checks: ['fire', 'hazmat', 'cable', 'ppe'] },
  { code: 'steel', label: 'מרכיב קונסטרוקציה', topics: ['height', 'lifting', 'hot_work'], ppe: ['harness', 'gloves', 'eyes'],
    scenes: ['beam_harness', 'beam_release', 'finger_hole', 'drop_tools'], checks: ['plan', 'harness', 'lifting_gear', 'below'] },
  { code: 'glazier', label: 'אלומיניום, זכוכית וחיפויים', topics: ['height', 'lifting', 'tools'], ppe: ['gloves', 'eyes', 'harness'],
    scenes: ['glass_rack', 'window_fall', 'glass_drop', 'glass_vac'], checks: ['harness', 'lifting_gear', 'below', 'weather'] },
  { code: 'roofer', label: 'עובד גגות', topics: ['height', 'hot_work', 'hygiene'], ppe: ['harness', 'gloves'],
    scenes: ['fragile', 'edge_roof', 'wind_sheets', 'heat'], checks: ['permit', 'harness', 'weather', 'below'] },
  { code: 'earthworks', label: 'עובד עפר וחפירות', topics: ['excavation', 'utilities', 'plant', 'confined'], ppe: ['gloves'],
    scenes: ['trench_collapse', 'swing', 'dig_cable', 'trench_ladder'], checks: ['excavation', 'utilities', 'signal', 'barrier'] },
  { code: 'pipelayer', label: 'עובד תשתיות וצנרת', topics: ['excavation', 'confined', 'utilities', 'lifting', 'plant', 'road'], ppe: ['gloves', 'eyes', 'gas_meter', 'rescue', 'breath'],
    scenes: ['trench_box', 'sewer_entry', 'pipe_under', 'swing'], checks: ['excavation', 'confined', 'lifting_gear', 'utilities'] },
  { code: 'paving', label: 'עובד פיתוח: אבן משתלבת, אבני שפה ומדרכות', topics: ['plant', 'dust', 'road', 'tools', 'utilities'], ppe: ['gloves', 'eyes', 'ears', 'dust_mask', 'knees'],
    scenes: ['kerb_lift', 'cut_wet', 'roller_back', 'plate'], checks: ['signal', 'dust', 'tool', 'barrier'] },
  { code: 'asphalt', label: 'עובד אספלט וכבישים', topics: ['road', 'plant', 'hygiene', 'electric'], ppe: ['gloves', 'eyes', 'ears'],
    scenes: ['asphalt_burn', 'roller_between', 'asphalt_road', 'asphalt_fume'], checks: ['barrier', 'signal', 'water_eye', 'ppe'] },
  { code: 'operator', label: 'מפעיל ציוד מכני הנדסי', topics: ['plant', 'utilities', 'excavation', 'electric'], ppe: ['ears'],
    scenes: ['reverse_blind', 'rollover', 'bucket_down', 'power_excavator'], checks: ['license', 'machine', 'utilities', 'ground'] },
  { code: 'piling', label: 'עובד קידוח וכלונסאות', topics: ['plant', 'utilities', 'lifting', 'electric'], ppe: ['ears', 'gloves', 'eyes'],
    scenes: ['auger', 'borehole', 'rig_tilt', 'cage_lift'], checks: ['ground', 'utilities', 'barrier', 'machine'] },
  { code: 'crane', label: 'עגורנאי ומפעיל מכונת הרמה', topics: ['lifting', 'electric', 'height'], ppe: ['gloves', 'harness'],
    scenes: ['overload', 'crane_people', 'crane_power', 'outriggers'], checks: ['license', 'crane', 'ground', 'signal'] },
  { code: 'signaller', label: 'קושר מטענים ואתת', topics: ['lifting', 'plant', 'height', 'electric'], ppe: ['gloves', 'harness'],
    scenes: ['sling_bad', 'crush_wall', 'signal_one', 'load_reach'], checks: ['license', 'lifting_gear', 'signal', 'below'] },
  { code: 'driver', label: 'נהג משאית או רכב עבודה', topics: ['plant', 'lifting', 'road', 'electric'], ppe: ['gloves'],
    scenes: ['truck_reverse', 'truck_tip', 'truck_climb', 'truck_power'], checks: ['license', 'machine', 'ground', 'load'] },
  { code: 'concrete_cutting', label: 'חוצב, קודח ומנסר בטון', topics: ['dust', 'noise', 'tools', 'electric', 'height'], ppe: ['dust_mask', 'ears', 'eyes', 'gloves', 'face', 'harness'],
    scenes: ['cut_wet', 'hidden_scan', 'cut_block', 'disc_guard'], checks: ['permit', 'utilities', 'dust', 'below'] },
  { code: 'demolition', label: 'עובד הריסה', topics: ['dust', 'height', 'utilities', 'plant'], ppe: ['dust_mask', 'ears', 'eyes', 'gloves', 'harness'],
    scenes: ['demo_order', 'demo_power', 'asbestos', 'swing'], checks: ['plan', 'isolated', 'below', 'dust'] },
  { code: 'traffic', label: 'מכוון תנועה ושומר', topics: ['road', 'plant', 'hygiene'], ppe: [],
    scenes: ['road_cone', 'signal_truck', 'night', 'car_barrier'], checks: ['brief', 'ppe', 'signal', 'barrier'] },
  { code: 'foreman', label: 'מנהל עבודה', topics: ['emergency', 'height', 'excavation', 'confined', 'lifting', 'electric'], ppe: [],
    scenes: ['inspect', 'no_brief', 'walkway', 'work_above'], checks: ['plan', 'records', 'edges', 'exits'] },
];

/** Which lines of a general-briefing chapter the summary repeats (indexes into do / dont). */
export const TOPIC_LINES: Readonly<Record<string, { do: readonly number[]; dont: readonly number[]; scene: string }>> = {
  plant: { do: [1, 2], dont: [0, 1], scene: 'walkway' },
  road: { do: [0, 1, 2], dont: [0], scene: 'road_cone' },
  height: { do: [0, 1, 2, 5, 6], dont: [0, 1, 3], scene: 'height_rail' },
  formwork: { do: [1], dont: [0, 1], scene: 'fw_pour' },
  electric: { do: [0, 1, 3, 4], dont: [0], scene: 'bad_cable' },
  tools: { do: [0, 2, 3], dont: [0], scene: 'disc_guard' },
  excavation: { do: [0, 1, 3], dont: [0], scene: 'trench_collapse' },
  utilities: { do: [1, 2, 3], dont: [0], scene: 'dig_cable' },
  confined: { do: [0, 1, 2], dont: [0, 1], scene: 'manhole_rescue' },
  hot_work: { do: [0, 1], dont: [0, 1], scene: 'solder_fire' },
  lifting: { do: [1, 2], dont: [0, 1, 3], scene: 'load_over' },
  hazmat: { do: [0, 1, 3, 4], dont: [0, 1], scene: 'hazmat_bottle' },
  noise: { do: [0, 2], dont: [0], scene: 'noise' },
  dust: { do: [0, 1, 2], dont: [0, 2], scene: 'dust_sweep' },
  hygiene: { do: [0, 2, 5], dont: [0], scene: 'hygiene_wash' },
  waste: { do: [0, 4], dont: [0], scene: 'waste_bin' },
  emergency: { do: [0, 1, 4, 5], dont: [0], scene: 'emergency_call' },
};

export const MAX_OCCUPATIONS = 12;
export const MAX_OCCUPATIONS_MESSAGE = `אפשר לסמן עד ${MAX_OCCUPATIONS} עבודות`;

export function occupationLabel(code: string): string {
  return OCCUPATIONS.find((o) => o.code === code)?.label ?? code;
}

export function occupationLabels(codes: readonly string[] | null | undefined): string {
  return (codes ?? []).map(occupationLabel).join(', ');
}

/** Known codes only, no duplicates, in catalogue order; null when the value is not a usable list. */
export function parseOccupations(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  if (!value.every((v) => typeof v === 'string' && OCCUPATIONS.some((o) => o.code === v))) return null;
  const codes = OCCUPATIONS.map((o) => o.code).filter((c) => value.includes(c));
  return codes.length > MAX_OCCUPATIONS ? null : codes;
}

/** workers.profession (one value, lib/compliance/occupational-health.ts) → the occupation it covers. */
export const PROFESSION_TO_OCCUPATION: Readonly<Record<string, string>> = {
  'נגר': 'carpenter',
  'טפסן': 'formwork',
  'מסגר': 'welder',
  'רתך': 'welder',
  'חוצב / מפעיל פטישון': 'concrete_cutting',
  'מנסר / קודח בטון': 'concrete_cutting',
  'מרצף': 'tiler',
  'מפעיל ציוד מכני הנדסי': 'operator',
  'מפעיל מכונת קידוח / כלונסאות': 'piling',
  'ברזלן': 'rebar',
  'טייח': 'plasterer',
  'צבע': 'painter',
  'חשמלאי': 'electrician',
  'אינסטלטור': 'plumber',
  'פועל בניין': 'labourer',
  'מנהל עבודה': 'foreman',
  'עגורנאי': 'crane',
  'נהג': 'driver',
};

export function professionOccupation(profession: string | null | undefined): string | null {
  return PROFESSION_TO_OCCUPATION[profession?.trim() ?? ''] ?? null;
}
