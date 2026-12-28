// The made-up `toy` set's `down` (?debug only): at 0 HP a creature is simply out. No saves, nothing more happens to it, and it stays out until somebody heals it. Pure, no imports.
// The table keeps its shape {s, f, st, due}: 'stable' is its word for somebody who lies there and rolls nothing.

export const fallen = dead => ({ s: 0, f: 0, st: dead ? 'dead' : 'stable', due: false });
export const fallWords = dead => dead ? 'killed outright' : 'out of the fight';
export const getsUp = () => false;
export const deathSave = x => x;
export const hurtDown = x => x;
export const blowAtZero = () => ({ n: 0, dead: false });
export const massive = () => false;
export const stable = x => ({ ...x, st: 'stable', due: false });
export const savesNow = () => false;
export const TEND_DC = 0, tends = () => false;
export const tallyWords = () => '';
export const saveName = '', saveMark = () => '', hurtWords = () => '';
/** No such thing as being wounded, and a critical hit makes no fall worse. */
export const wounds = () => 0, critFalls = false;
/** What is said while the fallen are left to their fate, one's count in short, and how many marks a card shows for good and bad. */
export const fateText = 'Three good death saves and they live; three bad ones and they do not.', shortTally = ({ s, f }) => `${s} good, ${f} bad`, MARKS = { good: 3, bad: 3 };
