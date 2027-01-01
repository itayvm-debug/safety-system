/**
 * אישור שב"כ (החלטת בעלים 2027-01-01). עד אז התוקף היה כתוב בהערות, בלי מעקב.
 * עוקבים רק אחרי עובד שנרשם לו אישור: המערכת לא יודעת ממי הוא נדרש, ולכן עובד בלי רשומה אינו ליקוי.
 * - אין תאריך → חסר. התאריך עבר → פג תוקף, גם בלי קובץ.
 * - תאריך בתוקף בלי קובץ סרוק → אזהרה (צהוב), לא חוסם: האישור קיים, רק לא הועלה.
 */
import type { Document, DocumentStatus } from '@/types';
import { statusFromExpiry } from '@/lib/documents/expiry-status';

export const SHABAK_PERMIT = 'shabak_permit';
export const SHABAK_PERMIT_LABEL = 'אישור שב"כ';

type PermitDoc = Pick<Document, 'file_url' | 'expiry_date' | 'is_required'>;

export function getShabakPermitStatus(doc: PermitDoc | null | undefined): DocumentStatus {
  if (!doc || doc.is_required === false) return 'not_required';
  if (!doc.expiry_date) return 'missing';
  const byDate = statusFromExpiry(doc.expiry_date);
  return byDate === 'valid' && !doc.file_url ? 'expiring_soon' : byDate;
}

export function shabakPermitProblem(doc: PermitDoc | null | undefined): string {
  if (doc?.expiry_date && !doc.file_url && statusFromExpiry(doc.expiry_date) === 'valid') {
    return `${SHABAK_PERMIT_LABEL} בתוקף, חסר קובץ סרוק`;
  }
  return SHABAK_PERMIT_LABEL;
}
