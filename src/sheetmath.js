import { floorFor } from './magicitems.js';
// Pure sheet arithmetic shared by characters.js and effects.js (kept apart so the two do not import each other).
export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
/** The score for one ability: a plain number (older files) or {base, bonus}. */
export function scoreOf(ch, key) {
  const v = ch && ch.stats ? ch.stats[key] : undefined;
  const own = typeof v === 'number' ? v : (v && typeof v === 'object') ? (+v.base || 0) + (+v.bonus || 0) : 10;
  return Math.max(own, floorFor(ch, key));   // Gauntlets of Ogre Power and friends raise a score, never lower it
}
export const abilityMod = score => Math.floor((score - 10) / 2);
// MD-52: in a beast's form (Wild Shape) Strength, Dexterity and Constitution are the beast's own
export const modOf = (ch, key) => abilityMod(ch && ch.form && Number.isInteger(ch.form[key]) ? ch.form[key] : scoreOf(ch, key));
export const profFor = level => 2 + Math.floor((Math.max(1, Math.min(20, level | 0)) - 1) / 4);
export const levelOf = ch => (ch && isInt(ch.level, 1, 20)) ? ch.level : 1;
export const profOf = ch => (ch && isInt(ch.prof, 0, 10)) ? ch.prof : profFor(levelOf(ch));
