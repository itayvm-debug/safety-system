/**
 * סוג כלי צמ"ה — סיווג מובנה (heavy_equipment.equipment_kind). החלטת בעלים 2026-12-20:
 * "אישור תנועה משטרת ישראל" חובה לכל כלי צמ"ה חוץ ממשאית, ומשאית מזוהה רק לפי הסוג הזה —
 * לעולם לא לפי חיפוש המילה "משאית" בתיאור.
 * הקודים נאכפים גם ב-DB (CHECK על heavy_equipment.equipment_kind,
 * supabase/proposed/2026-12-20-police-traffic-permit/02_apply.sql).
 * null = לא סווג → נחשב כלי רגיל (האישור נדרש).
 */
export interface EquipmentKind {
  code: string;
  label: string;
}

export const EQUIPMENT_KINDS: readonly EquipmentKind[] = [
  { code: 'excavator', label: 'מחפר / באגר' },
  { code: 'backhoe', label: 'מחפרון (JCB)' },
  { code: 'mini_excavator', label: 'מיני מחפר / מיני זחל' },
  { code: 'skid_steer', label: 'מעמיס קטן (בובקט)' },
  { code: 'loader', label: 'שופל / יעה אופני' },
  { code: 'roller', label: 'מכבש' },
  { code: 'forklift', label: 'מלגזה' },
  { code: 'telehandler', label: 'מעמיס טלסקופי' },
  { code: 'trailer', label: 'נגרר / מכונה נגררת' },
  { code: 'truck', label: 'משאית' },
  { code: 'other', label: 'אחר' },
];

export const TRUCK_KIND = 'truck';

export function equipmentKind(code: string | null | undefined): EquipmentKind | null {
  if (!code) return null;
  return EQUIPMENT_KINDS.find((k) => k.code === code) ?? null;
}

export function isEquipmentKindCode(v: unknown): v is string {
  return typeof v === 'string' && EQUIPMENT_KINDS.some((k) => k.code === v);
}

/** אישור תנועה משטרת ישראל חל על הכלי — כל כלי חוץ ממשאית (גם כלי שלא סווג). */
export function policePermitApplies(code: string | null | undefined): boolean {
  return code !== TRUCK_KIND;
}

/**
 * ולידציה לכתיבת equipment_kind מהלקוח. undefined = לא נשלח (לא משנים).
 * '' / null = ניקוי הסיווג.
 */
export function validateEquipmentKindWrite(
  body: Record<string, unknown>,
): { ok: true; kind: string | null | undefined } | { ok: false; error: string } {
  if (!('equipment_kind' in body) || body.equipment_kind === undefined) return { ok: true, kind: undefined };
  const v = body.equipment_kind;
  if (v === null || v === '') return { ok: true, kind: null };
  if (!isEquipmentKindCode(v)) return { ok: false, error: 'סוג הכלי שנבחר לא מוכר — בחר סוג מהרשימה.' };
  return { ok: true, kind: v };
}
