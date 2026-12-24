/**
 * חובות האתר — לפי תקנות הבטיחות בעבודה (עבודות בנייה) כנוסחן מ-16.10.2026 ותקנות נלוות
 * (מפת התקנות של סקיל "תכנית לניהול סיכונים", כולל הליקויים בצו הבטיחות מ-02.12.2026).
 * הקודים נאכפים גם ב-DB (CHECK על site_checks.check_type ועל site_items.kind).
 *
 * שתי רמות (החלטת בעלים 2026-12-23):
 *  - רמת האתר (itemKind = null): מסמך אחד לאתר, למשל תכנית בטיחות.
 *  - רמת הפריט: כל לוח חשמל, כל חזית פיגום, כל חפירה — עם בדיקות משלו (site_items).
 * תדירות: months, או days (יומי / שבועי), או בלי = מסמך / אישור חד-פעמי.
 * הסטטוס לפי הרשומה האחרונה (performed_at); התוקף מחושב בשרת ונשמר ב-expiry_date.
 */
import { addDays, addMonths, differenceInCalendarDays, format, parseISO } from 'date-fns';
import type { DocumentStatus, Site, SiteCheck, SiteCheckDefect, SiteItem } from '@/types';
import { todayIsrael } from '@/lib/validation/fields';

export type SiteItemKind =
  | 'electrical_board' | 'scaffold' | 'mech_scaffold' | 'formwork' | 'excavation'
  | 'demolition' | 'hoist' | 'power_line' | 'machine';

export interface SiteItemKindInfo { code: SiteItemKind; label: string; namePlaceholder: string; /** אירועים שמחייבים בדיקה חוזרת */ events: readonly RecheckReason[] }

export type RecheckReason = 'weather' | 'stoppage' | 'change' | 'defect';

export const RECHECK_REASONS: Record<RecheckReason, string> = {
  weather: 'גשם או רוח',
  stoppage: 'הפסקת עבודה',
  change: 'שינוי, תיקון או העברה',
  defect: 'נמצא ליקוי',
};

export const SITE_ITEM_KINDS: readonly SiteItemKindInfo[] = [
  { code: 'electrical_board', label: 'לוח חשמל', namePlaceholder: 'לדוגמה: לוח ראשי, לוח קומה 3', events: ['defect', 'change'] },
  { code: 'scaffold', label: 'פיגום (כל חזית בנפרד)', namePlaceholder: 'לדוגמה: חזית צפונית', events: ['weather', 'stoppage', 'change', 'defect'] },
  { code: 'mech_scaffold', label: 'פיגום ממוכן או במה תלויה', namePlaceholder: 'לדוגמה: במה תלויה, חזית מערבית', events: ['change', 'defect'] },
  { code: 'formwork', label: 'טפסות (כל יציקה בנפרד)', namePlaceholder: 'לדוגמה: תקרת קומה 2', events: ['change', 'defect'] },
  { code: 'excavation', label: 'חפירה או תעלה', namePlaceholder: 'לדוגמה: תעלת ביוב, קטע א', events: ['weather', 'stoppage', 'change', 'defect'] },
  { code: 'demolition', label: 'הריסה', namePlaceholder: 'לדוגמה: מבנה ישן בכניסה', events: [] },
  { code: 'hoist', label: 'כננת או גלגלת', namePlaceholder: 'לדוגמה: כננת גג, צד מזרח', events: ['change', 'defect'] },
  { code: 'power_line', label: 'עבודה ליד קו חשמל', namePlaceholder: 'לדוגמה: קו עילי בחזית הרחוב', events: [] },
  { code: 'machine', label: 'מכונה באתר (מסור, מכופפת)', namePlaceholder: 'לדוגמה: מסור שולחני, אזור ברזל', events: ['defect'] },
];

export interface SiteCheckType {
  code: string;
  label: string;
  regulation: string;
  months: number | null;
  /** תדירות בימים: 7 = שבועי, 1 = יומי */
  days?: number;
  required: boolean;
  hint: string;
  /** null / חסר = חובה של האתר כולו */
  itemKind?: SiteItemKind;
  /** אפשר לחתום באפליקציה; signer = מי חותם לפי התקנה */
  sign?: { role: string; license: boolean; checklist: readonly string[]; /** שורות שאפשר לסמן "לא רלוונטי"; כל השאר חייבות להיות תקינות */ optional?: readonly number[] };
  /** אירוע (גשם, הפסקה, שינוי, ליקוי) מחייב בדיקה חוזרת: 'any' = כל אירוע, 'change' = רק שינוי */
  recheckOn?: 'any' | 'change';
}

