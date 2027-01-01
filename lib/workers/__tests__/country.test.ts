import { describe, expect, it } from 'vitest';
import { citizenshipField, countryGroupKey, groupByCountry } from '../country';

const w = (full_name: string, is_foreign_worker: boolean, citizenship: string | null = null) => ({ full_name, is_foreign_worker, citizenship });

describe('workers by country', () => {
  it('keeps the owner order, sorts by name inside a group and hides empty groups', () => {
    const groups = groupByCountry([
      w('דוד', true, 'סודן'), w('בני', true, 'תאילנד'), w('גד', true, 'ירדן'), w('תמר', false), w('אבי', false),
      w('חן', true), w('לי', true, 'נפאל'), w('איגור', true, 'רוסיה'), w('אבא', true, 'אריתריאה'),
    ]);
    expect(groups.map((g) => [g.label, g.workers.map((x) => x.full_name)])).toEqual([
      ['ישראל', ['אבי', 'תמר']], ['רוסיה', ['איגור']], ['ירדן', ['גד']], ['תאילנד', ['בני']],
      ['אפריקה', ['אבא', 'דוד']], ['מדינות אחרות', ['לי']], ['עובדים זרים בלי ארץ', ['חן']],
    ]);
  });

  it('every Israeli is in one group, whatever is stored', () => {
    expect(countryGroupKey(w('א', false, 'ירדן'))).toBe('israel');
    expect(groupByCountry([w('א', false)])).toHaveLength(1);
  });

  it('a typed country is kept and shown under other countries; one letter is refused', () => {
    expect(citizenshipField(' פרו ')).toEqual({ ok: true, value: 'פרו' });
    expect(countryGroupKey(w('א', true, 'פרו'))).toBe('other');
    expect(citizenshipField('א').ok).toBe(false);
    expect(citizenshipField('')).toEqual({ ok: true, value: null });
  });
});
