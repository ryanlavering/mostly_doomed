/* MD-26: how much a prize is worth, and which one (owner, 2026-12-18: rooms hold treasure, scaled to the party's level and the danger). Pure. A budget of our own, not the book's tables:
   what a prize of the scene card holds is said for a party of level 1 at Hard (40 gp); it grows with the level to the power 1.4 and with the danger, as the monsters do.
   What one takes stays a few words ("a pouch of 40 gp"): table/loot.js makes the coins and the item of them. */
import { TOUGH } from './scene.js';

const mean = l => l && l.length ? l.reduce((a, b) => a + (Number(b) || 1), 0) / l.length : 1;
/** How many times the prize of a first-level party at Hard. `tough` = the monsters' share (TOUGH). */
export const richness = (levels, tough = TOUGH.hard) => Math.max(1, mean(levels)) ** 1.4 * (tough || TOUGH.hard) / TOUGH.hard;
/** A round sum: to 5 below 100, 10 below 500, 50 below 2000, then 100. Never less than 5. */
export const round = n => { const s = n < 100 ? 5 : n < 500 ? 10 : n < 2000 ? 50 : 100; return Math.max(5, Math.round(n / s) * s); };

const upTo = (level, list) => list.filter(([from]) => level >= from).at(-1)[1];
const POTION = [[1, 'healing'], [5, 'greater healing'], [11, 'superior healing'], [17, 'supreme healing']];
const BLADE = [[1, 'a silvered dagger'], [5, 'a +1 dagger'], [11, 'a +2 dagger'], [17, 'a +3 dagger']], SHIELD = [[1, 'a +1 shield'], [11, 'a +2 shield'], [17, 'a +3 shield']];
const SCROLL = [[1, 'Shield'], [3, 'Misty Step'], [5, 'Fireball'], [7, 'Greater Invisibility'], [9, 'Hold Monster'], [11, 'Heal'], [13, 'Teleport']];
/** The prize `id` of the scene card in words. `less`: a small one, for a place cleared before or a thing in the room. */
export function prizeOf(id, { levels = [1], tough = TOUGH.hard, less = false, more = false, deep = 0 } = {}) {   // deep: floors away from the ground (MD-139): as good as for a party of that many levels more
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
/** Any prize. */
export const anyPrize = (o, rng = Math.random) => prizeOf(KINDS[Math.min(KINDS.length - 1, Math.floor(rng() * KINDS.length))], o);
