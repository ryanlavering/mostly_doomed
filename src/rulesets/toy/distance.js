// The made-up `toy` set's `distance` (?debug only): squares are counted along the grid, so a diagonal step is two of them. Difficult terrain costs double. Pure, no imports.

export const feet = (dx, dy) => (Math.abs(dx) + Math.abs(dy)) * 5;
export const alternates = () => false;
export const step = (diagonal, hard) => (diagonal ? 10 : 5) * (hard ? 2 : 1);
export const squeeze = () => null;
