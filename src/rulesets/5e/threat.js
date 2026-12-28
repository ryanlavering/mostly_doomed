// D&D 5e's `threat` (SRD 5.1): how big a fight a party can take, and what each foe counts for in it. `cr` is a number here (src/map/scene.js reads "1/4"). Pure, no imports (src/rulesets/table.js hands it to the game).

const MEDIUM_XP = {1: 50, 2: 100, 3: 150, 4: 250, 5: 500, 6: 600, 7: 750, 8: 1000, 9: 1100, 10: 1200};   // per-character medium encounter budget (SRD 5.1 thresholds)
const CR_XP = {0: 10, 0.125: 25, 0.25: 50, 0.5: 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400};
/** What the party can take on at medium difficulty. */
export const budget = levels => levels.reduce((n, l) => n + (MEDIUM_XP[Math.max(1, Math.min(10, l | 0))] || 50), 0);
/** What one foe counts for; `levels`: the party's (no matter in 5e). */
export const worth = cr => CR_XP[cr] ?? 0;
/** Groups count for more than the sum of their parts. */
export const crowd = n => n <= 1 ? 1 : n === 2 ? 1.5 : n <= 6 ? 2 : n <= 10 ? 2.5 : 3;
/** Is it a foe at all, and one that may lead? */
export const foe = cr => cr >= .125;
export const leads = cr => cr >= .5;
/** Does one of `top` lead others of `next` at most: twice the foe, and more than a pushover. */
export const heads = (top, next) => leads(top) && worth(top) >= 2 * worth(next);
/** Holding one's nerve when the leader falls: the save, its number, and how much harder with half of them down. */
export const MORALE = { save: 'wis', dc: 10, half: 2 };
/** A boss keeps at least this much of the budget for its helpers. */
export const SPARE = 50;
/** What a fight of that worth brings each of n. */
export const each = (total, n) => total / n;
