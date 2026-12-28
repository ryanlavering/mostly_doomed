// D&D 5e's `down` (SRD 5.1): at 0 HP a character is dying, with death saves, three and three. Pure, no imports (src/rulesets/table.js hands it to the game).
// A dying state is {s: successes, f: failures, st: 'dying' | 'stable' | 'dead', due: a save is to be rolled}.

/** Just fallen; `dead` = killed outright. */
export const fallen = dead => ({ s: 0, f: dead ? 3 : 0, st: dead ? 'dead' : 'dying', due: false });
/** What is said of somebody who has just fallen: '<name> is ...'. */
export const fallWords = dead => dead ? 'killed outright' : 'down and dying';
/** A natural 20 on a death save: up at once with 1 HP. */
export const getsUp = n => n === 20;
/** Any other die: 10 or more is a success, less a failure, a 1 two failures. Three of a kind settle it. */
export function deathSave(x, n) {
  const s = x.s + (n >= 10 ? 1 : 0), f = Math.min(3, x.f + (n === 1 ? 2 : n < 10 ? 1 : 0));
  return { s, f, st: s >= 3 ? 'stable' : f >= 3 ? 'dead' : 'dying' };
}
/** Damage while down: `n` failures (two from a critical hit), all of them when `dead`. It ends being stable. */
export function hurtDown(x, n, dead = false) {
  const was = x.st === 'stable' ? { s: 0, f: 0 } : x, f = dead ? 3 : Math.min(3, was.f + n);
  return { s: was.s, f, st: f >= 3 ? 'dead' : 'dying' };
}
/** What a blow does to somebody at 0 HP: one failure, two from a critical hit, and death when the damage reaches the maximum. */
export const blowAtZero = (crit, dmg, max) => ({ n: crit ? 2 : 1, dead: !!(max && dmg >= max) });
/** The blow that drops: killed outright when what is left over reaches the maximum. `from` = HP before it. */
export const massive = (from, took, max) => from > 0 && took - from >= max;
/** Made stable: no more saves. */
export const stable = x => ({ ...x, st: 'stable', due: false });
/** Whether a save is to be rolled at the start of this creature's turn. */
export const savesNow = x => !!x && x.st === 'dying';
/** A Wisdom (Medicine) check that makes somebody dying stable. */
export const TEND_DC = 10, tends = total => total >= TEND_DC;
/** '1 success, 2 failures'. */
export const tallyWords = ({ s, f }) => `${s} success${s === 1 ? '' : 'es'}, ${f} failure${f === 1 ? '' : 's'}`;
/** What the roll is called, what it comes to on the badge, and what a blow while down is told as. */
export const saveName = 'death save';
export const saveMark = ({ s, f }, n) => n >= 10 ? `${s} of 3` : `${f} of 3 failed`;
export const hurtWords = ({ f }) => `${f} failed death save${f === 1 ? '' : 's'}`;
/** No such thing as being wounded, and a critical hit makes no fall worse. */
export const wounds = () => 0, critFalls = false;
/** What is said while the fallen are left to their fate, one's count in short, and how many marks a card shows for good and bad. */
export const fateText = 'Three good death saves and they live; three bad ones and they do not.', shortTally = ({ s, f }) => `${s} good, ${f} bad`, MARKS = { good: 3, bad: 3 };
