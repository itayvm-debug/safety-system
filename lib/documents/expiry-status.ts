import { differenceInDays, parseISO, startOfDay } from 'date-fns';
import type { DocumentStatus } from '@/types';

/**
 * תאריך תוקף → סטטוס. תאריך שלא ניתן לפענח נחשב 'missing' (לא ניתן לאמת תוקף),
 * ולא 'valid' כפי שקרה קודם (השוואות NaN החזירו false).
 */
export function statusFromExpiry(expiryDate: string): DocumentStatus {
  const parsed = parseISO(expiryDate);
  if (Number.isNaN(parsed.getTime())) return 'missing';

  const today = startOfDay(new Date());
  const daysLeft = differenceInDays(startOfDay(parsed), today);

  if (daysLeft < 0) return 'expired';
  if (daysLeft <= 14) return 'expiring_soon';
  return 'valid';
}
