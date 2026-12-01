/**
 * Owner report 2026-12-01:
 *  1. /check (and /briefings/group) had no top bar — no way back to the dashboard. Every section
 *     gets the bar from its own layout.tsx, and these two new sections had none.
 *  2. The desktop bar was crowded: only the screens stay in it; secondary actions are in ⋯.
 *  3. "הצג לא פעילים" showed active and inactive together; it now shows inactive only.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { isInView, inactiveToggleLabel } from '@/lib/lists/active-view';

const ROOT = join(__dirname, '..', '..');
const APP = join(ROOT, 'app');

/** Pages shown before sign-in or as standalone legal pages — no app bar by design. */
const NO_BAR = new Set([
  'login', 'select-company', 'legal-consent', 'about', 'accessibility', 'privacy', 'terms',
  'subprocessors', 'data-retention', '',
]);

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === 'api' || f === '__tests__' ? [] : pages(p);
    return f === 'page.tsx' ? [p] : [];
  });
}

function hasBar(page: string): boolean {
  if (/<NavBar\b/.test(readFileSync(page, 'utf8'))) return true;
  for (let d = dirname(page); d.length > APP.length; d = dirname(d)) {
    const layout = join(d, 'layout.tsx');
    if (existsSync(layout) && /<NavBar\b/.test(readFileSync(layout, 'utf8'))) return true;
  }
  return false;
}

describe('every app screen has the top bar', () => {
  const appPages = pages(APP).filter((p) => !NO_BAR.has(relative(APP, dirname(p)).split(sep)[0]));

  it.each(appPages.map((p) => relative(APP, p).split(sep).join('/')))('%s', (rel) => {
    expect(hasBar(join(APP, rel))).toBe(true);
  });

  it('includes the gate check and the group briefing', () => {
    const rels = appPages.map((p) => relative(APP, p).split(sep).join('/'));
    expect(rels).toEqual(expect.arrayContaining(['check/page.tsx', 'briefings/group/page.tsx']));
  });
});

describe('desktop bar: screens outside, actions in ⋯', () => {
  const src = readFileSync(join(ROOT, 'components', 'NavBar.tsx'), 'utf8');
  const desktop = src.slice(src.indexOf('דסקטופ (lg+)'), src.indexOf('מובייל (<lg)'));
  const menu = desktop.slice(desktop.indexOf('role="menu"'));
  const beforeMenu = desktop.slice(0, desktop.indexOf('role="menu"'));

  it('export, company users, account, feedback and sign out are only inside the ⋯ menu', () => {
    for (const label of ['יצוא נתונים', 'משתמשי החברה', 'אבטחת חשבון', 'משוב', 'יציאה']) {
      expect(menu, label).toContain(label);
    }
    for (const href of ['/submit-feedback', '/account/security', '/company/members']) {
      expect(beforeMenu, href).not.toContain(`href="${href}"`);
    }
    expect(beforeMenu).not.toMatch(/>\s*יציאה\s*</);
  });

  it('the ⋯ menu is there for every user, not only platform admins', () => {
    expect(beforeMenu).not.toMatch(/\{isAdmin && \(\s*<div className="relative" ref=\{moreRef\}/);
  });
});

describe('"הצג לא פעילים" shows inactive records only', () => {
  it('isInView', () => {
    expect([true, null, undefined, false].map((a) => isInView(a, false))).toEqual([true, true, true, false]);
    expect([true, null, undefined, false].map((a) => isInView(a, true))).toEqual([false, false, false, true]);
  });

  it('label', () => {
    expect(inactiveToggleLabel(false, 35)).toBe('הצג לא פעילים (35)');
    expect(inactiveToggleLabel(true, 35)).toBe('חזרה לפעילים');
  });

  it.each([
    'components/workers/WorkerList.tsx', 'components/vehicles/VehicleList.tsx',
    'components/heavy-equipment/HeavyEquipmentList.tsx', 'components/lifting-equipment/LiftingEquipmentList.tsx',
  ])('%s uses it for the list and the status counts', (f) => {
    const src = readFileSync(join(ROOT, f), 'utf8');
    expect(src).toMatch(/if \(!isInView\(\w+\.is_active, showInactive\)\) return false;/);
    expect(src).toContain('isInView(');
    expect(src).toContain('inactiveToggleLabel(showInactive, inactiveCount)');
    expect(src).not.toMatch(/!showInactive && /); // the old "add inactive to the list" rule
  });
});

describe('the active switch in a list row updates the list at once (2026-12-01)', () => {
  it('withActive changes only that row', async () => {
    const { withActive } = await import('@/lib/lists/active-view');
    const list = [{ id: 'a', is_active: true }, { id: 'b', is_active: true }];
    expect(withActive(list, 'b', false)).toEqual([{ id: 'a', is_active: true }, { id: 'b', is_active: false }]);
    expect(list[1].is_active).toBe(true); // not mutated
  });

  it.each([
    ['components/workers/WorkerList.tsx', "saveSnapshot('workers', next)"],
    ['components/heavy-equipment/HeavyEquipmentList.tsx', "saveSnapshot('heavy_equipment', next)"],
    ['components/lifting-equipment/LiftingEquipmentList.tsx', "saveSnapshot('lifting_equipment', next)"],
  ])('%s: the row reports a saved change to the list (and the offline copy)', (f, snapshot) => {
    const src = readFileSync(join(ROOT, f), 'utf8');
    expect(src).toContain('onActiveChange(');
    expect(src).toContain('withActive(prev, id, active)');
    expect(src).toContain(snapshot);
  });

  it('the workers row checks that the server saved it (a refused save used to look saved)', () => {
    const src = readFileSync(join(ROOT, 'components', 'workers', 'WorkerList.tsx'), 'utf8');
    expect(src).toMatch(/if \(!res\.ok\) \{ setIsActive\(!next\); return; \}/);
  });

  it.each([
    'components/workers/WorkerList.tsx', 'components/vehicles/VehicleList.tsx',
    'components/heavy-equipment/HeavyEquipmentList.tsx', 'components/lifting-equipment/LiftingEquipmentList.tsx',
  ])('%s: "חזרה לפעילים" stays when the last inactive record was reactivated', (f) => {
    expect(readFileSync(join(ROOT, f), 'utf8')).toContain('(inactiveCount > 0 || showInactive) && (');
  });
});
