/** "אחת לחודש" / "אחת ל-3 חודשים" — never "אחת ל-חודש" (found in the live check 2026-12-09). */
export function intervalLabel(months: number): string {
  return months === 1 ? 'אחת לחודש' : `אחת ל-${months} חודשים`;
}
