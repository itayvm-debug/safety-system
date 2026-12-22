/**
 * ביטוח חובה של כלי צמ"ה — "לא נדרש" (החלטת בעלים 2026-12-22): לחלק מהכלים הביטוח הוא חלק
 * מביטוח האתר / החברה. רק צמ"ה — לרכבים ביטוח חובה נשאר חובה תמיד.
 * ברירת המחדל: נדרש. הסימון לא מוחק קובץ או תאריך. הסטטוס רק ב-getHeavyMandatoryInsuranceStatus.
 */
export function validateInsuranceRequiredWrite(body: Record<string, unknown>):
  | { ok: true; required: boolean | undefined }
  | { ok: false; error: string } {
  const v = body.mandatory_insurance_required;
  if (v === undefined) return { ok: true, required: undefined };
  if (typeof v !== 'boolean') return { ok: false, error: 'לא ברור אם הביטוח נדרש — רענן את הדף ונסה שוב.' };
  return { ok: true, required: v };
}