const ELECTRIC = 'תקנות החשמל (מיתקן חשמלי ארעי באתר בנייה)';

export const SITE_CHECK_TYPES: readonly SiteCheckType[] = [
  { code: 'safety_plan', label: 'תכנית ארגון בטיחות / תכנית לניהול סיכונים', regulation: 'תקנה 166 והתוספת השלישית', months: null, required: true,
    hint: 'התכנית החתומה בידי מבצע הבנייה. עותק בפנקס הכללי ובאתר.' },
  { code: 'notice_6a', label: 'הודעה מקוונת על פעולת בנייה ומינוי מנהל עבודה', regulation: 'תקנה 6א', months: null, required: true,
    hint: 'אישור ההגשה של טופס 6א (חלק א\'). בהחלפת מנהל עבודה — הודעה חדשה (חלק ג\').' },
  { code: 'controller_appointment', label: 'מינוי בקר בטיחות', regulation: 'תקנה 1א(א)(3)', months: null, required: true,
    hint: 'כתב המינוי מטעם המזמין.' },
  { code: 'controller_visit', label: 'דוח ביקור בקר בטיחות', regulation: 'תקנה 2א', months: 3, required: true,
    hint: 'ביקור בכל שלב (חפירה, ביסוס, שלד, גמר) ולפחות אחת ל-3 חודשים.' },
  { code: 'implementation_control', label: 'בקרת יישום מענים (מנהל אתר / מנהל עבודה)', regulation: 'תקנה 2ב', months: 1, required: true,
    hint: 'בקרת יישום המענים וההדרכות אחת ל-30 יום, עם דוח.' },
  { code: 'site_sign', label: 'שלט אתר', regulation: 'תקנה 7', months: null, required: true,
    hint: 'צילום השלט: מבצע, מנהל עבודה, מהות העבודה, מזמין, בקר בטיחות ומנהל אתר ומספרי רישומם.' },
  { code: 'first_aid', label: 'ארגז עזרה ראשונה וממונה עליו', regulation: 'תקנה 186, תקנות עזרה ראשונה', months: null, required: true,
    hint: 'צילום הארגז ושם הממונה המוצג באתר.' },
  { code: 'noise_survey', label: 'מדידת רעש — בודק מעבדתי מוסמך', regulation: 'תקנות הרעש', months: 24, required: false,
    hint: 'כשיש חשיפה לרעש: מדידה ומיפוי אחת לשנתיים.' },
  { code: 'engineering_plans', label: 'תוכניות הנדסיות (פיגומים, טפסות, דיפון, גידור)', regulation: 'תקנה 2ב(ב)(3)', months: null, required: false,
    hint: 'תוכניות מהנדס שמצורפות לפנקס הכללי.' },
  { code: 'fire_extinguishers', label: 'בדיקת מטפי כיבוי', regulation: 'תקן ישראלי 129 חלק 1', months: 12, required: false,
    hint: 'בדיקה שנתית של כל המטפים באתר בידי מעבדת שירות.' },

  // ── לוח חשמל ארעי — תקנות החשמל (מיתקן חשמלי ארעי באתר בנייה במתח שאינו עולה על מתח נמוך) ──
  { code: 'temp_electric', label: 'בדיקת לוח שנתית — חשמלאי בודק', regulation: ELECTRIC, months: 12, required: true, itemKind: 'electrical_board',
    hint: 'לפני הפעלה ראשונה, אחרי שינוי, ואחת לשנה. הבודק ("מהנדס בודק") מוציא דוח עם תוצאות המדידה — העלה אותו.', recheckOn: 'change' },
  { code: 'rcd_test', label: 'בדיקת מפסקי פחת במכשיר — רבעונית', regulation: ELECTRIC, months: 3, required: true, itemKind: 'electrical_board',
    hint: 'במכשיר מדידה, בידי בעל רישיון חשמלאי מעשי לפחות.',
    sign: { role: 'חשמלאי מעשי ומעלה', license: true, checklist: ['כל מפסקי הפחת נבדקו במכשיר ומנתקים בזמן ובזרם הנדרשים', 'הלוח סגור, שלם ונעול'] } },
  { code: 'rcd_weekly', label: 'בדיקת לוח שבועית — מנהל עבודה', regulation: ELECTRIC, months: null, days: 7, required: true, itemKind: 'electrical_board',
    hint: 'לחיצה על לחצן הבדיקה של כל מפסק פחת, ובדיקה בעין של הלוח.',
    sign: { role: 'מנהל עבודה', license: false, checklist: ['לחצן הבדיקה נלחץ בכל מפסק פחת, והמפסק ניתק', 'הלוח סגור, שלם ונעול', 'כבלים, תקעים ובתי תקע שלמים', 'אין מים ליד הלוח והגישה אליו פנויה'] }, recheckOn: 'any' },

  // ── פיגום ──
  { code: 'scaffold_approval', label: 'אישור בונה פיגומים לפני שימוש', regulation: 'הוראת החברה, לפי תקנות 17, 20(ב), 22א לתקנות עבודות בנייה', months: null, required: true, itemKind: 'scaffold',
    hint: 'אישור לכל חזית בנפרד. אחרי שינוי או תיקון נדרש אישור חדש.',
    sign: { role: 'בונה מקצועי לפיגומים', license: true, checklist: ['יסודות ואדנים יציבים', 'עיגון למבנה וחיזוקים אלכסוניים', 'משטחי עבודה מלאים ותקינים', 'אזן יד, אזן תיכון ולוח רגל', 'דרכי גישה ועלייה בטוחות', 'הפיגום נבנה לפי התוכנית, כשנדרשת תוכנית'], optional: [5] }, recheckOn: 'change' },
  { code: 'scaffold_weekly', label: 'בדיקת פיגום שבועית — מנהל עבודה', regulation: 'תקנה 20 לתקנות עבודות בנייה', months: null, days: 7, required: true, itemKind: 'scaffold',
    hint: 'לפני השימוש, כל 7 ימים, ואחרי גשם, רוח, הפסקת עבודה או שינוי. לפני השימוש הראשון בפיגום זקפים בודקים יחד עם בונה מקצועי.',
    sign: { role: 'מנהל עבודה', license: false, checklist: ['יסודות, עיגונים וחיזוקים', 'משטחי עבודה שלמים ונקיים', 'אזן יד, אזן תיכון ולוח רגל', 'דרכי גישה'] }, recheckOn: 'any' },
  { code: 'scaffold_plan', label: 'תוכנית פיגום', regulation: 'תקנה 17א לתקנות עבודות בנייה', months: null, required: false, itemKind: 'scaffold',
    hint: 'בפיגום מיוחד נדרשת תוכנית של מהנדס.' },
  { code: 'mech_scaffold_inspection', label: 'תסקיר בודק מוסמך', regulation: 'תקנות 50, 51 לתקנות עבודות בנייה', months: 6, required: true, itemKind: 'mech_scaffold',
    hint: 'אחת ל-6 חודשים, וגם אחרי התקנה, תיקון או העברה.', recheckOn: 'any' },

  // ── טפסות, חפירה, הריסה ──
  { code: 'formwork_approval', label: 'אישור טפסות לפני יציקה', regulation: 'תקנות 84, 85 לתקנות עבודות בנייה', months: null, required: true, itemKind: 'formwork',
    hint: 'הוראת החברה: בדיקה ואישור לפני כל יציקה, גם כשלא נדרשת תוכנית.',
    sign: { role: 'מנהל עבודה', license: false, checklist: ['תמיכות אנכיות, יציבות ומחוזקות', 'הטפסות הורכבו לפי התוכנית', 'גידור בשפות ובפתחים', 'אין אנשים מתחת לאזור היציקה'], optional: [2] }, recheckOn: 'any' },
  { code: 'formwork_plan', label: 'תוכנית טפסות', regulation: 'תקנות 84, 85 לתקנות עבודות בנייה', months: null, required: false, itemKind: 'formwork',
    hint: 'כשנדרשת תוכנית של מהנדס.' },
  { code: 'excavation_daily', label: 'בדיקת חפירה יומית — מנהל עבודה', regulation: 'תקנות 122, 125 לתקנות עבודות בנייה', months: null, days: 1, required: true, itemKind: 'excavation',
    hint: 'לפני תחילת העבודה בכל יום, ואחרי גשם או שינוי. נסגרה החפירה? השבת את הפריט.',
    sign: { role: 'מנהל עבודה', license: false, checklist: ['דיפון או שיפוע יציבים, בלי סדקים ובלי מים', 'סולם או דרך יציאה קרובה', 'עפר, חומרים וכלים רחוקים מהשפה', 'גידור ושילוט'], optional: [1] }, recheckOn: 'any' },
  { code: 'shoring_plan', label: 'תוכנית דיפון', regulation: 'תקנה 112 לתקנות עבודות בנייה', months: null, required: false, itemKind: 'excavation',
    hint: 'בחפירה עמוקה מ-4 מטר, או כשנדרש תכנון מהנדס.' },
  { code: 'demolition_plan', label: 'תוכנית הריסה', regulation: 'תקנות 127, 128 לתקנות עבודות בנייה', months: null, required: true, itemKind: 'demolition',
    hint: 'התוכנית החתומה, לפני תחילת ההריסה.' },

  // ── כננת, קו חשמל, מכונות ──
  { code: 'hoist_check', label: 'בדיקת כננת לפני שימוש', regulation: 'תקנות 172, 173 לתקנות עבודות בנייה', months: null, required: true, itemKind: 'hoist',
    hint: 'אחרי ההתקנה ולפני השימוש, וגם אחרי העברה או תיקון.',
    sign: { role: 'מנהל עבודה', license: false, checklist: ['העיגון, והמשקל הנגדי אם יש', 'כבל, וו ותפס ביטחון', 'בלם ומפסק גבול', 'גידור האזור מתחת'], optional: [2] }, recheckOn: 'any' },
  { code: 'power_line_approval', label: 'אישור עבודה ליד קו חשמל', regulation: 'תקנה 164 לתקנות עבודות בנייה', months: null, required: true, itemKind: 'power_line',
    hint: 'העלה מסמך שמראה איך שומרים על המרחק: 3.25 מטר מקו עד 33,000 וולט, 5 מטר מקו במתח גבוה יותר. קרוב יותר — רק אחרי ניתוק הקו או התקנת מחיצות. לשינוי פני הקרקע מתחת לקו או ליד עמוד נדרש אישור בכתב של חברת החשמל.' },
  { code: 'machine_daily', label: 'בדיקת מגינים יומית', regulation: 'תקנה 142א לתקנות עבודות בנייה', months: null, days: 1, required: true, itemKind: 'machine',
    hint: 'בכל יום עבודה, לפני הפעלת המכונה. המכונה לא בשימוש? השבת את הפריט.',
    sign: { role: 'מנהל עבודה', license: false, checklist: ['כל המגינים במקומם ותקינים', 'מפסק חירום עובד', 'כבל ותקע שלמים'], optional: [2] }, recheckOn: 'any' },
];

