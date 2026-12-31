/** הטופס שבתוספת החמישית: נוסח ההצהרות נשאר כפי שפורסם; משתנה רק יחיד/רבים. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { appointerDeclaration, machinesTitle, operatorDeclaration } from '../form';

describe('הצהרות', () => {
  it('כלי אחד: הנוסח שבתקנות', () => {
    expect(appointerDeclaration(1)).toBe('אני החתום מטה מצהיר בזה כי מיניתי את האדם שפרטיו מפורטים בסעיף (ג) לעיל להפעיל את מכונת ההרמה המתוארת בסעיף (ב) לעיל, וכי הוא עומד בכל הדרישות המפורטות בתקנה 18 של תקנות הבטיחות בעבודה (עגורנאים, מפעילי מכונות הרמה אחרות ואתתים), התשנ"ג-1992.');
    expect(operatorDeclaration(1)).toBe('אני מצהיר בזה שכל הנתונים האישיים המפורטים בסעיף (ג) לעיל נכונים וכי קיבלתי הדרכה בהפעלת המכונה המפורטת בסעיף (ב) לעיל כנדרש בתקנה 18 של התקנות הנזכרות בסעיף (ד) לעיל.');
  });
  it('כמה כלים: ההצהרה חלה על כל אחד מהם', () => {
    expect(appointerDeclaration(3)).toContain('מכונות ההרמה המתוארות');
    expect(operatorDeclaration(3)).toContain('כל אחת מהמכונות');
  });
});

it('שם הקובץ מראה שיש עוד כלים', () => {
  expect(machinesTitle('שופל', null)).toBe('שופל');
  expect(machinesTitle('שופל', [{}])).toBe('שופל');
  expect(machinesTitle('שופל', [{}, {}])).toBe('שופל ועוד כלי אחד');
  expect(machinesTitle('שופל', [{}, {}, {}, {}])).toBe('שופל ועוד 3 כלים');
});

it('הלוגו הוא של החברה עצמה, לא קובץ קבוע', () => {
  expect(readFileSync('components/workers/LiftingMachineAppointmentCard.tsx', 'utf8')).not.toContain('company-logo.png');
});
