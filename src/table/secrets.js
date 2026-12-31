/* MD-236 (owner, 2026-12-31): hints to secret doors "that bots can detect to try more perception checks. Once a secret door is found the party definitely wants to get through."
   A hint is public once somebody has been told: `hunch` = [x, y] on the thing or the person that gave it, a square near the door. It goes when a door is found there.
   A door found is read off the map everybody has: a wall that has become a door. */
import { walkTo } from './sweep.js';

export const TRIES = 8, NEAR = 4;   // rounds of searching at one hint, then they let it be; a door this near to a hint is the one it spoke of
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
/** The hints nobody has got to the bottom of yet: [{id, x, y}]. */
export const hunches = g => (g.feats || []).filter(f => f.hunch).map(f => ({ id: f.id, x: f.hunch[0], y: f.hunch[1] }));
/** `feats` without the hints that a door found from the square `at` answers. */
export const answered = (feats, at) => (feats || []).map(f => { if (!f.hunch || cheb({ x: f.hunch[0], y: f.hunch[1] }, at) > NEAR) return f; const { hunch: _h, ...rest } = f; return rest; });

/** What the bots keep in mind about one map: the walls as they were, the doors that came out of them, how often they searched. */
export const newHunt = id => ({ id, cells: null, w: 0, doors: {}, tries: {}, steps: {}, next: 0, at: 0 });
/** Look at the map again: every wall that is a door now is a find. */
export function watchWalls(s, map) {
  if (s.cells && s.w === map.w && s.cells.length === map.cells.length) map.cells.forEach((c, i) => { if (s.cells[i] === 's' && 'DL'.includes(c)) s.doors[i % map.w + ',' + Math.floor(i / map.w)] = 0; });
  s.cells = map.cells; s.w = map.w; return s;
}
/** What the bots `keys` do about it now: {door: {key, x, y}} open it; {walks: [{key, path}]}; {search: [key, ...]}; null = nothing to do. Counts its own tries in `s`, so it always comes to an end. */
export function huntPlan(g, keys, meFor, s) {
  if (!g.map || !keys.length) return null; const near = to => [...keys].sort((a, b) => cheb(g.pos[a], to) - cheb(g.pos[b], to)), kind = d => g.map.cells[d.y * g.map.w + d.x];
  for (const id of Object.keys(s.doors)) {
    const [x, y] = id.split(',').map(Number), d = { x, y }, k = kind(d); if (s.doors[id]++ >= 30 || !'DO'.includes(k)) { delete s.doors[id]; continue; }   // a lock is for the search of the place, which knows about picks
    for (const key of near(d)) { const w = walkTo(g, key, meFor(key), d, k === 'D' ? 1 : 0); if (!w) continue; if (w.path.length) return { walks: [{ key, path: w.path }] }; if (k === 'D') return { door: { key, ...d } }; delete s.doors[id]; return null; }   // open, and somebody stands in it: what is in there is in sight
  }
  for (const h of hunches(g)) {
    if ((s.tries[h.id] || 0) >= TRIES || (s.steps[h.id] || 0) >= 25) continue; const there = near(h).filter(k => cheb(g.pos[k], h) <= 1), taken = [], walks = [];
    if (there.length) { s.tries[h.id] = (s.tries[h.id] || 0) + 1; return { search: there.slice(0, 3) }; }
    for (const key of near(h).slice(0, 3)) { const w = walkTo(g, key, meFor(key), h, 1, taken); if (w && w.path.length) { const e = w.path.at(-1); taken.push({ x: e.x, y: e.y, sz: g.pos[key].sz || 1 }); walks.push({ key, path: w.path }); } }
    s.steps[h.id] = (s.steps[h.id] || 0) + 1; if (walks.length) return { walks };
  }
  return null;
}
let last = 0;
export const huntNoted = (now = Date.now()) => { last = now; };
/** Have the bots been at it in the last moments? The party does not walk off meanwhile (onward.js). */
export const hunting = (now = Date.now()) => now - last < 4000;
