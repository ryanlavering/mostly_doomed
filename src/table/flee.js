/* PD-366: where a badly hurt bot runs. Pure. Walking distance decides, not the straight line: beyond an open door or round a corner is far from a foe that has to walk there, and the corner of a closed room is not.
   Closed doors are no way out: a bot cannot open one. */
import { stepCost, stepsFrom, overlaps, sizeAt, fits } from '../map/path.js';
import { kindAt } from '../map/grid.js';
import { gap } from './range.js';

const HORIZON = 120, FAR = 200, UNSEEN = 60;   // feet: how far ahead to look, the distance of a foe that cannot get there, and what an unexplored edge is worth
/** Every cell a footprint can walk to within `max` feet: 'x,y' -> {x, y, ft, prev}. */
export function walks(map, mover, others = [], max = HORIZON, D = undefined) {
  if (mover.big) return squeezedWalks(map, mover, others, max, D);
  const at = new Map(), start = {x: mover.x, y: mover.y, ft: 0, prev: null}, rings = [[start]];
  at.set(start.x + ',' + start.y, start);
  for (let r = 0; r < rings.length; r++) for (const c of rings[r] || []) {
    if (at.get(c.x + ',' + c.y) !== c) continue;   // a cheaper way was found since
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const to = {x: c.x + dx, y: c.y + dy}, cost = stepCost(map, mover, c, to, others, '555', 0, D); if (cost === null) continue;
      const ft = c.ft + cost, k = to.x + ',' + to.y, had = at.get(k); if (ft > max || (had && had.ft <= ft)) continue;
      const n = {...to, ft, prev: c}; at.set(k, n); (rings[ft / 5] = rings[ft / 5] || []).push(n);
    }
  }
  return at;
}
/** MD-87: the same for one that is squeezed in now: its cells carry `q` where it still is. */
function squeezedWalks(map, mover, others, max, D) {
  const id = c => c.x + ',' + c.y + (c.q ? 'q' : ''), start = {x: mover.x, y: mover.y, q: 1, ft: 0, prev: null}, had = new Map([[id(start), start]]), rings = [[start]], at = new Map();
  for (let r = 0; r < rings.length; r++) for (const c of rings[r] || []) {
    if (had.get(id(c)) !== c) continue; if (!at.has(c.x + ',' + c.y)) at.set(c.x + ',' + c.y, c);
    for (const {c: cost, ...to} of stepsFrom(map, mover, c, others, {D})) { const n = {...to, ft: c.ft + cost, prev: c}, was = had.get(id(n)); if (n.ft > max || (was && was.ft <= n.ft)) continue; had.set(id(n), n); (rings[n.ft / 5] = rings[n.ft / 5] || []).push(n); }
  }
  return at;
}
const unseenNext = (map, c) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = c.x + dx, y = c.y + dy; if (x >= 0 && y >= 0 && x < map.w && y < map.h && kindAt(map, x, y) === 'u') return true; } return false; };
/** The way out for `me` (a footprint) from `foes` (footprints): {path, ft}, 'safe' when no foe can walk to it within two moves, or null when cornered (nowhere better by more than a square).
    Only cells it reaches before every foe count, so it does not run past one to a door behind it.
    `friends` (footprints): for a rescued captive, who stays near the party and never heads for unexplored ground (run 9, 024); `pull`: how much each foot away from them counts. */
export function wayOut(map, me, foes, others = [], friends = null, pull = 2, D = undefined) {
  const mine = walks(map, me, others, HORIZON, D), theirs = foes.map(f => walks(map, f, [], FAR, D));
  const reach = c => Math.min(...theirs.map((w, i) => { let d = FAR; for (const n of [c, {x: c.x + 1, y: c.y}, {x: c.x - 1, y: c.y}, {x: c.x, y: c.y + 1}, {x: c.x, y: c.y - 1}]) { const h = w.get(n.x + ',' + n.y); if (h) d = Math.min(d, h.ft + (n === c ? 0 : 5)); } return Math.max(d, gap({...c, sz: me.sz}, foes[i], D)); }));
  const worth = c => reach(c) + (friends ? -pull * Math.min(...friends.map(f => gap({...c, sz: me.sz}, f, D)), FAR) : unseenNext(map, c) ? UNSEEN : 0), here = mine.get(me.x + ',' + me.y), now = worth(here);
  let best = null, bw = now + 5;
  for (const c of mine.values()) {
    if (c === here || others.some(o => overlaps(c.x, c.y, sizeAt(me, c), o))) continue;
    const r = reach(c); if (c.ft >= r || (friends && unseenNext(map, c))) continue;
    const w = worth(c); if (w > bw || (best && w === bw && c.ft < best.ft)) { best = c; bw = w; }
  }
  if (!best) return reach(here) > 60 ? 'safe' : null;
  const path = []; for (let n = best; n.prev; n = n.prev) path.push({x: n.x, y: n.y, ...(n.q ? {q: 1} : {})});
  return {path: path.reverse(), ft: best.ft};
}
/** MD-264: hemmed in and badly hurt, with nowhere the foes could not follow: the square within `ft` (the walk after a Disengage) where the fewest of them can be beside `me` after their next move, or null when that is no fewer than now.
    A square counts as many foes as can get next to it, and no more than there is room for. Among equals the one nearest to a friend, then the farthest from the foes. */
export function breakOut(map, me, foes, others = [], friends = [], ft = 30, D = undefined) {
  const sz = me.sz || 1, near = (c, f) => gap({...c, sz}, f, D) <= 5, now = foes.filter(f => near(me, f)).length; if (now < 2) return null;
  const theirs = foes.map(f => ({f, at: walks(map, f, [], f.spd || 30, D)})), full = c => others.some(o => overlaps(c.x, c.y, sizeAt(me, c), o));
  const threat = c => {
    let n = 0, room = 0; const ring = []; for (let y = c.y - 1; y <= c.y + sz; y++) for (let x = c.x - 1; x <= c.x + sz; x++) if ((x < c.x || x >= c.x + sz || y < c.y || y >= c.y + sz) && !friends.some(o => overlaps(x, y, 1, o))) { ring.push(x + ',' + y); if (fits(map, x, y, 1)) room++; }
    for (const {f, at} of theirs) if (near(c, f) || ((f.sz || 1) > 1 ? [...at.values()].some(q => near(c, {...f, x: q.x, y: q.y})) : ring.some(k => at.has(k)))) n++;
    return Math.min(n, room);
  };
  let best = null;
  for (const c of walks(map, me, others, ft, D).values()) {
    if (!c.ft || full(c) || foes.some(f => near(c, f))) continue;
    const n = threat(c); if (n >= now || (best && n > best.n)) continue;
    const pal = Math.min(FAR, ...friends.map(o => gap({...c, sz}, o, D))), far = Math.min(...foes.map(f => gap({...c, sz}, f, D)));
    if (!best || n < best.n || pal < best.pal || (pal === best.pal && far > best.far)) best = {c, n, pal, far};
  }
  if (!best) return null; const path = []; for (let q = best.c; q.prev; q = q.prev) path.push({x: q.x, y: q.y, ...(q.q ? {q: 1} : {})});
  return {path: path.reverse(), ft: best.c.ft};
}
