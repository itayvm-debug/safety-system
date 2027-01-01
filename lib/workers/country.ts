/**
 * חלוקת רשימת העובדים לפי ארץ (החלטת בעלים 2027-01-01), לנוחות החיפוש בלבד.
 * ישראלי = עובד שאינו זר. עובד זר = האזרחות שבדרכון (workers.citizenship). לא נרשם ולא מנוחש מוצא אתני,
 * והחלוקה לא משפיעה על שום בדיקה, סטטוס או דוח.
 */
import { optionalText, type FieldResult } from '@/lib/validation/fields';

export const CITIZENSHIP_LABEL = 'ארץ (לפי הדרכון)';
const MAX = 60;

const AFRICA = ['אריתריאה', 'אתיופיה', 'גאנה', 'דרום סודן', 'חוף השנהב', 'ניגריה', 'סודן', 'קניה'];
const OTHER = ['אוזבקיסטן', 'אוקראינה', 'גאורגיה', 'הודו', 'הרשות הפלסטינית', 'טורקיה', 'מולדובה', 'נפאל', 'סין', 'סרי לנקה', 'פיליפינים', 'רומניה'];

/** The choices in the forms. Any other country can be typed in. */
export const COUNTRY_CHOICES: { label: string; countries: string[] }[] = [
  { label: 'נפוצות', countries: ['רוסיה', 'ירדן', 'תאילנד'] },
  { label: 'אפריקה', countries: AFRICA },
  { label: 'מדינות אחרות', countries: OTHER },
];
export const LISTED_COUNTRIES = new Set(COUNTRY_CHOICES.flatMap((g) => g.countries));

export function citizenshipField(value: unknown): FieldResult {
  const f = optionalText(value, 'ארץ', MAX);
  if (f.ok && f.value && f.value.length < 2) return { ok: false, error: 'שם הארץ קצר מדי' };
  return f;
}

/** In the order the owner asked for. */
const GROUPS = [
  { key: 'israel', label: 'ישראל' },
  { key: 'russia', label: 'רוסיה' },
  { key: 'jordan', label: 'ירדן' },
  { key: 'thailand', label: 'תאילנד' },
  { key: 'africa', label: 'אפריקה' },
  { key: 'other', label: 'מדינות אחרות' },
  { key: 'missing', label: 'עובדים זרים בלי ארץ' },
] as const;
export type CountryGroupKey = (typeof GROUPS)[number]['key'];

interface WithCountry { full_name: string; is_foreign_worker: boolean; citizenship?: string | null }

export function countryGroupKey(w: Pick<WithCountry, 'is_foreign_worker' | 'citizenship'>): CountryGroupKey {
  if (!w.is_foreign_worker) return 'israel';
  const c = (w.citizenship ?? '').trim();
  if (!c) return 'missing';
  if (c === 'רוסיה') return 'russia';
  if (c === 'ירדן') return 'jordan';
  if (c === 'תאילנד') return 'thailand';
  return AFRICA.includes(c) ? 'africa' : 'other';
}

/** Groups that have workers, each in alphabetical order. */
export function groupByCountry<W extends WithCountry>(workers: W[]): { key: CountryGroupKey; label: string; workers: W[] }[] {
  return GROUPS.map((g) => ({
    ...g,
    workers: workers.filter((w) => countryGroupKey(w) === g.key)
      .sort((a, b) => a.full_name.trim().localeCompare(b.full_name.trim(), 'he', { sensitivity: 'base' })),
  })).filter((g) => g.workers.length > 0);
}
