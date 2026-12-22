/** צפייה בתמונה מוגדלת מהרשימות ומהכרטיסים (בקשת בעלים 2026-12-22). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = (p: string) => readFileSync(join(process.cwd(), 'components', p), 'utf8');

describe('צפייה בתמונות', () => {
  it.each([
    'vehicles/VehicleList.tsx', 'heavy-equipment/HeavyEquipmentList.tsx', 'lifting-equipment/LiftingEquipmentList.tsx',
    'workers/WorkerList.tsx', 'workers/SiteManagerList.tsx', 'workers/EntryCheckScreen.tsx',
  ])('%s: כל תמונה נפתחת במציג', (f) => {
    expect(src(f)).toContain('<ViewablePhoto ');
    expect(src(f)).not.toContain('<img ');
  });

  it('לחיצה על תמונה בשורה לא פותחת גם את הכרטיס, והקובץ נפתח במציג ולא בקישור', () => {
    const s = src('documents/ViewablePhoto.tsx');
    expect(s).toMatch(/preventDefault\(\); e\.stopPropagation\(\); openStoredFile\(path, title\)/);
    expect(s).not.toMatch(/window\.open|target=/);
  });

  it('כרטיס רכב: לחיצה על תמונה קיימת מציגה אותה ולא פותחת העלאה', () => {
    expect(src('vehicles/VehicleDetail.tsx')).toMatch(/if \(imageUrl && imagePath\) openStoredFile\(imagePath, title\); else fileInputRef/);
  });

  it.each(['vehicles/VehicleDetail.tsx', 'heavy-equipment/HeavyEquipmentDetail.tsx', 'lifting-equipment/LiftingEquipmentDetail.tsx'])(
    '%s: קישור "צפה בתמונה"', (f) => expect(src(f)).toContain('<ViewPhotoLink '));
});
