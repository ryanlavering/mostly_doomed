// The second edition's `distance`: the first diagonal is 5 ft, the second 10, and so on. Difficult terrain costs 5 ft more a square. Pure, no imports.

export function feet(dx, dy) { const a = Math.abs(dx), b = Math.abs(dy), lo = Math.min(a, b); return (Math.max(a, b) + Math.floor(lo / 2)) * 5; }
/** Always by turns, whatever the table's movement setting for 5e says. */
export const alternates = () => true;
export const squeeze = () => null;
export const step = (diagonal, hard, diag, diagN) => (diagonal && ((diagN || 0) + 1) % 2 === 0 ? 10 : 5) + (hard ? 5 : 0);
