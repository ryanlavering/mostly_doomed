// The second edition's `down`: at 0 HP a character is dying 1; a recovery check each turn makes it better or worse, and dying 4 is death. Pure, no imports.
// The table keeps its shape {s, f, st, due}: `f` is the dying value, `s` stays 0.
// Not yet: dying 2 after a critical hit, and the wounded condition, which makes the next fall worse.

const DEAD = 4;
export const fallen = dead => ({ s: 0, f: dead ? DEAD : 1, st: dead ? 'dead' : 'dying', due: false });
export const fallWords = dead => dead ? 'killed outright' : 'down and dying';
/** No die gets anybody up by itself. */
export const getsUp = () => false;
const now = f => ({ s: 0, f, st: f >= DEAD ? 'dead' : f <= 0 ? 'stable' : 'dying' });
/** A flat check against 10 + the dying value: one better or worse, two on a critical (a natural 20 or 1, or ten beyond). */
export function deathSave(x, n) {
  const dc = 10 + x.f, d = Math.max(-1, Math.min(2, (n >= dc + 10 ? 2 : n >= dc ? 1 : n <= dc - 10 ? -1 : 0) + (n === 20 ? 1 : 0) - (n === 1 ? 1 : 0)));
  return now(Math.max(0, Math.min(DEAD, x.f + (d === 2 ? -2 : d === 1 ? -1 : d === 0 ? 1 : 2))));
}
/** Damage while down: the dying value rises by `n`. */
export const hurtDown = (x, n, dead = false) => now(dead ? DEAD : Math.min(DEAD, (x.st === 'stable' ? 0 : x.f) + n));
export const blowAtZero = crit => ({ n: crit ? 2 : 1, dead: false });
/** Killed outright by one blow of twice the maximum. */
export const massive = (from, took, max) => from > 0 && took >= 2 * max;
export const stable = x => ({ ...x, f: 0, st: 'stable', due: false });
export const savesNow = x => !!x && x.st === 'dying';
/** First aid: a Medicine check against 15. */
export const tends = total => total >= 15;
export const tallyWords = ({ f }) => f >= DEAD ? 'dead' : f ? `dying ${f}` : 'no longer dying';
export const saveName = 'recovery check';
export const saveMark = x => tallyWords(x);
export const hurtWords = x => tallyWords(x);
