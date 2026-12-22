/* PD-374: picking a lock: Dexterity, plus proficiency for those trained with thieves' tools (rogues, and the Criminal background), against the DC the DM set for the map. Pure.
   The device with the sheet sends the bonus along with the request (g/dreq `mod`); the DM's device rolls. In a fight it takes the action. */
import { abilityMod } from '../characters.js';

export const LOCK_DC = 13;
export const cleanDc = v => Number.isInteger(v) && v >= 1 && v <= 30 ? v : LOCK_DC;
export const trained = ch => /rogue/i.test((ch && ch.class) || '') || /criminal/i.test((ch && ch.background) || '');
/** The bonus from a sheet, or undefined when it is not on this device. */
export function lockBonus(bag, key) {
  const ch = ((bag && bag.characters) || []).find(c => c.id === String(key).slice(2)); if (!ch) return undefined;
  const dex = Number((ch.stats || {}).dex); return (Number.isFinite(dex) ? abilityMod(dex) : 0) + (trained(ch) ? 2 + Math.floor(((Number(ch.level) || 1) - 1) / 4) : 0);
}
