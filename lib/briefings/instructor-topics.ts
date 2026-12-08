/**
 * Briefing topics an instructor declares (First Schedule, "פירוט הנושאים שלגביהם נערכת ההדרכה").
 * Source (owner request 2026-12-08: "the topics recommended by the safety institute / labour ministry"):
 *  - המוסד לבטיחות ולגיהות, "תמצית מידע לעובדים בענף הבנייה" — the chapters of the booklet, in order.
 *  - תקנה 3א(ה) (תיקון 2026) — the topics of the extra briefing for foreign construction workers;
 *    "עבודות חפירה" is the one not already covered by the booklet.
 * Codes are stored in briefing_instructors.topics — never rename a code, only the label.
 */
export const INSTRUCTOR_TOPICS = [
  { code: 'general_site', label: 'בטיחות כללית באתר, חובות וזכויות' },
  { code: 'ppe', label: 'ציוד מגן אישי ולבוש' },
  { code: 'work_at_height', label: 'עבודה בגובה, סולמות ופיגומים' },
  { code: 'lifting', label: 'מתקנים ואביזרי הרמה, עגורנים' },
  { code: 'electricity', label: 'חשמל' },
  { code: 'tools', label: 'כלי עבודה, ציוד ומכשירים חשמליים (כלים טעוני בדיקה)' },
  { code: 'hot_work', label: 'עבודות חמות — אש גלויה ומקורות הצתה' },
  { code: 'concrete_pumps', label: 'משאבות בטון' },
  { code: 'excavation', label: 'עבודות חפירה' },
  { code: 'hygiene', label: 'גיהות — אבק, רעש, עומס חום וקור' },
  { code: 'ergonomics', label: 'ארגונומיה והרמת משאות' },
  { code: 'first_aid', label: 'עזרה ראשונה ומצבי חירום' },
] as const;

export type InstructorTopicCode = (typeof INSTRUCTOR_TOPICS)[number]['code'];

const LABELS = new Map<string, string>(INSTRUCTOR_TOPICS.map((t) => [t.code, t.label]));

export function isInstructorTopicCode(code: unknown): code is InstructorTopicCode {
  return typeof code === 'string' && LABELS.has(code);
}

/** Labels of the declared topics, in the list's order, plus the free-text topics. */
export function instructorTopicLabels(codes: readonly string[], otherTopics?: string | null): string[] {
  const labels = INSTRUCTOR_TOPICS.filter((t) => codes.includes(t.code)).map((t) => t.label);
  const other = (otherTopics ?? '').trim();
  return other ? [...labels, other] : labels;
}
