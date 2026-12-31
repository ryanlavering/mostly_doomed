/* MD-237 (owner, 2026-12-31): "Keys would go to doors within some XYZ taxi radius, based on key level. Lock level maps to its skill DC." Pure.
   g.keys = [{id, lv, at: [x, y, z] | null, map, by}]: the keys the party has found, one ring for all; absent until there is one. `at` = the place of the world it was found in (map/world.js), `map` = its name, for a table without a world.
   A key opens every lock in the places within REACH steps of there, east-west plus north-south plus floors, as often as they like, without a roll and without the turn's action. */
import { houseRule } from './allow.js';

export const METALS = ['iron', 'bronze', 'silver', 'gold', 'black'], REACH = [0, 1, 2, 4, 8], LOCK_DCS = [10, 13, 16, 19, 22], KEYS_MAX = 20;
/** A find in words, and back: the level of the key it names, 0 when it is none. */
export const keyWords = lv => lv === 1 ? 'an iron key (level 1)' : `a ${METALS[lv - 1]} key (level ${lv})`;
export const keyLevel = label => 1 + METALS.indexOf((/^(?:an? )?(\w+) key\b/i.exec(String(label || '')) || ['', ''])[1].toLowerCase());
/** What a key says for itself on a sheet. */
export const keyNote = lv => lv === 1 ? 'Opens the locked doors of the place it was found in.' : `Opens locked doors up to ${REACH[lv - 1]} ${lv === 2 ? 'place' : 'places'} away from where it was found, floors included.`;
export const keyName = k => `the ${METALS[k.lv - 1]} key`;
export const levelOfDc = dc => LOCK_DCS.reduce((n, d, i) => dc >= d ? i + 1 : n, 1);

const hereOf = g => { const w = g.world, p = w && w.here && w.places[w.here]; return p ? p.at : null; };
export const steps = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0);
const fits = (g, k) => { const at = hereOf(g); return k.at && at ? steps(k.at, at) <= REACH[k.lv - 1] : !!g.map && k.map === (g.map.label || ''); };
/** The key of the ring that opens the locks of this place, the lowest that does; null when there is none. */
export const keyFor = g => houseRule(g, 'keys') !== 'on' ? null : [...(g.keys || [])].sort((a, b) => a.lv - b.lv).find(k => fits(g, k)) || null;
/** Keys among what was found just now: `g` before the op, `n` after it. */
export function noteKeys(g, n) {
  if (n.fx === g.fx || !n.fx) return n; const had = new Set([...(g.fx || []).map(f => f.id), ...(n.keys || []).map(k => k.id)]), now = n.fx.filter(f => f.kind === 'item' && !had.has(f.id) && keyLevel(f.label));
  return now.length ? { ...n, keys: [...(n.keys || []), ...now.map(f => ({ id: f.id, lv: keyLevel(f.label), at: hereOf(n), map: (n.map && n.map.label) || '', by: f.key }))].slice(-KEYS_MAX) } : n;
}
/** A ring from a snapshot, checked. */
export const cleanKeys = v => (Array.isArray(v) ? v : []).filter(k => k && typeof k === 'object' && typeof k.id === 'string' && k.id.length <= 60 && Number.isInteger(k.lv) && k.lv >= 1 && k.lv <= 5 && (k.at === null || (Array.isArray(k.at) && k.at.length === 3 && k.at.every(Number.isInteger))) && typeof k.map === 'string').map(k => ({ id: k.id, lv: k.lv, at: k.at, map: k.map.slice(0, 40), by: String(k.by || '').slice(0, 40) })).slice(-KEYS_MAX);

/** The level of a new lock: with the party's level, one more or less by chance. */
export const lockLevel = (levels, rng = Math.random) => Math.max(1, Math.min(5, 1 + Math.floor((Math.max(1, ...levels) - 1) / 4) + Math.floor(rng() * 3) - (rng() < .5 ? 1 : 0)));
/** The level of a key that turns up, or 0 for none: `locked` = there is a locked door here. Where there is none it is one that reaches further. */
export function keyRoll(locked, rng = Math.random) {
  if (rng() >= (locked ? .5 : .12)) return 0; const n = rng(), lv = n < .5 ? 1 : n < .75 ? 2 : n < .9 ? 3 : n < .97 ? 4 : 5; return locked ? lv : Math.max(2, lv);
}
