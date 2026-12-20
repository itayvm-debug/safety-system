/**
 * אישור תנועה משטרת ישראל לכלי צמ"ה (החלטת בעלים 2026-12-20) — מנוע הסטטוס המרכזי.
 * חובה לכל כלי (קיים וחדש) חוץ ממשאית; משאית מזוהה רק לפי equipment_kind; "לא נדרש" = אפור,
 * בלי ליקוי ובלי השפעה על הכלי. כל המסכים (כרטיס, רשימה, דשבורד, /issues, פעמון, דוח שבועי,
 * ייצוא) עוברים דרך getHeavyEquipmentStatus / buildHeavyEquipmentIssues — נבדקים כאן ובחיווט.
 * נתונים פיקטיביים בלבד.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { addDays, format } from 'date-fns';
import type { HeavyEquipment } from '@/types';
import {
  getPolicePermitStatus,
  getHeavyEquipmentStatus,
  getVehicleStatus,
  getLiftingEquipmentStatus,
  STATUS_COLORS,
} from '@/lib/documents/status';
import { buildHeavyEquipmentIssues, buildAllIssues } from '@/lib/documents/issues';
import { getHeavyEquipmentIssueLines } from '@/lib/export/generatePdf';
import {
  EQUIPMENT_KINDS, policePermitApplies, validateEquipmentKindWrite, isEquipmentKindCode,
} from '@/lib/compliance/equipment-kinds';
import { POLICE_PERMIT_LABEL, validatePolicePermitWrite } from '@/lib/compliance/police-permit';

const day = (n: number) => format(addDays(new Date(), n), 'yyyy-MM-dd');
const root = process.cwd();
const src = (p: string) => readFileSync(join(root, p), 'utf8');

/** כלי שכל המסמכים האחרים שלו תקינים — רק אישור התנועה משתנה בין הבדיקות. */
function machine(overrides: Partial<HeavyEquipment> = {}): HeavyEquipment {
  return {
    id: 'he-1', company_id: 'c1', description: 'מכבש משולב', license_number: '117525',
    image_url: null, license_file_url: 'lic.pdf', license_expiry: day(200),
    insurance_file_url: null, insurance_expiry: null, inspection_file_url: null, inspection_expiry: null,
    subcontractor_id: null, subcontractor: null, project_name: null,
    is_active: true, is_archived: false, archived_at: null, archived_by: null,
    manufacturer: null, machine_identifier: null, safe_working_load: null, power_type: null,
    heavy_equipment_insurances: [{ id: 'i1', company_id: 'c1', heavy_equipment_id: 'he-1', insurance_type: 'ביטוח חובה', file_url: 'ins.pdf', expiry_date: day(200), created_at: '', updated_at: '' } as never],
    created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}
const permitIssue = (eq: HeavyEquipment) => buildHeavyEquipmentIssues(eq).find((i) => i.id.endsWith('-police-permit'));

describe('תחולה', () => {
  it('כלי קיים מלפני המיגרציה (בלי שדות האישור) — חסר, והכלי אדום', () => {
    const eq = machine();
    expect(getPolicePermitStatus(eq)).toBe('missing');
    expect(getHeavyEquipmentStatus(eq)).toBe('missing');
    expect(permitIssue(eq)).toMatchObject({ status: 'missing', problem: POLICE_PERMIT_LABEL });
  });

  it('כלי חדש (ברירת המחדל של ה-DB: נדרש) בלי אישור — חסר', () => {
    const eq = machine({ police_permit_required: true, police_permit_file_url: null, police_permit_expiry: null });
    expect(getPolicePermitStatus(eq)).toBe('missing');
    expect(getHeavyEquipmentStatus(eq)).toBe('missing');
  });

  it('משאית (equipment_kind=truck) פטורה אוטומטית: לא נדרש, בלי ליקוי, הכלי תקין', () => {
    const truck = machine({ equipment_kind: 'truck' });
    expect(getPolicePermitStatus(truck)).toBe('not_required');
    expect(permitIssue(truck)).toBeUndefined();
    expect(getHeavyEquipmentStatus(truck)).toBe('valid');
    expect(policePermitApplies('truck')).toBe(false);
  });

  it('משאית מזוהה רק לפי הסוג — לא לפי המילה "משאית" בתיאור', () => {
    const byName = machine({ description: 'משאית וולוו', equipment_kind: null });
    expect(getPolicePermitStatus(byName)).toBe('missing');
    for (const k of EQUIPMENT_KINDS.filter((k) => k.code !== 'truck')) {
      expect(policePermitApplies(k.code)).toBe(true);
    }
    expect(policePermitApplies(null)).toBe(true);
    // אין חיפוש טקסט חופשי של "משאית" בקוד הכלל
    for (const f of ['lib/compliance/equipment-kinds.ts', 'lib/documents/status.ts']) {
      expect(src(f)).not.toMatch(/description[^\n]*משאית|includes\(['"]משאית/);
    }
  });

  it('לא חל על רכבים ועל ציוד הרמה', () => {
    for (const fn of ['getVehicleStatus', 'getLiftingEquipmentStatus', 'getEquipmentInspectionStatus']) {
      const body = src('lib/documents/status.ts').split(`export function ${fn}`)[1].split('\nexport ')[0];
      expect(body).not.toMatch(/police|PolicePermit/);
    }
    const liftingIssues = src('lib/documents/issues.ts').split('export function buildLiftingEquipmentIssues')[1].split('\nexport ')[0];
    expect(liftingIssues).not.toMatch(/police|PolicePermit/);
    const vehicleIssues = src('lib/documents/issues.ts').split('export function buildVehicleIssues')[1].split('\nexport ')[0];
    expect(vehicleIssues).not.toMatch(/police|PolicePermit/);
    expect(typeof getVehicleStatus).toBe('function');
    expect(typeof getLiftingEquipmentStatus).toBe('function');
  });
});

describe('סטטוסים', () => {
  it('אישור תקף — ירוק, בלי ליקוי', () => {
    const eq = machine({ police_permit_file_url: 'p.pdf', police_permit_expiry: day(120) });
    expect(getPolicePermitStatus(eq)).toBe('valid');
    expect(permitIssue(eq)).toBeUndefined();
    expect(getHeavyEquipmentStatus(eq)).toBe('valid');
  });

  it('קובץ בלי תאריך — חסר (אין תוקף אוטומטי)', () => {
    expect(getPolicePermitStatus(machine({ police_permit_file_url: 'p.pdf', police_permit_expiry: null }))).toBe('missing');
  });

  it('תאריך בלי קובץ — חסר', () => {
    expect(getPolicePermitStatus(machine({ police_permit_file_url: null, police_permit_expiry: day(120) }))).toBe('missing');
  });

  it('פג תוקף — אדום, והכלי אדום', () => {
    const eq = machine({ police_permit_file_url: 'p.pdf', police_permit_expiry: day(-1) });
    expect(getPolicePermitStatus(eq)).toBe('expired');
    expect(getHeavyEquipmentStatus(eq)).toBe('expired');
    expect(permitIssue(eq)?.status).toBe('expired');
  });

  it('עומד לפוג לפי הסף הקיים (≤14 יום) — צהוב, והכלי צהוב', () => {
    const eq = machine({ police_permit_file_url: 'p.pdf', police_permit_expiry: day(14) });
    expect(getPolicePermitStatus(eq)).toBe('expiring_soon');
    expect(getHeavyEquipmentStatus(eq)).toBe('expiring_soon');
    expect(getPolicePermitStatus(machine({ police_permit_file_url: 'p.pdf', police_permit_expiry: day(15) }))).toBe('valid');
  });

  it('האישור נכנס לפי סדר החומרה: רישיון פג גובר על אישור שעומד לפוג', () => {
    const eq = machine({ license_expiry: day(-3), police_permit_file_url: 'p.pdf', police_permit_expiry: day(5) });
    expect(getHeavyEquipmentStatus(eq)).toBe('expired');
  });
});

describe('"לא נדרש"', () => {
  it('סימון "לא נדרש" — אפור, בלי ליקוי, בלי השפעה על הכלי, גם כשאין קובץ או כשפג', () => {
    for (const data of [{}, { police_permit_file_url: 'p.pdf', police_permit_expiry: day(-30) }]) {
      const eq = machine({ police_permit_required: false, ...data });
      expect(getPolicePermitStatus(eq)).toBe('not_required');
      expect(STATUS_COLORS.not_required).toContain('gray');
      expect(permitIssue(eq)).toBeUndefined();
      expect(getHeavyEquipmentStatus(eq)).toBe('valid');
    }
  });

  it('ביטול הסימון מחזיר את הדרישה — הקובץ והתאריך שנשמרו קובעים שוב', () => {
    const kept = { police_permit_file_url: 'p.pdf', police_permit_expiry: day(-2) };
    const off = machine({ police_permit_required: false, ...kept });
    const on = { ...off, police_permit_required: true };
    expect(getPolicePermitStatus(off)).toBe('not_required');
    expect(getPolicePermitStatus(on)).toBe('expired');
    expect(on.police_permit_file_url).toBe('p.pdf');
  });
});

describe('שינויים בכרטיס — הסטטוס מחושב מחדש מיד', () => {
  const base = machine({ police_permit_file_url: 'old.pdf', police_permit_expiry: day(90) });

  it('החלפת קובץ — נשאר תקין עם הקובץ החדש', () => {
    const replaced = { ...base, police_permit_file_url: 'new.pdf' };
    expect(getPolicePermitStatus(replaced)).toBe('valid');
  });

  it('מחיקת קובץ (התאריך נשאר) — חסר', () => {
    const deleted = { ...base, police_permit_file_url: null };
    expect(getPolicePermitStatus(deleted)).toBe('missing');
    expect(getHeavyEquipmentStatus(deleted)).toBe('missing');
  });

  it('שינוי תאריך בלבד — מתקף לעומד לפוג ולפג', () => {
    expect(getPolicePermitStatus({ ...base, police_permit_expiry: day(3) })).toBe('expiring_soon');
    expect(getPolicePermitStatus({ ...base, police_permit_expiry: day(-3) })).toBe('expired');
  });

  it('הדשבורד ו-/issues (buildAllIssues) והייצוא משתקפים מיד מהנתונים העדכניים', () => {
    const missing = machine();
    const fixed = machine({ police_permit_file_url: 'p.pdf', police_permit_expiry: day(100) });
    const count = (eq: HeavyEquipment) => buildAllIssues([], [], [eq], [], []).filter((i) => i.problem === POLICE_PERMIT_LABEL).length;
    expect(count(missing)).toBe(1);
    expect(count(fixed)).toBe(0);
    expect(count({ ...fixed, police_permit_required: false, police_permit_file_url: null })).toBe(0);
    expect(getHeavyEquipmentIssueLines(missing)).toContain(`חסר: ${POLICE_PERMIT_LABEL}`);
    expect(getHeavyEquipmentIssueLines(fixed)).not.toContain(`חסר: ${POLICE_PERMIT_LABEL}`);
  });
});

describe('ולידציה בשרת', () => {
  it('סוג כלי: רק קוד מהרשימה; ריק = ניקוי; לא נשלח = לא משנים', () => {
    expect(validateEquipmentKindWrite({})).toEqual({ ok: true, kind: undefined });
    expect(validateEquipmentKindWrite({ equipment_kind: '' })).toEqual({ ok: true, kind: null });
    expect(validateEquipmentKindWrite({ equipment_kind: 'truck' })).toEqual({ ok: true, kind: 'truck' });
    expect(validateEquipmentKindWrite({ equipment_kind: 'משאית' }).ok).toBe(false);
    expect(isEquipmentKindCode(7)).toBe(false);
  });

  it('תאריך תפוגה ו"לא נדרש"', () => {
    expect(validatePolicePermitWrite({ police_permit_expiry: '2027-02-30' }).ok).toBe(false);
    expect(validatePolicePermitWrite({ police_permit_expiry: '04-2026' }).ok).toBe(false);
    expect(validatePolicePermitWrite({ police_permit_expiry: '' })).toEqual({ ok: true, expiry: null, required: undefined });
    expect(validatePolicePermitWrite({ police_permit_required: 'false' }).ok).toBe(false);
    expect(validatePolicePermitWrite({ police_permit_expiry: '2027-03-01', police_permit_required: false }))
      .toEqual({ ok: true, expiry: '2027-03-01', required: false });
  });

  it('קודי סוג הכלי זהים ל-CHECK במיגרציה', () => {
    const sql = src('supabase/proposed/2026-12-20-police-traffic-permit/02_apply.sql');
    const list = sql.match(/equipment_kind IN\s*\(([^)]*)\)/)![1];
    const codes = [...list.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    expect(codes).toEqual(EQUIPMENT_KINDS.map((k) => k.code));
  });

  it('המיגרציה: בלי GRANT, ברירת מחדל "נדרש", בדיקת תקינות ו-rollback שמסרב למחוק נתונים', () => {
    const apply = src('supabase/proposed/2026-12-20-police-traffic-permit/02_apply.sql');
    expect(apply).not.toMatch(/\bGRANT\b/i);
    expect(apply).toMatch(/police_permit_required boolean NOT NULL DEFAULT true/);
    expect(apply).toMatch(/safedoc_health_check/);
    expect(src('supabase/proposed/2026-12-20-police-traffic-permit/04_rollback.sql')).toMatch(/RAISE EXCEPTION/);
  });
});

describe('חיווט — כל המקומות משתמשים במנוע', () => {
  it('הכרטיס מחשב את סטטוס האישור רק דרך getPolicePermitStatus ומסתיר אותו למשאית', () => {
    const ui = src('components/heavy-equipment/HeavyEquipmentDetail.tsx');
    expect(ui).toMatch(/getPolicePermitStatus\(/);
    expect(ui).toMatch(/policePermitApplies\(eq\.equipment_kind\)/);
    expect(ui).toMatch(/police_permit_required: eq\.police_permit_required === false/);
  });

  it('אחרי מחיקת קובץ אזור ההעלאה מתאפס — לא מציג קובץ שנמחק (נמצא בבדיקה החיה)', () => {
    const card = src('components/heavy-equipment/HeavyEquipmentDetail.tsx').split('function EquipmentFileCard')[1];
    expect(card).toMatch(/if \(res\.ok\) \{ setZoneKey\(\(k\) => k \+ 1\); onFileDeleted\(\); \}/);
    expect(card).toMatch(/<FileUploadZone\s+key=\{zoneKey\}/);
    // מחיקת קובץ לא מנקה את התאריך במסך — השרת שומר אותו (תאריך בלי קובץ = חסר)
    expect(src('components/heavy-equipment/HeavyEquipmentDetail.tsx')).toMatch(/setEq\(\(prev\) => \(\{ \.\.\.prev, \[section\.fileField\]: null \}\)\)/);
  });

  it('קובץ האישור: הרשאת צפייה, שם הורדה, רשימת הפניות ומחיקת כלי', () => {
    expect(src('lib/storage/authorize.ts')).toMatch(/h\.police_permit_file_url === path/);
    expect(src('lib/storage/download-name.ts')).toMatch(/police_permit_file_url === path\) return \[equipmentName\(e\), POLICE_PERMIT_LABEL/);
    expect(src('lib/storage/file-paths.ts')).toMatch(/table: 'heavy_equipment', column: 'police_permit_file_url'/);
    expect(src('app/api/heavy-equipment/[id]/route.ts')).toMatch(/existing\.police_permit_file_url as string \| null,\n\s+\.\.\./);
  });

  it('ייצוא Excel ו-PDF מציגים את סטטוס האישור מהמנוע', () => {
    expect(src('lib/export/generateExcel.ts')).toMatch(/getPolicePermitStatus\(eq\)/);
    expect(src('lib/export/generatePdf.ts')).toMatch(/getPolicePermitStatus\(eq\)/);
  });
});