export function siteCheckType(code: string): SiteCheckType | null {
  return SITE_CHECK_TYPES.find((t) => t.code === code) ?? null;
}

export function isSiteCheckTypeCode(v: unknown): v is string {
  return typeof v === 'string' && SITE_CHECK_TYPES.some((t) => t.code === v);
}

export function isSiteItemKind(v: unknown): v is SiteItemKind {
  return typeof v === 'string' && SITE_ITEM_KINDS.some((k) => k.code === v);
}

export function siteItemKind(code: string): SiteItemKindInfo | null {
  return SITE_ITEM_KINDS.find((k) => k.code === code) ?? null;
}

/** Next Sunday–Thursday after the given day (a daily check is due on the next work day). */
function nextWorkday(day: Date): Date {
  let d = addDays(day, 1);
  while (d.getDay() === 5 || d.getDay() === 6) d = addDays(d, 1);
  return d;
}

/** תוקף לפי סוג הבדיקה: performed_at + התדירות; null לסוג חד-פעמי. */
export function siteCheckExpiry(code: string, performedAt: string): string | null {
  const type = siteCheckType(code);
  if (!type) return null;
  const day = parseISO(performedAt);
  if (type.days === 1) return format(nextWorkday(day), 'yyyy-MM-dd');
  if (type.days) return format(addDays(day, type.days), 'yyyy-MM-dd');
  if (type.months == null) return null;
  return format(addMonths(day, type.months), 'yyyy-MM-dd');
}

