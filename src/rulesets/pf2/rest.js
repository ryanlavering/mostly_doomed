// The second edition's `rest` (docs/design/second-edition.md, step 7; numbers: Player Core, see NOTICE.md): an hour, in which whoever is trained in Medicine treats everybody's wounds once, and a night of eight hours with the treating done before it and after it.
// Ten minutes for a patient, who cannot be treated again within the hour: so an hour does for a party of six. Pure, no imports. What a night gives back on a sheet is the sheet's (sheet.js).

export const KINDS = ['long', 'short'];
/** What the two are called: on a button, and in a sentence. */
export const WORDS = { long: ['A night', 'a night\'s rest'], short: ['An hour', 'an hour\'s rest'] };
export const barred = x => x && x.st !== 'stable' ? x.st : '';
export const wakes = kind => kind === 'long';
/** No Hit Dice here. */
export const spendsDice = () => false, diceOpen = () => false, botSpends = () => false, diceOk = () => false, diceWords = () => '';

/** How often wounds are treated during it. */
export const treats = kind => kind === 'long' ? 2 : kind === 'short' ? 1 : 0;
export const TREAT_DC = 15;
/** What the treating does by how the check came out (2 a critical success ... -1 a critical failure): {dice, harm}, or null. */
export const treatDice = deg => deg >= 2 ? { dice: '4d8' } : deg === 1 ? { dice: '2d8' } : deg === -1 ? { dice: '1d8', harm: true } : null;
/** Whether a bot lets somebody see to it: `i` = {cur, max}. A scratch is not worth the risk. */
export const botTreats = i => !!i && i.max - i.cur >= 4;

const H = 3600, DAY = 24 * H, DAWN = 6 * H, DUSK = 18 * H;
/** The time when a rest taken at `t` ends. A night begun in the evening or later lasts at least until dawn. */
export function ends(t, kind) {
  if (kind !== 'long') return t + (kind === 'short' ? H : 0);
  const s = ((t % DAY) + DAY) % DAY, end = t + 8 * H, dawn = t - s + DAY + DAWN;
  return s >= DUSK ? Math.max(end, dawn) : end;
}
