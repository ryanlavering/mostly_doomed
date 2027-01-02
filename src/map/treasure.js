/* MD-26: how much a prize is worth, and which one (owner, 2026-12-18: rooms hold treasure, scaled to the party's level and the danger). Pure. A budget of our own, not the book's tables:
   what a prize of the scene card holds is said for a party of level 1 at Hard (40 gp); it grows in step with the level (MD-288: to the power 1.4 it made a party of level 15 rich beyond use) and with the danger.
   What one takes stays a few words ("a pouch of 40 gp"): table/loot.js makes the coins and the item of them. */
import { TOUGH } from './scene.js';

const mean = l => l && l.length ? l.reduce((a, b) => a + (Number(b) || 1), 0) / l.length : 1;
/** How many times the prize of a first-level party at Hard. `tough` = the monsters' share (TOUGH). */
export const richness = (levels, tough = TOUGH.hard) => Math.max(1, mean(levels)) * (tough || TOUGH.hard) / TOUGH.hard;
/** A round sum: to 5 below 100, 10 below 500, 50 below 2000, then 100. Never less than 5. */
export const round = n => { const s = n < 100 ? 5 : n < 500 ? 10 : n < 2000 ? 50 : 100; return Math.max(5, Math.round(n / s) * s); };

/** The sums in the words of a find ("a pouch of 40 gp", "a cup worth 100 gp") at a rule set's worth of coins (reward.COIN); below one gold piece in silver, below one silver in copper. */
export const inCoins = (words, coin = 1) => coin === 1 ? words : String(words).replace(/\b(\d+) (cp|sp|gp|pp)\b/g, (_, n, c) => { const cp = Math.max(1, Math.round(n * { cp: 1, sp: 10, gp: 100, pp: 1000 }[c] * coin)); return cp >= 100 ? `${Math.round(cp / 100)} gp` : cp >= 10 ? `${Math.round(cp / 10)} sp` : `${cp} cp`; });

const upTo = (level, list) => list.filter(([from]) => level >= from).at(-1)[1];
const POTION = [[1, 'healing'], [5, 'greater healing'], [11, 'superior healing'], [17, 'supreme healing']];
const BLADE = [[1, 'a silvered dagger'], [5, 'a +1 dagger'], [11, 'a +2 dagger'], [17, 'a +3 dagger']], SHIELD = [[1, 'a +1 shield'], [11, 'a +2 shield'], [17, 'a +3 shield']];
const SCROLL = [[1, 'Shield'], [3, 'Misty Step'], [5, 'Fireball'], [7, 'Greater Invisibility'], [9, 'Hold Monster'], [11, 'Heal'], [13, 'Teleport']];
/** The prize `id` of the scene card in words. `less`: a small one, for a place cleared before or a thing in the room. */
export const prizeOf = (id, o = {}) => inCoins(prize(id, o), o.coin);
function prize(id, { levels = [1], tough = TOUGH.hard, less = false, more = false, deep = 0 } = {}) {   // deep: floors away from the ground (MD-139): as good as for a party of that many levels more
    // more: what a boss guards (MD-60)
  const k = richness(levels, tough) * (more ? 1.5 : 1), level = Math.floor(mean(levels)), later = level + deep + (more ? 4 : 0), gp = n => `a pouch of ${round(n * k)} gp`, potion = upTo(level + deep, POTION);
  switch (id) {
    case 'coins': return gp(less ? 20 : 40);
    case 'potion': return less ? gp(15) : `${more ? '2 potions' : 'a potion'} of ${potion}`;
    case 'dagger': return less ? level < 5 ? 'a dagger' : 'a silvered dagger' : upTo(later, BLADE);
    case 'scroll': return less ? gp(15) : `a scroll of ${upTo(later, SCROLL)}`;
    case 'cup': return less ? `a silver cup worth ${round(40 * k)} gp` : `a jeweled cup worth ${round(100 * k)} gp`;
    case 'shield': return less ? gp(20) : upTo(later, SHIELD);
    default: return less ? `a potion of ${potion}` : `${more ? 3 : 2} potions of ${potion}`;   // 'potions'
  }
}
export const KINDS = ['coins', 'potion', 'dagger', 'scroll', 'cup', 'shield', 'potions'];
/** MD-236: what lies in a secret room: [an item, something worth money], far better than a boss guards; one time in eight something for the end of the game, whatever the level. */
const RELICS = ['a +3 longsword', 'a +3 greatsword', 'a +3 longbow', 'a +3 shield', 'a crown worth 1000 gp', 'a dragon\'s egg of gold worth 1500 gp'];
export function vaultPrizes(o = {}, rng = Math.random) {
  const any = l => l[Math.floor(rng() * l.length)], best = { ...o, more: true, tough: (o.tough || TOUGH.hard) * 4, deep: (o.deep || 0) + 3 };
  return [rng() < 1 / 8 ? inCoins(any(RELICS), o.coin) : prizeOf(any(['dagger', 'shield', 'scroll', 'potions']), best), prizeOf(any(['coins', 'cup', 'cup']), best)];
}
/** Any prize. */
export const anyPrize = (o, rng = Math.random) => prizeOf(KINDS[Math.min(KINDS.length - 1, Math.floor(rng() * KINDS.length))], o);
