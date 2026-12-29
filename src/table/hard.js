/* MD-170: hard rooms (owner, 2026-12-29): now and then a new scene holds far more enemies than usual, and far better loot. When the fight begins the party votes: run at once, or try their luck (flight.js, `big`).
   That a room is one stays on the DM's device until the fight there begins. */
import { houseRule } from './allow.js';

export const HARD_AFTER = 3, HARD_CHANCE = 1 / 8, HARD_LEAST = 5, HARD_MOST = 10;   // fights before the first and between two of them; how likely a new scene is one; how many enemies it aims for
const KEY = t => 'md.table.hard.' + ((t.meta && t.meta.roomId) || 'x');
const load = t => { try { return JSON.parse(localStorage.getItem(KEY(t)) || '{}') || {}; } catch { return {}; } };
const keep = (t, r) => { try { localStorage.setItem(KEY(t), JSON.stringify(r)); } catch {} };

/** The part of the medium budget its monsters may use: twice the usual, but never more than 1.5 budgets on top. */
export const hardShare = tough => Math.min(tough * 2, tough + 1.5);
/** Is the next scene one? `last`: how many fights the table had when the last one was laid out. Pure; draws a number only when one may come. */
export const hardDue = (g, last = null, rng = Math.random) => houseRule(g, 'hard') === 'on' && (g.combats | 0) >= HARD_AFTER && (last === null || (g.combats | 0) - last >= HARD_AFTER) && rng() < HARD_CHANCE;
export const hardNow = (t, g, rng) => hardDue(g, load(t).last ?? null, rng);
/** A new scene is laid out on this map: a hard one, or not (then one the party never fought in is forgotten: two places may have the same name). */
export function hardLaid(t, g, hard) { const r = load(t); if (hard) keep(t, { last: g.combats | 0, map: g.map.label }); else if (r.map !== undefined) keep(t, { last: r.last }); }
/** The fight there begins: the party is asked, once. */
export function tickHard(t, g) {
  if (!g.enc || g.enc.phase !== 'combat' || !g.map) return false; const r = load(t); if (r.map === undefined || r.map !== g.map.label) return false;
  keep(t, { last: r.last }); return !!t.submit('g/overwhelm', {});
}
