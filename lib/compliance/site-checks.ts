/**
 * חובות ברמת האתר — לפי תקנות הבטיחות בעבודה (עבודות בנייה) כנוסחן מ-16.10.2026 ותקנות נלוות
 * (מפת התקנות של סקיל "תכנית לניהול סיכונים", כולל הליקויים בצו הבטיחות מ-02.12.2026).
 * הקודים נאכפים גם ב-DB (CHECK על site_checks.check_type).
 *
 * לכל סוג: חובה / רשות, ותדירות (חודשים) או null = מסמך חד-פעמי (קיום מספיק).
 * הסטטוס לפי הרשומה האחרונה (performed_at); תוקף = performed_at + התדירות, נשמר ב-expiry_date.
 */
import { addMonths, format, parseISO } from 'date-fns';
import type { DocumentStatus, Site, SiteCheck } from '@/types';

export interface SiteCheckType {
  code: string;
  label: string;
  regulation: string;
  months: number | null;
  required: boolean;
  hint: string;
}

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
  { code: 'temp_electric', label: 'בדיקת מתקן חשמל ארעי — חשמלאי בודק', regulation: 'תקנות החשמל (מיתקן חשמלי ארעי באתר בנייה)', months: 12, required: true,
    hint: 'לוחות, בידוד, הארקה ואלקטרודה — אחת לשנה.' },
  { code: 'rcd_test', label: 'בדיקת מפסקי פחת במכשיר', regulation: 'תקנות החשמל (מיתקן חשמלי ארעי באתר בנייה)', months: 3, required: true,
    hint: 'בדיקה רבעונית במכשיר בידי חשמלאי (בנוסף לבדיקה שבועית בלחצן).' },
  { code: 'first_aid', label: 'ארגז עזרה ראשונה וממונה עליו', regulation: 'תקנה 186, תקנות עזרה ראשונה', months: null, required: true,
    hint: 'צילום הארגז ושם הממונה המוצג באתר.' },
  { code: 'noise_survey', label: 'מדידת רעש — בודק מעבדתי מוסמך', regulation: 'תקנות הרעש', months: 24, required: false,
    hint: 'כשיש חשיפה לרעש: מדידה ומיפוי אחת לשנתיים.' },
  { code: 'engineering_plans', label: 'תוכניות הנדסיות (פיגומים, טפסות, דיפון, גידור)', regulation: 'תקנה 2ב(ב)(3)', months: null, required: false,
    hint: 'תוכניות מהנדס שמצורפות לפנקס הכללי.' },
];

export function siteCheckType(code: string): SiteCheckType | null {
  return SITE_CHECK_TYPES.find((t) => t.code === code) ?? null;
}

export function isSiteCheckTypeCode(v: unknown): v is string {
  return typeof v === 'string' && SITE_CHECK_TYPES.some((t) => t.code === v);
}

/** תוקף לפי סוג הבדיקה: performed_at + התדירות; null לסוג חד-פעמי. */
export function siteCheckExpiry(code: string, performedAt: string): string | null {
  const months = siteCheckType(code)?.months;
  if (months == null) return null;
  return format(addMonths(parseISO(performedAt), months), 'yyyy-MM-dd');
}

export function latestSiteCheck(checks: SiteCheck[] | null | undefined, code: string): SiteCheck | null {
  const sorted = (checks ?? [])
    .filter((c) => c.check_type === code)
    .sort((a, b) => b.performed_at.localeCompare(a.performed_at) || b.created_at.localeCompare(a.created_at));
  return sorted[0] ?? null;
}

export interface SiteCheckState {
  type: SiteCheckType;
  latest: SiteCheck | null;
  status: DocumentStatus;
}

/**
 * סטטוס כל סוג באתר. getStatus = getDocumentStatus מ-lib/documents/status.ts (מוזרק כדי למנוע תלות מעגלית).
 * סוג רשות בלי רשומה = "לא נדרש"; רשות עם רשומה = נבדק כמו חובה.
 */
export function siteCheckStates(
  site: Pick<Site, 'site_checks'>,
  getStatus: (fileUrl: string | null, expiry: string | null, isRequired: boolean, requiresExpiry: boolean) => DocumentStatus,
): SiteCheckState[] {
  return SITE_CHECK_TYPES.map((type) => {
    const latest = latestSiteCheck(site.site_checks, type.code);
    const required = type.required || latest !== null;
    const status = getStatus(latest?.file_url ?? null, latest?.expiry_date ?? null, required, type.months != null);
    return { type, latest, status };
  });
}
