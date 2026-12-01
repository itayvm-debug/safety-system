/**
 * Active / inactive view of the workers, vehicles, heavy-equipment and lifting-equipment lists.
 *
 * Owner report 2026-12-01: pressing "הצג לא פעילים" showed active and inactive together. The
 * button now switches the list to inactive records only ("חזרה לפעילים" switches back).
 * Archived records are never in these lists (the APIs leave them out).
 */
export function isInView(isActive: boolean | null | undefined, showInactive: boolean): boolean {
  const active = isActive !== false;
  return showInactive ? !active : active;
}

export function inactiveToggleLabel(showInactive: boolean, inactiveCount: number): string {
  return showInactive ? 'חזרה לפעילים' : `הצג לא פעילים (${inactiveCount})`;
}
