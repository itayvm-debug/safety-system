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
}

export const OCCUPATIONS: readonly Occupation[] = [
  { code: 'labourer', label: 'פועל בניין כללי', topics: ['waste', 'hygiene', 'plant'], ppe: ['gloves'] },
  { code: 'formwork', label: 'טפסן', topics: ['formwork', 'height', 'tools'], ppe: ['gloves', 'eyes', 'ears', 'harness'] },
  { code: 'rebar', label: 'ברזלן', topics: ['formwork', 'lifting', 'height'], ppe: ['gloves', 'eyes', 'harness'] },
  { code: 'concrete', label: 'עובד בטון ויציקות', topics: ['formwork', 'height', 'electric'], ppe: ['boots', 'gloves', 'eyes', 'harness'] },
  { code: 'scaffolder', label: 'בונה פיגומים', topics: ['height', 'lifting'], ppe: ['harness', 'gloves'] },
  { code: 'mason', label: 'בנאי בלוקים', topics: ['height', 'dust', 'hygiene'], ppe: ['gloves', 'eyes', 'dust_mask'] },
  { code: 'plasterer', label: 'טייח', topics: ['height', 'hazmat'], ppe: ['eyes', 'gloves'] },
  { code: 'tiler', label: 'רצף', topics: ['dust', 'tools', 'noise'], ppe: ['knees', 'eyes', 'ears', 'dust_mask', 'gloves'] },
  { code: 'painter', label: 'צבע', topics: ['hazmat', 'height'], ppe: ['chem_mask', 'eyes', 'gloves'] },
  { code: 'drywall', label: 'גבסן ותקרות אקוסטיות', topics: ['height', 'tools', 'dust'], ppe: ['gloves', 'eyes', 'dust_mask'] },
  { code: 'carpenter', label: 'נגר', topics: ['tools', 'noise', 'electric'], ppe: ['eyes', 'ears', 'dust_mask'] },
  { code: 'waterproofing', label: 'עובד איטום', topics: ['height', 'hot_work', 'hazmat', 'confined'], ppe: ['gloves', 'eyes', 'chem_mask', 'harness'] },
  { code: 'electrician', label: 'חשמלאי', topics: ['electric', 'height'], ppe: ['gloves', 'eyes'] },
  { code: 'plumber', label: 'אינסטלטור', topics: ['hot_work', 'confined', 'excavation'], ppe: ['gloves', 'eyes'] },
  { code: 'welder', label: 'רתך ומסגר', topics: ['hot_work', 'height', 'electric'], ppe: ['welding', 'gloves', 'eyes', 'ears'] },
  { code: 'steel', label: 'מרכיב קונסטרוקציה', topics: ['height', 'lifting', 'hot_work'], ppe: ['harness', 'gloves', 'eyes'] },
  { code: 'glazier', label: 'אלומיניום, זכוכית וחיפויים', topics: ['height', 'lifting', 'tools'], ppe: ['gloves', 'eyes', 'harness'] },
  { code: 'roofer', label: 'עובד גגות', topics: ['height', 'hot_work', 'hygiene'], ppe: ['harness', 'gloves'] },
  { code: 'earthworks', label: 'עובד עפר וחפירות', topics: ['excavation', 'utilities', 'plant'], ppe: ['gloves'] },
  { code: 'pipelayer', label: 'עובד תשתיות וצנרת', topics: ['excavation', 'confined', 'utilities', 'lifting'], ppe: ['gloves', 'eyes'] },
  { code: 'paving', label: 'עובד פיתוח: אבן משתלבת, אבני שפה ומדרכות', topics: ['plant', 'dust', 'road'], ppe: ['gloves', 'eyes', 'ears', 'dust_mask', 'knees'] },
  { code: 'asphalt', label: 'עובד אספלט וכבישים', topics: ['road', 'plant', 'hygiene'], ppe: ['gloves'] },
  { code: 'operator', label: 'מפעיל ציוד מכני הנדסי', topics: ['plant', 'utilities', 'excavation'], ppe: ['ears'] },
  { code: 'piling', label: 'עובד קידוח וכלונסאות', topics: ['plant', 'utilities', 'noise'], ppe: ['ears', 'gloves', 'eyes'] },
  { code: 'crane', label: 'עגורנאי ומפעיל מכונת הרמה', topics: ['lifting', 'electric'], ppe: ['gloves'] },
  { code: 'signaller', label: 'קושר מטענים ואתת', topics: ['lifting', 'plant'], ppe: ['gloves'] },
  { code: 'driver', label: 'נהג משאית או רכב עבודה', topics: ['plant', 'lifting', 'road'], ppe: ['gloves'] },
  { code: 'concrete_cutting', label: 'חוצב, קודח ומנסר בטון', topics: ['dust', 'noise', 'tools', 'electric'], ppe: ['dust_mask', 'ears', 'eyes', 'gloves'] },
  { code: 'demolition', label: 'עובד הריסה', topics: ['dust', 'height', 'utilities'], ppe: ['dust_mask', 'ears', 'eyes', 'gloves'] },
  { code: 'traffic', label: 'מכוון תנועה ושומר', topics: ['road', 'plant', 'hygiene'], ppe: [] },
  { code: 'foreman', label: 'מנהל עבודה', topics: ['emergency', 'height', 'excavation'], ppe: [] },
];

/** Which lines of a general-briefing chapter the summary repeats (indexes into do / dont). */
export const TOPIC_LINES: Readonly<Record<string, { do: readonly number[]; dont: readonly number[] }>> = {
  plant: { do: [1, 2], dont: [0, 1] },
  road: { do: [0, 1, 2], dont: [0] },
  height: { do: [0, 1, 2], dont: [0, 1] },
  formwork: { do: [1], dont: [0, 1] },
  electric: { do: [0, 1, 3], dont: [0] },
  tools: { do: [0, 2, 3], dont: [0] },
  excavation: { do: [0, 1, 3], dont: [0] },
  utilities: { do: [1, 2, 3], dont: [0] },
  confined: { do: [0, 1], dont: [0, 1] },
  hot_work: { do: [0, 1], dont: [0] },
  lifting: { do: [1, 2], dont: [0, 1] },
  hazmat: { do: [0, 1, 3], dont: [0, 1] },
  noise: { do: [0, 2], dont: [0] },
  dust: { do: [0, 1, 2], dont: [0] },
  hygiene: { do: [0, 2, 5], dont: [0] },
  waste: { do: [0, 4], dont: [0] },
  emergency: { do: [0, 1, 4], dont: [0] },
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
