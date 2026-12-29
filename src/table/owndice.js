/* MD-16: faces thrown by hand, used as the random numbers of a roll that is made in code (docs/design/dice-mat.md). The roll stays the same code:
   face f of a die of s sides is (f - .5) / s, taken in the order the roll draws. With nothing thrown the numbers come from the roll's own source. */
let queue = [];
export const nextFace = rng => queue.length ? queue.shift() : rng();
/** Run `run()` (synchronous) with `faces` as the first numbers drawn; `dice` are the sides, in the same order. */
export function withFaces(dice, faces, run) {
  const was = queue; queue = faces.map((f, i) => (f - .5) / dice[i]);
  try { return run(); } finally { queue = was; }
}
/** How a total came about, for the mat: "12 + 5"; of two d20 only the thrown faces, as the rules pick the one that counts. */
export function sumWords(dice, faces, total) {
  const pair = dice.filter(s => s === 20).length > 1; if (pair) return `thrown: ${faces.join(' and ')}`;
  const rest = total - faces.reduce((a, b) => a + b, 0), many = faces.length > 6 ? String(total - rest) : faces.join(' + '); return rest ? `${many} ${rest < 0 ? '−' : '+'} ${Math.abs(rest)}` : faces.length > 1 ? many : '';
}
export const MAT_SIDES = [4, 6, 8, 10, 12, 20, 100];
/** Can the mat throw these? 1 to 12 of its dice; anything else is rolled in code. */
export const throwable = dice => Array.isArray(dice) && dice.length >= 1 && dice.length <= 12 && dice.every(s => MAT_SIDES.includes(s));
/** The sides of "2d8+3" in order: [8, 8]; [] when it is no such roll. */
export const sidesOfRoll = s => { const m = /^\s*(\d+)d(\d+)\s*([+-]\s*\d+)?\s*$/.exec(String(s || '')); return m ? Array(Math.min(99, +m[1])).fill(+m[2]) : []; };
/** "2d20 + 1d4" for a list of sides. */
export const diceWords = dice => { const n = new Map(); for (const s of dice) n.set(s, (n.get(s) || 0) + 1); return [...n].map(([s, c]) => `${c}d${s}`).join(' + '); };
