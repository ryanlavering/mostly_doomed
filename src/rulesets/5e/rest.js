// D&D 5e's `rest` (SRD 5.1): a short rest of an hour, with Hit Dice, and a long rest of eight hours; neither helps the dead or somebody still dying.
// Pure, no imports (src/rulesets/table.js hands it to the game). What a rest gives back on a sheet is the sheet's.

export const KINDS = ['long', 'short'];
/** What the two are called: on a button, and in a sentence. */
export const WORDS = { long: ['Long', 'a long rest'], short: ['Short', 'a short rest'] };
/** Nobody treats wounds with a check here (the second edition: pf2/rest.js). */
export const treats = () => 0, TREAT_DC = 0, treatDice = () => null, botTreats = () => false;
/** Why somebody cannot rest, or '': `x` = their dying state (down.js), if any. A stable one can. */
export const barred = x => x && x.st !== 'stable' ? x.st : '';
/** A long rest brings the unconscious round. */
export const wakes = kind => kind === 'long';
/** Hit Dice are spent on a short rest. */
export const spendsDice = kind => kind === 'short';
/** Whether there is a die to spend and something to heal: `i` = {left, cur, max}. */
export const diceOpen = i => !!i && i.left > 0 && i.cur < i.max;
/** A bot spends one at a time while below half its maximum HP. */
export const botSpends = i => !!i && i.left > 0 && i.cur * 2 < i.max;
/** Whether `n` dice spent for `hp` regained can be. */
export const diceOk = (n, hp) => Number.isInteger(n) && n >= 1 && n <= 20 && Number.isInteger(hp) && hp >= 0 && hp <= 999;
export const diceWords = n => `${n} Hit ${n === 1 ? 'Die' : 'Dice'}`;

const H = 3600, DAY = 24 * H, DAWN = 6 * H, DUSK = 18 * H;
/** The time when a rest taken at `t` ends (seconds since midnight of the first day). A long one begun in the evening or at night lasts at least until dawn. */
export function ends(t, kind) {
  if (kind !== 'long') return t + (kind === 'short' ? H : 0);
  const s = ((t % DAY) + DAY) % DAY, end = t + 8 * H, dawn = t - s + DAY + DAWN;
  return s >= DUSK ? Math.max(end, dawn) : end;
}
