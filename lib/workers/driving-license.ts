/**
 * רישיון נהיגה — אחד לכל עובד, ורק ב-professional_licenses (החלטת בעלים 2026-12-27).
 * לפני כן נשמר גם ב-manager_licenses: אותו עובד הופיע פעם "תקין" ופעם "פג תוקף".
 * עותק ישן שם לא מוצג ולא נספר. אותו כלל ב-DB: professional_licenses_one_driving_idx (מיגרציה 2026-12-27).
 */
export const DRIVING_LICENSE_CLASSES = [
  'רישיון נהיגה', 'רישיון נהיגה A', 'רישיון נהיגה A1', 'רישיון נהיגה A2',
  'רישיון נהיגה B', 'רישיון נהיגה C1', 'רישיון נהיגה C',
  'רישיון נהיגה CE', 'רישיון נהיגה D', 'רישיון נהיגה D1',
];

export const ONE_DRIVING_LICENSE_MESSAGE = 'לעובד כבר רשום רישיון נהיגה. לעדכון לחץ "עדכן פרטים" ברישיון הקיים, תחת "רישיונות מקצועיים".';
export const DRIVING_LICENSE_PLACE_MESSAGE = 'רישיון נהיגה נרשם תחת "רישיונות מקצועיים". רענן את הדף ונסה שוב.';

/** 'driver' — תווית באנגלית מייבוא ישן. */
export function licenseTypeLabel(type: string): string {
  return type === 'driver' ? 'רישיון נהיגה' : type;
}

export function isDrivingLicense(type: unknown): boolean {
  return typeof type === 'string' && (type.trim() === 'driver' || /^רי?שיון נהיגה/.test(type.trim()));
}
