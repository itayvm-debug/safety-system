/** חיפוש לפי מספר עובד (2026-12-22). נתונים פיקטיביים בלבד. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { matchesWorker } from '../entry-check';
import { exactEmployeeNumberFirst, isEmployeeNumberConflict } from '../employee-number';
import type { WorkerWithDocuments } from '@/types';

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const w = (over: Partial<WorkerWithDocuments>) => ({ full_name: 'x', national_id: null, passport_number: null, id_number: null, phone: null, ...over }) as WorkerWithDocuments;

describe('חיפוש לפי מספר עובד', () => {
  it('בדיקת כניסה: מספר מלא, חלקי, ומספר של ספרה אחת (רק התאמה מדויקת)', () => {
    expect(matchesWorker(w({ employee_number: '1042' }), '1042')).toBe(true);
    expect(matchesWorker(w({ employee_number: '1042' }), '104')).toBe(true);
    expect(matchesWorker(w({ employee_number: '7' }), '7')).toBe(true);
    expect(matchesWorker(w({ employee_number: '71' }), '7')).toBe(false);
    expect(matchesWorker(w({ employee_number: null }), '1042')).toBe(false);
  });

  it('התאמה מדויקת מופיעה ראשונה, שאר הסדר נשמר', () => {
    const list = [{ id: 'a', employee_number: '412' }, { id: 'b', employee_number: null }, { id: 'c', employee_number: '12' }];
    expect(exactEmployeeNumberFirst(list, '12').map((x) => x.id)).toEqual(['c', 'a', 'b']);
    expect(exactEmployeeNumberFirst(list, '')).toBe(list);
  });

  it('התנגשות באינדקס של מספר העובד נבדלת מכפילות ת"ז/דרכון', () => {
    expect(isEmployeeNumberConflict({ code: '23505', message: 'duplicate key value violates unique constraint "workers_company_employee_number_unique"' })).toBe(true);
    expect(isEmployeeNumberConflict({ code: '23505', message: 'workers_company_passport_unique' })).toBe(false);
  });

  it.each([
    'components/workers/WorkerList.tsx', 'components/workers/SiteManagerList.tsx',
    'components/export/ExportWizard.tsx', 'lib/briefings/group.ts',
  ])('%s מחפש גם לפי מספר עובד', (f) => {
    expect(src(f)).toMatch(/matchesSearch\([^;]*employee_number/);
  });

  it('השדה בטופס העריכה, בעובד חדש ובכרטיס', () => {
    for (const f of ['WorkerForm', 'NewWorkerWizard', 'WorkerDetail']) expect(src(`components/workers/${f}.tsx`)).toMatch(/employee_number/);
  });
});
