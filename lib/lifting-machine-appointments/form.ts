/**
 * מינוי מפעיל מכונת הרמה — הטופס שבתוספת החמישית (תקנה 18(ג)).
 * The regulation requires this form: its five parts (א)–(ה) and the two declarations stay as published;
 * the declarations refer to the parts by letter. Only the layout is ours. Several machines = one form, one row each.
 */
import type { AppointmentMachine } from '@/types';

export const MAX_MACHINES = 30;

const REGULATIONS = 'תקנות הבטיחות בעבודה (עגורנאים, מפעילי מכונות הרמה אחרות ואתתים), התשנ"ג-1992';
export const FORM_SOURCE = [REGULATIONS, 'תוספת חמישית, תקנה 18(ג)'] as const;

export const appointerDeclaration = (machines: number): string =>
  `אני החתום מטה מצהיר בזה כי מיניתי את האדם שפרטיו מפורטים בסעיף (ג) לעיל להפעיל את ${machines > 1 ? 'מכונות ההרמה המתוארות' : 'מכונת ההרמה המתוארת'} בסעיף (ב) לעיל, וכי הוא עומד בכל הדרישות המפורטות בתקנה 18 של ${REGULATIONS}.`;

export const operatorDeclaration = (machines: number): string =>
  `אני מצהיר בזה שכל הנתונים האישיים המפורטים בסעיף (ג) לעיל נכונים וכי קיבלתי הדרכה בהפעלת ${machines > 1 ? 'כל אחת מהמכונות המפורטות' : 'המכונה המפורטת'} בסעיף (ב) לעיל כנדרש בתקנה 18 של התקנות הנזכרות בסעיף (ד) לעיל.`;

/** "שופל", "שופל ועוד כלי אחד", "שופל ועוד 3 כלים" — for file names. */
export function machinesTitle(first: string | null, machines: unknown): string | null {
  const more = Array.isArray(machines) ? machines.length - 1 : 0;
  if (!first || more < 1) return first;
  return `${first} ועוד ${more === 1 ? 'כלי אחד' : `${more} כלים`}`;
}

const TEXTS = ['manufacturer', 'machine_identifier', 'safe_working_load', 'power_type'] as const;

/** The machines sent by the screen; null = an older request with a single machine in the top-level fields. */
export function parseMachines(value: unknown): { ok: true; machines: AppointmentMachine[] | null } | { ok: false; error: string } {
  if (value === undefined || value === null || (Array.isArray(value) && value.length === 0)) return { ok: true, machines: null };
  if (!Array.isArray(value)) return { ok: false, error: 'רשימת הכלים לא תקינה — רענן את הדף ונסה שוב.' };
  if (value.length > MAX_MACHINES) return { ok: false, error: `אפשר לרשום עד ${MAX_MACHINES} כלים במינוי אחד.` };
  const machines: AppointmentMachine[] = [];
  for (const m of value as Array<Record<string, unknown> | null>) {
    if (typeof m?.machine_name !== 'string' || !m.machine_name.trim()) return { ok: false, error: 'יש להזין שם לכל כלי' };
    const clean: Record<string, unknown> = {
      equipment_id: typeof m.equipment_id === 'string' && m.equipment_id ? m.equipment_id : null,
      machine_name: m.machine_name.trim(),
    };
    for (const key of TEXTS) {
      const v = m[key];
      if (v === undefined || v === null || v === '') continue;
      if (typeof v !== 'string') return { ok: false, error: 'פרטי הכלי לא תקינים — רענן את הדף ונסה שוב.' };
      if (v.trim()) clean[key] = v.trim();
    }
    machines.push(clean as unknown as AppointmentMachine);
  }
  const ids = machines.map((m) => m.equipment_id).filter(Boolean);
  if (new Set(ids).size !== ids.length) return { ok: false, error: 'אותו כלי נבחר פעמיים' };
  return { ok: true, machines };
}
