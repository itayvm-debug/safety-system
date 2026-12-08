/**
 * 2026-12-08: every briefing screen picks a declared instructor; the free-text instructor name of the
 * system flows is gone, and the PDF prints the instructor's name, ID and role.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { instructorLine } from '@/lib/briefings/instructors';

const ROOT = join(__dirname, '..', '..', '..');
const src = (p: string) => readFileSync(join(ROOT, p), 'utf8');

describe('briefing screens use the declared-instructor selector', () => {
  it.each(['components/workers/SafetyBriefingCard.tsx', 'components/briefings/GroupBriefingFlow.tsx'])('%s', (file) => {
    const s = src(file);
    expect(s).toContain('<InstructorSelect');
    expect(s).not.toMatch(/placeholder="שם מנהל העבודה \/ מנהל הבטיחות"/);
  });

  it('saveSystemBriefing sends instructor_id, not a typed name', () => {
    const s = src('lib/briefings/system-briefing.ts');
    expect(s).toContain('instructor_id: instructor.id');
    expect(s).not.toMatch(/conducted_by:\s*conductedBy/);
  });

  it('the PDF line carries name, ID and role', () => {
    expect(instructorLine({ full_name: 'מדריך', id_number: '000000018', role: 'ממונה בטיחות' }))
      .toBe('מדריך, ת.ז. 000000018, ממונה בטיחות');
  });
});
