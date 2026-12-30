// The second edition's `threat` (docs/design/second-edition.md): a foe counts by its level against the party's, a group is the sum of its parts, and the budget is 20 a head for a moderate fight (10 trivial, 15 low, 30 severe, 40 extreme:
// near enough the parts easy .5, hard 1.5 and deadly 2 of TOUGH). Pure, no imports (src/rulesets/table.js hands it to the game).

const BY_GAP = { '-4': 10, '-3': 15, '-2': 20, '-1': 30, 0: 40, 1: 60, 2: 80, 3: 120, 4: 160 };
/** The party's level: most often everyone's; else the middle. */
export const levelOf = levels => { const l = [...(levels || [])].sort((a, b) => a - b); return l.length ? l[Math.floor(l.length / 2)] : 1; };
export const budget = levels => 20 * levels.length;
/** Five levels below is worth nothing; more than four above counts as four, and should not be met. */
export const worth = (level, levels) => { const gap = level - levelOf(levels); return gap < -4 ? 0 : BY_GAP[Math.min(4, gap)]; };
export const crowd = () => 1;
export const foe = () => true;
export const leads = () => true;
/** Two levels above the next one: it leads them. When it falls the others make a Will save (our own rule; 15 is an ordinary number for level 1). */
export const heads = (top, next) => top >= next + 2;
/** What a creature does when it is hurt: not done yet for these rules. */
export const hardy = () => null;
export const wards = () => null;
export const knacks = () => null;
export const offturn = () => null;
export const swallows = () => null;
export const auras = () => null;
/** Those at home in webs. */
export const webs = name => /\b(spider|ettercap|drider)\b/i.test(name);
export const spells = () => null;
export const MORALE = { save: 'wis', dc: 15, half: 2 };
export const SPARE = 10;
/** Nobody splits it. */
export const each = total => total;