export function latestSiteCheck(checks: SiteCheck[] | null | undefined, code: string, itemId: string | null = null): SiteCheck | null {
  return sortChecks(checks, code, itemId)[0] ?? null;
}

/** Records of one type of one item, newest first. */
function sortChecks(checks: SiteCheck[] | null | undefined, code: string, itemId: string | null): SiteCheck[] {
  return (checks ?? [])
    .filter((c) => c.check_type === code && (c.item_id ?? null) === itemId)
    .sort((a, b) => b.performed_at.localeCompare(a.performed_at) || b.created_at.localeCompare(a.created_at));
}

/** An event reported on the item (rain, stoppage, change, defect) after which no check was recorded yet. */
export function awaitsRecheck(type: SiteCheckType, item: SiteItem | null, latest: SiteCheck | null): boolean {
  const since = type.recheckOn === 'any' ? item?.recheck_at : type.recheckOn === 'change' ? item?.reapprove_at : null;
  if (!since) return false;
  if (!latest) return true;
  return Date.parse(latest.created_at) <= Date.parse(since) || latest.performed_at < todayIsrael(new Date(since));
}

/** Weekly: yellow from the day before it is due, red after. Daily: green only on the day it was done, red after the next work day. */
function dayCheckStatus(type: SiteCheckType, latest: SiteCheck, today: string): DocumentStatus {
  if (!latest.expiry_date) return 'missing';
  const left = differenceInCalendarDays(parseISO(latest.expiry_date), parseISO(today));
  if (left < 0) return 'expired';
  if (latest.performed_at === today) return 'valid';
  return type.days === 1 || left <= 1 ? 'expiring_soon' : 'valid';
}

