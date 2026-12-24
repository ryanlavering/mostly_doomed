/* PD-374: picking a lock: Dexterity, plus proficiency for those trained with thieves' tools (rogues, and the Criminal background), against the DC of that lock: its own when the DM set one, else the map's. Pure.
   The device with the sheet sends the bonus along with the request (g/dreq `mod`); the DM's device rolls. In a fight it takes the action. */
import { modOf, profOf } from '../characters.js';

export const LOCK_DC = 13;
export const cleanDc = v => Number.isInteger(v) && v >= 1 && v <= 30 ? v : LOCK_DC;
/** The DCs of single locks, {'x,y': dc}, checked. */
export const cleanLocks = v => Object.fromEntries(Object.entries(v && typeof v === 'object' && !Array.isArray(v) ? v : {}).filter(([k, n]) => /^\d{1,2},\d{1,2}$/.test(k) && Number.isInteger(n) && n >= 1 && n <= 30).slice(0, 200));
/** The DC of the lock at x,y on the DM's own map. */
export const dcAt = (m, x, y) => cleanDc(((m && m.lockDcs) || {})[x + ',' + y] ?? (m && m.lockDc));
/** What a stored map says about its locks: only what is set. */
export const lockPart = j => { const l = cleanLocks(j && j.lockDcs); return {...(j && j.lockDc ? {lockDc: cleanDc(j.lockDc)} : {}), ...(Object.keys(l).length ? {lockDcs: l} : {})}; };
/** PD-431: how much harder a lock gets after each failed pick (a common table ruling); the DM's own setting, 0 turns it off. */
export const LOCK_STEP_KEY = 'md.table.lockstep';
export const lockStep = () => { let v = null; try { v = localStorage.getItem(LOCK_STEP_KEY); } catch {} const n = v === null || v === '' ? 2 : Number(v); return Number.isInteger(n) && n >= 0 && n <= 10 ? n : 2; };
export const trained = ch => /rogue/i.test((ch && ch.class) || '') || /criminal/i.test((ch && ch.background) || '');
/** The bonus from a sheet, or undefined when it is not on this device. */
export function lockBonus(bag, key) {
  const ch = ((bag && bag.characters) || []).find(c => c.id === String(key).slice(2)); if (!ch) return undefined;
  return (modOf(ch, 'dex') || 0) + (trained(ch) ? profOf(ch) || 0 : 0);   // the sheet's own reading: a score is {base, ...}, not a number (run 15 friction 002)
}
