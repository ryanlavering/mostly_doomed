// The second edition's `down`: at 0 HP a character is dying 1; a recovery check each turn makes it better or worse, and dying 4 is death. Pure, no imports.
// The table keeps its shape {s, f, st, due}: `f` is the dying value, `s` stays 0.
// A critical hit brings to dying 2, and whoever is wounded falls that much deeper. The table keeps `wounded` for the length of a fight: after it, wounds are taken to be treated.

const DEAD = 4;
/** A critical hit makes the fall worse. */
export const critFalls = true;
/** `wounds`: how wounded they were. */
export const fallen = (dead, crit = false, wounds = 0) => { const f = dead ? DEAD : Math.min(DEAD, 1 + (crit ? 1 : 0) + (wounds || 0)); return { s: 0, f, st: f >= DEAD ? 'dead' : 'dying', due: false }; };
export const fallWords = (dead, x) => dead ? 'killed outright' : !x || x.f < 2 ? 'down and dying' : x.f >= DEAD ? 'down, and it is one time too many: dead' : `down, dying ${x.f}`;
/** Whoever stops dying is wounded, or more wounded than before. `was`, `now`: the dying state, `now` undefined = up again. The new value, or 0 for no change. */
export const wounds = (was, now, n) => was && was.st === 'dying' && (!now || now.st === 'stable') ? (n || 0) + 1 : 0;
/** No die gets anybody up by itself. */
export const getsUp = () => false;
const now = f => ({ s: 0, f, st: f >= DEAD ? 'dead' : f <= 0 ? 'stable' : 'dying' });
/** A flat check against 10 + the dying value: one better or worse, two on a critical (a natural 20 or 1, or ten beyond). */
export function deathSave(x, n) {
  const dc = 10 + x.f, d = Math.max(-1, Math.min(2, (n >= dc + 10 ? 2 : n >= dc ? 1 : n <= dc - 10 ? -1 : 0) + (n === 20 ? 1 : 0) - (n === 1 ? 1 : 0)));
  return now(Math.max(0, Math.min(DEAD, x.f + (d === 2 ? -2 : d === 1 ? -1 : d === 0 ? 1 : 2))));
}
/** Damage while down: the dying value rises by `n`; whoever had stopped dying begins anew, and the wounds count. */
export const hurtDown = (x, n, dead = false, wounds = 0) => now(dead ? DEAD : Math.min(DEAD, (x.st === 'stable' ? wounds || 0 : x.f) + n));
export const blowAtZero = crit => ({ n: crit ? 2 : 1, dead: false });
/** Killed outright by one blow of twice the maximum. */
export const massive = (from, took, max) => from > 0 && took >= 2 * max;
export const stable = x => ({ ...x, f: 0, st: 'stable', due: false });
export const savesNow = x => !!x && x.st === 'dying';
/** First aid: a Medicine check against 15. */
export const TEND_DC = 15, tends = total => total >= TEND_DC;
export const tallyWords = ({ f }) => f >= DEAD ? 'dead' : f ? `dying ${f}` : 'no longer dying';
export const saveName = 'recovery check';
export const saveMark = x => tallyWords(x);
export const hurtWords = x => tallyWords(x);
export const fateText = 'A recovery check each time: at dying 0 they live, at dying 4 they do not.', shortTally = tallyWords, MARKS = { good: 0, bad: 4 };