export interface SiteCheckState {
  type: SiteCheckType;
  item: SiteItem | null;
  latest: SiteCheck | null;
  status: DocumentStatus;
  /** ממתין לבדיקה חוזרת אחרי אירוע */
  recheck: boolean;
  /** בבדיקה האחרונה נמצא ליקוי, ועוד לא נרשם שתוקן */
  defect: boolean;
}

/** שם הליקוי: סוג הבדיקה, ובפריט גם שמו ("בדיקת לוח שבועית · לוח ראשי"). */
export function siteCheckLabel(state: Pick<SiteCheckState, 'type' | 'item' | 'recheck' | 'defect'>): string {
  const base = state.item ? `${state.type.label} · ${state.item.name}` : state.type.label;
  if (state.defect) return `${base} (נמצא ליקוי, ממתין לתיקון)`;
  return state.recheck ? `${base} (נדרשת בדיקה חוזרת)` : base;
}

/**
 * סטטוס כל חובה באתר: סוגי רמת האתר, ואחריהם כל סוג של כל פריט פעיל.
 * getStatus = getDocumentStatus מ-lib/documents/status.ts (מוזרק כדי למנוע תלות מעגלית).
 * סוג רשות בלי רשומה = "לא נדרש"; רשות עם רשומה = נבדק כמו חובה.
 */
export function siteCheckStates(
  site: Pick<Site, 'site_checks' | 'site_items'>,
  getStatus: (fileUrl: string | null, expiry: string | null, isRequired: boolean, requiresExpiry: boolean) => DocumentStatus,
  today: string = todayIsrael(),
): SiteCheckState[] {
  const state = (type: SiteCheckType, item: SiteItem | null): SiteCheckState => {
    const latest = latestSiteCheck(site.site_checks, type.code, item?.id ?? null);
    const defect = latest?.result === 'defect';
    const recheck = latest !== null && !defect && awaitsRecheck(type, item, latest);
    const required = type.required || latest !== null;
    const status = recheck || defect
      ? 'expired'
      : type.days && latest?.file_url
        ? dayCheckStatus(type, latest, today)
        : getStatus(latest?.file_url ?? null, latest?.expiry_date ?? null, required, type.months != null || !!type.days);
    return { type, item, latest, status, recheck, defect };
  };
  const items = (site.site_items ?? [])
    .filter((i) => i.is_active)
    .sort((a, b) => SITE_ITEM_KINDS.findIndex((k) => k.code === a.kind) - SITE_ITEM_KINDS.findIndex((k) => k.code === b.kind)
      || a.name.localeCompare(b.name, 'he'));
  return [
    ...SITE_CHECK_TYPES.filter((t) => !t.itemKind).map((t) => state(t, null)),
    ...items.flatMap((item) => SITE_CHECK_TYPES.filter((t) => t.itemKind === item.kind).map((t) => state(t, item))),
  ];
}

