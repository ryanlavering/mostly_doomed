/* MD-171: sneak rooms (owner, 2026-12-29: "sneak rooms where they spot an enemy first and try to creep by"). When the enemies there come into view they have noticed nobody yet, and the party votes: creep by, or attack (flight.js, `quiet`).
   That a room is one stays on the DM's device until then; so do what the monsters' ears are worth, and who failed by how much. */
import { usable } from './windows.js';
import { houseRule } from './allow.js';
import { voters } from './flight.js';
import { nearestWay } from './fleebot.js';
import { ranFrom } from './journey.js';
import { activeKey, isMonsterKey, isOut } from './encounter.js';
import { rollCheck } from './exam.js';
import { creeping } from './quiet.js';
import { host } from './host.js';
import { loadLocal, showWay, sharpest } from '../map/mappane.js';

export const SNEAK_AFTER = 2, SNEAK_CHANCE = 1 / 8;   // fights before the first and between two of them; how likely a new scene is one
const KEY = t => 'md.table.sneak.' + ((t.meta && t.meta.roomId) || 'x');
const load = t => { try { return JSON.parse(localStorage.getItem(KEY(t)) || '{}') || {}; } catch { return {}; } };
const keep = (t, r) => { try { localStorage.setItem(KEY(t), JSON.stringify(r)); } catch {} };

/** Is the next scene one? Pure; draws a number only when one may come. */
export const sneakDue = (g, last = null, rng = Math.random) => houseRule(g, 'sneak') === 'on' && (g.combats | 0) >= SNEAK_AFTER && (last === null || (g.combats | 0) - last >= SNEAK_AFTER) && rng() < SNEAK_CHANCE;
export const sneakNow = (t, g, rng) => sneakDue(g, load(t).last ?? null, rng);
export function sneakLaid(t, g, on) { const r = load(t); if (on) keep(t, { last: g.combats | 0, map: g.map.label }); else if (r.map !== undefined) keep(t, { last: r.last }); }
/** The fight there begins: the party is asked, once. */
export function tickSneak(t, g) {
  if (!g.enc || g.enc.phase !== 'combat' || !g.map) return false; const r = load(t); if (r.map === undefined || r.map !== g.map.label) return false;
  keep(t, { last: r.last }); return Object.keys(g.pos).some(k => isMonsterKey(k) && !isOut(g, k)) && !!t.submit('g/quiet', {});
}

let look = { id: '', n: 0 }; const TRIES = 8;
/** The way past them: another one than they came in by, when it can be walked to; the ground up to it is shown to the party first. undefined: not on the board yet, ask again. null: none, not even back. */
export function wayPast(t, g) {
  const l = loadLocal(t) || {}, on = usable(g, l.entries), back = () => nearestWay(g, on, !!(g.map.mood && g.map.mood.out), ranFrom(t)), id = `${g.map.label}:${g.enc.n}`;
  if (look.id !== id) { const way = l.cells && l.w === g.map.w && l.h === g.map.h ? nearestWay({ ...g, map: l }, on.slice(1)) : null; look = { id, n: 0, way }; if (way) showWay(t, voters(g).map(k => g.pos[k]), way); }
  if (!look.way) return back();
  return nearestWay(g, on.filter(e => e.x === look.way.x && e.y === look.way.y)) || (++look.n < TRIES ? undefined : back());
}
/** Whoever's turn it is while they creep by rolls Stealth, once, before anything else. Who equals the sharpest ears is heard, as when hiding. */
export function tickCreep(t, g, rng = Math.random) {
  if (!creeping(g) || !g.enc || g.enc.phase !== 'combat' || g.halt) return false; const k = activeKey(g); if (!k || k[0] !== 'c' || !voters(g).includes(k) || (g.flight.crept || {})[k] !== undefined) return false;
  const pd = host(), cid = k.slice(2), own = ((pd && pd.bag && pd.bag.characters) || []).some(c => c.id === cid), card = (Object.values(g.cards).find(c => c.card.cid === cid) || { card: {} }).card;
  const total = own ? rollCheck(pd.bag, k, 'stealth', rng).total : 1 + Math.floor(rng() * 20) + (Number(card.init) || 0);   // somebody else's sheet: their card says how quick they are
  return !!t.submit('g/creep', { key: k, total, ok: total > sharpest(t, g, k) });
}
