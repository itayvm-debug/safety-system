/**
 * בעל מקצוע מתאים (תקנות ארגון הפיקוח על העבודה (מסירת מידע והדרכת עובדים), תיקון 2026, תקנה 3(א3)):
 * a person with experience, qualifications and training in the briefing's subject who signed the
 * First-Schedule declaration. Owner decisions 2026-12-08: a briefing without such an instructor is
 * BLOCKED; the declaration is signed digitally in the app only.
 *
 * Pure helpers shared by the API and the screens.
 */
import type { BriefingInstructor } from '@/types';
import { isInstructorTopicCode } from './instructor-topics';

/** The amendment took effect on 16.10.2026; briefings from this date need a declared instructor. */
export const INSTRUCTOR_REQUIRED_FROM = '2026-10-16';

export function briefingRequiresInstructor(briefedAt: string): boolean {
  return briefedAt >= INSTRUCTOR_REQUIRED_FROM;
}

/** May give briefings: active and the declaration is signed. */
export function isInstructorQualified(
  i: Pick<BriefingInstructor, 'is_active' | 'signed_at' | 'declaration_pdf_url' | 'signature_url'> | null | undefined,
): boolean {
  return !!i && i.is_active && !!i.signed_at && !!i.declaration_pdf_url && !!i.signature_url;
}

export const SIGNED_LOCKED_MESSAGE =
  'ההצהרה כבר נחתמה ולא ניתן לשנות את פרטיה. לעדכון — הוסף את המדריך מחדש עם הפרטים המעודכנים וחתום על הצהרה חדשה, והשבת את הקודמת.';

export const NO_INSTRUCTOR_MESSAGE =
  'יש לבחור מדריך שחתם על הצהרת בעל מקצוע מתאים (תקנה 3 לתקנות מסירת מידע והדרכת עובדים). מוסיפים מדריך במסך "מדריכים".';

/** Line printed in the briefing PDF and shown on screens: name, ID, role. */
export function instructorLine(i: Pick<BriefingInstructor, 'full_name' | 'id_number' | 'role'>): string {
  return `${i.full_name}, ת.ז. ${i.id_number}, ${i.role}`;
}

export type InstructorInput = Pick<
  BriefingInstructor,
  'full_name' | 'id_number' | 'role' | 'experience' | 'training' | 'other_qualifications' | 'phone' | 'email' | 'topics' | 'other_topics'
>;

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const optional = (v: unknown) => str(v) || null;

/** Validates the declaration details; every message is shown to the user as is (Hebrew). */
export function validateInstructorInput(body: Record<string, unknown>):
  { ok: true; values: InstructorInput } | { ok: false; error: string } {
  const values: InstructorInput = {
    full_name: str(body.full_name),
    id_number: str(body.id_number).replace(/\s/g, ''),
    role: str(body.role),
    experience: str(body.experience),
    training: str(body.training),
    other_qualifications: optional(body.other_qualifications),
    phone: str(body.phone).replace(/[\s-]/g, ''),
    email: optional(body.email),
    topics: Array.isArray(body.topics) ? [...new Set(body.topics.filter(isInstructorTopicCode))] : [],
    other_topics: optional(body.other_topics),
  };

  if (values.full_name.length < 2 || values.full_name.length > 120) return { ok: false, error: 'יש להזין שם מלא' };
  if (!/^[A-Za-z0-9]{5,20}$/.test(values.id_number)) return { ok: false, error: 'מספר זהות / דרכון אינו תקין' };
  if (values.role.length < 2 || values.role.length > 120) return { ok: false, error: 'יש להזין תפקיד' };
  if (values.experience.length < 2 || values.experience.length > 2000) return { ok: false, error: 'יש לפרט את הניסיון' };
  if (values.training.length < 2 || values.training.length > 2000) return { ok: false, error: 'יש לפרט את ההכשרה' };
  if ((values.other_qualifications ?? '').length > 2000) return { ok: false, error: 'פירוט הכישורים ארוך מדי' };
  if (!/^\+?\d{9,15}$/.test(values.phone)) return { ok: false, error: 'מספר טלפון נייד אינו תקין' };
  if (values.email && (values.email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email))) {
    return { ok: false, error: 'כתובת הדואר האלקטרוני אינה תקינה' };
  }
  if ((values.other_topics ?? '').length > 500) return { ok: false, error: 'פירוט הנושאים הנוספים ארוך מדי' };
  if (values.topics.length === 0 && !values.other_topics) return { ok: false, error: 'יש לבחור לפחות נושא הדרכה אחד' };
  return { ok: true, values };
}