/** Answers of a check signed in the app, one per checklist line: "na" only where the line allows it. */
export type CheckAnswer = 'ok' | 'na' | 'bad';
export function validAnswers(type: SiteCheckType, answers: unknown): answers is CheckAnswer[] {
  const sign = type.sign;
  return !!sign && Array.isArray(answers) && answers.length === sign.checklist.length
    && answers.every((a, i) => a === 'ok' || a === 'bad' || (a === 'na' && !!sign.optional?.includes(i)));
}

// ── ליקוי ותיקון (החלטת בעלים 2026-12-24) ──
// בדיקה שנמצא בה ליקוי נשמרת עם result = 'defect'. עד שנרשם תיקון (fixes_id) הסוג אדום, ובדיקה תקינה
// רגילה לא נשמרת במקומו — כך תמיד רואים מתי הליקוי נמצא ומתי הוסר.

/** בדיקה בידי בעל רישיון או תעודה (חשמלאי, בונה פיגומים, בודק מוסמך) — אפשר לצרף את התעודה שלו. */
export function takesCertificate(type: SiteCheckType): boolean {
  return !!type.sign?.license || (!type.sign && !!type.recheckOn);
}

export const MAX_CHECK_PHOTOS = 4;
/** מי חותם על תיקון בסוג שאין לו בדיקה חתומה באפליקציה (למשל דוח בקר בטיחות) */
export const DEFAULT_FIX_ROLE = 'מנהל עבודה';

/** סוג שיכול לצאת "לא תקין": בדיקה, ביקור או מדידה — לא תוכנית, מינוי או שלט. */
export function canHaveDefect(type: SiteCheckType): boolean {
  return !!(type.sign || type.months || type.days);
}

/**
 * אפשר לרשום תיקון בחתימה באפליקציה. בבדיקה של בודק חיצוני שמחייבת בדיקה חוזרת אחרי תיקון
 * (לוח שנתי, תסקיר) רק דוח חדש של הבודק סוגר את הליקוי.
 */
export function fixSignedInApp(type: SiteCheckType): boolean {
  return !!type.sign || (canHaveDefect(type) && !type.recheckOn);
}

/** הליקויים הפתוחים של סוג אחד בפריט אחד, החדש קודם: כל מה שנרשם אחרי הבדיקה התקינה האחרונה. */
export function openDefects(checks: SiteCheck[] | null | undefined, code: string, itemId: string | null = null): SiteCheck[] {
  const sorted = sortChecks(checks, code, itemId);
  const firstOk = sorted.findIndex((c) => c.result !== 'defect');
  return firstOk === -1 ? sorted : sorted.slice(0, firstOk);
}

/** רשומת התיקון שסגרה את הליקוי (הרשומה התקינה הראשונה אחריו), או null. */
export function fixOf(defect: SiteCheck, checks: SiteCheck[] | null | undefined): SiteCheck | null {
  const sorted = sortChecks(checks, defect.check_type, defect.item_id ?? null);
  const at = sorted.findIndex((c) => c.id === defect.id);
  for (let i = at - 1; i >= 0; i--) if (sorted[i].result !== 'defect') return sorted[i];
  return null;
}

export function defectText(defects: SiteCheckDefect[] | null | undefined): string {
  return (defects ?? []).map((d) => (d.line ? `${d.line}: ${d.note}` : d.note)).join(' · ');
}

/** "באותו יום", "אחרי יום אחד", "אחרי 3 ימים" */
export function fixDelay(foundAt: string, fixedAt: string): string {
  const days = differenceInCalendarDays(parseISO(fixedAt), parseISO(foundAt));
  if (days <= 0) return 'באותו יום';
  return days === 1 ? 'אחרי יום אחד' : days === 2 ? 'אחרי יומיים' : `אחרי ${days} ימים`;
}

/** תוקף רשומת תיקון: תיקון בלי בדיקה מחדש לא מאריך את תוקף הדוח המקורי. */
export function checkExpiry(type: SiteCheckType, performedAt: string, repairOnlyOf: SiteCheck | null): string | null {
  return siteCheckExpiry(type.code, repairOnlyOf ? repairOnlyOf.performed_at : performedAt);
}
