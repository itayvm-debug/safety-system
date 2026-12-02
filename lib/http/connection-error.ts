/**
 * The message for a request that failed without a usable answer (the network dropped, or the
 * server answered something that is not the expected JSON).
 *
 * Owner requirement 2026-12-02: never a vague "שגיאת תקשורת". Say what happened and what to do.
 * File uploads have their own, more specific messages (lib/uploads/client-upload.ts).
 */
export function connectionErrorMessage(): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'אין חיבור לאינטרנט — הפעולה לא בוצעה. בדוק את הקליטה ונסה שוב.';
  }
  return 'הפעולה לא הושלמה — לא התקבלה תשובה תקינה מהשרת. נסה שוב בעוד רגע.';
}
