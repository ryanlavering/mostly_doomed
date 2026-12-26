// D&D 5e's `distance` (SRD 5.1) on a grid of 5 ft squares: a diagonal counts as a square, or every second one as two (the 5-10-5 rule of the movement settings, diag '5105'). Difficult terrain costs double.
// Pure, no imports (src/rulesets/table.js hands it to the game).

/** Feet for `dx` by `dy` squares, counted in a straight line with every diagonal as a square. */
export const feet = (dx, dy) => Math.max(Math.abs(dx), Math.abs(dy)) * 5;
/** Whether this setting prices diagonals by turns: then a path search has to know how many came before. */
export const alternates = diag => diag === '5105';
/** Feet of a step taken while squeezing through a place one size too small: every foot costs one more. `ft`: the step's price as it is, `plain`: on open floor. null = nobody squeezes. */
export const squeeze = (ft, plain) => ft + plain;
/** Feet of one step to a next square. `diagN` = diagonals already taken this turn; `hard` = difficult terrain. null when it cannot be priced. */
export function step(diagonal, hard, diag, diagN) {
  const base = diagonal && diag === '5105' && (diagN + 1) % 2 === 0 ? 10 : 5;
  return hard ? base * 2 : base;
}
