/**
 * The instructor declaration must be in the wording of the First Schedule (התוספת הראשונה, reg. 3(א3)),
 * word for word: an Eilat safety order (02.12.2026, defect 1.11.1) cited a declaration "not in the wording
 * of the First Schedule". The first version (2026-12-08) paraphrased the statement, shortened the title,
 * put the topics before the statement and listed "תפקיד" among the personal details. Fake data only.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  declarationSections, paginate, DECLARATION_PAGE, DECLARATION_HEADINGS, DECLARATION_SCHEDULE_LINE, DECLARATION_STATEMENT, DECLARATION_TITLE,
} from '@/lib/briefings/declaration-pdf';

const company = { name: 'חברה בדיקה', address: 'כתובת', registration: '510000000' };
const instructor = {
  full_name: 'מדריך בדיקה', id_number: '000000018', role: 'ממונה בטיחות', experience: 'ניסיון', training: 'הכשרה',
  other_qualifications: null, phone: '0500000000', email: null, topics: ['electricity'], other_topics: null,
};

describe('First Schedule wording', () => {
  it('title and schedule line, word for word', () => {
    expect(DECLARATION_TITLE).toBe('הצהרת בעל מקצוע מתאים בדבר ניסיונו והכשרתו לערוך הדרכה למניעת סיכונים לעובדים במקום עבודה');
    expect(DECLARATION_SCHEDULE_LINE).toContain('תוספת ראשונה (ההגדרה "בעל מקצוע מתאים" שבתקנה 3(א3))');
  });

  it('the declaration sentence, word for word', () => {
    expect(DECLARATION_STATEMENT).toBe(
      'אני החתום מטה מצהיר לפי ההגדרה "בעל מקצוע מתאים" שבתקנה 3(א3) לתקנות ארגון הפיקוח על העבודה ' +
      '(מסירת מידע והדרכת עובדים), התשנ"ט-1999, כי יש בידי הניסיון, הכישורים וההכשרה שפורטו לעיל, ' +
      'המתאימים לעריכת הדרכה בנושאים המפורטים מטה לשם מניעת סיכונים לעובדים במקום העבודה והגנה מפניהם.',
    );
  });

  it('field labels and order as in the schedule; role only in the signature block', () => {
    const s = declarationSections(company, instructor);
    expect(s.workplace.map(([k]) => k)).toEqual(['שם מקום העבודה', 'כתובת מקום העבודה', 'מספר ח"פ / עוסק מורשה']);
    expect(s.person.map(([k]) => k)).toEqual([
      'שם מלא', 'מספר זהות / דרכון', 'ניסיון', 'הכשרה', 'כישורים נוספים', 'מספר טלפון נייד', 'כתובת דואר אלקטרוני',
    ]);
    expect(s.signature).toEqual([['שם מלא', 'מדריך בדיקה'], ['תפקיד', 'ממונה בטיחות']]);
    expect(s.statement).toBe(DECLARATION_STATEMENT);
    expect(Object.values(DECLARATION_HEADINGS)).toEqual([
      'פרטי מקום העבודה', 'פרטי בעל המקצוע', 'הצהרת בעל מקצוע מתאים לעריכת הדרכה:',
      'פירוט הנושאים שלגביהם נערכת ההדרכה', 'על כן באתי על החתום:',
    ]);
  });

  it('the PDF draws the statement before the topics ("המפורטים מטה"), and no paraphrase remains', () => {
    const src = readFileSync(join(__dirname, '..', 'declaration-pdf.ts'), 'utf8');
    expect(src.indexOf('section(DECLARATION_HEADINGS.statement)')).toBeLessThan(src.indexOf('section(DECLARATION_HEADINGS.topics)'));
    expect(src).not.toMatch(/וכי הפרטים שמסרתי/);
    const screen = readFileSync(join(__dirname, '..', '..', '..', 'components', 'instructors', 'InstructorsClient.tsx'), 'utf8');
    expect(screen.indexOf('DECLARATION_HEADINGS.statement')).toBeLessThan(screen.indexOf('DECLARATION_HEADINGS.topics'));
  });
});

describe('paginate (a long declaration continues on another page, cut only between lines)', () => {
  it('fits on one page', () => {
    expect(paginate(700, [100, 200], 746)).toEqual([[0, 700]]);
  });
  it('cuts at the last line end that fits', () => {
    expect(paginate(1000, [300, 700, 740, 760, 900], 746)).toEqual([[0, 740], [740, 1000]]);
  });
  it('later pages may have a different height', () => {
    expect(paginate(1600, [], 800, 700)).toEqual([[0, 800], [800, 1500], [1500, 1600]]);
  });
  it('page 1 is not shortened by the top margin twice: a 9-topic declaration (content to ≈770pt) is one page', () => {
    // Live 2026-12-09: a real 9-topic declaration ended ≈766pt and was split, signature alone on page 2.
    expect(DECLARATION_PAGE.first).toBeGreaterThanOrEqual(800);
    expect(DECLARATION_PAGE.first).toBeLessThan(842);
    expect(paginate(770, [300, 600, 640], DECLARATION_PAGE.first, DECLARATION_PAGE.next)).toEqual([[0, 770]]);
  });
  it('no line end available → hard cut at the limit', () => {
    expect(paginate(1600, [], 746)).toEqual([[0, 746], [746, 1492], [1492, 1600]]);
  });
});

describe('page break before the signature block', () => {
  it('is cut above the heading glyphs, not through them (live check 2026-12-09)', async () => {
    const { SIGNATURE_BREAK_ABOVE } = await import('@/lib/briefings/declaration-pdf');
    // bold 12px heading: glyph tops reach ~10pt above the baseline
    expect(SIGNATURE_BREAK_ABOVE).toBeGreaterThanOrEqual(12);
    const src = readFileSync(join(__dirname, '..', 'declaration-pdf.ts'), 'utf8');
    expect(src).toContain('breaks.push(y - SIGNATURE_BREAK_ABOVE)');
  });
});

describe('one page whenever reasonable (owner, 2026-12-09: a 12-topic declaration came out on 2 pages)', () => {
  it('topics split into two columns from 5 topics, the right column first', async () => {
    const { topicColumns } = await import('@/lib/briefings/declaration-pdf');
    expect(topicColumns(['a', 'b', 'c', 'd'])).toEqual([['a', 'b', 'c', 'd'], []]);
    expect(topicColumns(['a', 'b', 'c', 'd', 'e'])).toEqual([['a', 'b', 'c'], ['d', 'e']]);
    const twelve = Array.from({ length: 12 }, (_, i) => `t${i}`);
    expect(topicColumns(twelve).map((c) => c.length)).toEqual([6, 6]);
  });

  it('a slightly long declaration is scaled onto one page; a very long one continues on page 2', async () => {
    const { declarationFit, MIN_FIT_SCALE } = await import('@/lib/briefings/declaration-pdf');
    expect(declarationFit(700)).toEqual({ onePage: true, scale: 1 });
    expect(declarationFit(DECLARATION_PAGE.first)).toEqual({ onePage: true, scale: 1 });
    const over = declarationFit(DECLARATION_PAGE.first * 1.1);
    expect(over.onePage).toBe(true);
    if (over.onePage) expect(over.scale).toBeCloseTo(1 / 1.1, 5);
    expect(declarationFit(DECLARATION_PAGE.first / (MIN_FIT_SCALE - 0.01))).toEqual({ onePage: false });
    expect(MIN_FIT_SCALE).toBeGreaterThanOrEqual(0.75);
  });

  it('the renderer uses both (two-column topics, fit before paginating)', () => {
    const src = readFileSync(join(__dirname, '..', 'declaration-pdf.ts'), 'utf8');
    expect(src).toContain('topicColumns(s.topics)');
    expect(src.indexOf('declarationFit(contentEnd)')).toBeGreaterThan(0);
    expect(src.indexOf('declarationFit(contentEnd)')).toBeLessThan(src.indexOf('const pages = paginate('));
  });
});
