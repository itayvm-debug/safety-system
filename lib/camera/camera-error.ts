/**
 * Why the camera did not open, in words the user can act on (QA round 2026-12-15).
 * Before: always "לא ניתן לגשת למצלמה. אנא בדוק הרשאות." — also when the device has no camera,
 * the camera is busy, or the site itself blocked it (the Permissions-Policy bug fixed the same day).
 */
export const CAMERA_MESSAGES = {
  denied: 'אין הרשאה למצלמה. אשר גישה למצלמה בהגדרות הדפדפן (סמל המנעול ליד כתובת האתר) ונסה שוב, או העלה תמונה מהגלריה.',
  noCamera: 'לא נמצאה מצלמה במכשיר הזה. העלה תמונה מקובץ במקום.',
  busy: 'המצלמה תפוסה על ידי אפליקציה אחרת (למשל שיחת וידאו). סגור אותה ונסה שוב.',
  unsupported: 'הדפדפן הזה לא מאפשר צילום מתוך האתר. העלה תמונה מהגלריה במקום.',
  other: 'לא ניתן להפעיל את המצלמה. נסה שוב, או העלה תמונה מהגלריה.',
} as const;

export function cameraErrorMessage(err: unknown): string {
  if (typeof navigator !== 'undefined' && !navigator.mediaDevices?.getUserMedia) return CAMERA_MESSAGES.unsupported;
  const name = typeof err === 'object' && err !== null && 'name' in err ? String((err as { name: unknown }).name) : '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return CAMERA_MESSAGES.denied;
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') return CAMERA_MESSAGES.noCamera;
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return CAMERA_MESSAGES.busy;
  return CAMERA_MESSAGES.other;
}
