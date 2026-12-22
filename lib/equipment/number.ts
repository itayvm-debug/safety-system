/** "12-345-67" and "1234567" are the same licence number. Values without digits are compared as text. */
export function sameEquipmentNumber(a: string | null | undefined, b: string | null | undefined): boolean {
  const norm = (s: string | null | undefined) => {
    const t = (s ?? '').trim();
    return t.replace(/[\s\-.]/g, '').toLowerCase();
  };
  const x = norm(a);
  return x !== '' && x === norm(b);
}
