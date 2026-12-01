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

/**
 * The list after a row's active switch was saved (2026-12-01): the row leaves the current view
 * and the header counts change at once — before, they changed only after a page refresh.
 */
export function withActive<T extends { id: string; is_active?: boolean | null }>(list: T[], id: string, active: boolean): T[] {
  return list.map((item) => (item.id === id ? { ...item, is_active: active } : item));
}
