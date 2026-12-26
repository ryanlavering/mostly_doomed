/* PD-348.23 (D114): monsters the party does not see. Pure. They stay on the DM's device; this works out whom they hear and where they walk.
   Hearing: a character within 60 ft on foot, or 30 ft when a closed door is between them. One who is hiding is heard only when the monster's passive Perception reaches their Stealth. */
import { kindAt, blocks } from './grid.js';
import { stepCost, stepsFrom, overlaps, sizeAt } from './path.js';

export const HEAR = 60, HEAR_DOOR = 30;
const at = (x, y) => x + ',' + y;
/** Closed doors read as open (a locked or a secret one does not). */
const doorsOpen = (m, secret) => ({ ...m, cells: m.cells.map((c, i) => c === 'D' && !secret.has(at(i % m.w, Math.floor(i / m.w))) ? 'O' : c) });
/** Feet sound travels from `from` to the nearest square of `to`, around walls; Infinity beyond `max`. */
export function soundTo(m, from, to, max) {
  const dist = new Map(), queue = [];
  for (let j = 0; j < (from.sz || 1); j++) for (let i = 0; i < (from.sz || 1); i++) { dist.set(at(from.x + i, from.y + j), 0); queue.push([from.x + i, from.y + j]); }
  for (let n = 0; n < queue.length; n++) {
    const [x, y] = queue[n], d = dist.get(at(x, y)); if (overlaps(x, y, 1, to)) return d; if (d >= max) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const k = at(x + dx, y + dy); if (dist.has(k) || blocks(kindAt(m, x + dx, y + dy))) continue; dist.set(k, d + 5); queue.push([x + dx, y + dy]); }
  }
  return Infinity;
}
export const inEarshot = (m, from, to, secret = new Set()) => soundTo(m, from, to, HEAR) <= HEAR || soundTo(doorsOpen(m, secret), from, to, HEAR_DOOR) <= HEAR_DOOR;
/** The characters it notices. `people`: [{key, x, y, sz, stealth?}]; stealth is set only for one who is hiding. */
export const notices = (m, mon, people, passive = 10, secret) => people.filter(p => (p.stealth === undefined || passive >= p.stealth) && inEarshot(m, mon, p, secret));

/** Every square it can walk to, cheapest first (Dijkstra): {x, y, ft, prev}. */
export function flood(m, mover, others, max, { squeeze = !!mover.big, D } = {}) {
  if (squeeze) {   // MD-87: also squeezed; a point carries `q` where it is
    const id = c => at(c.x, c.y) + (c.q ? 'q' : ''), start = { x: mover.x, y: mover.y, ...(mover.big ? { q: 1 } : {}), ft: 0, prev: null }, had = new Map([[id(start), start]]), rings = [[start]], all = [];
    for (let r = 0; r < rings.length; r++) for (const c of rings[r] || []) {
      if (had.get(id(c)) !== c) continue; all.push(c);
      for (const { c: cost, ...to } of stepsFrom(m, mover, c, others, { squeeze, D })) { const n = { ...to, ft: c.ft + cost, prev: c }, was = had.get(id(n)); if (n.ft > max || (was && was.ft <= n.ft)) continue; had.set(id(n), n); (rings[n.ft / 5] = rings[n.ft / 5] || []).push(n); }
    }
    return all;
  }
  const best = new Map([[at(mover.x, mover.y), 0]]), open = [{ x: mover.x, y: mover.y, ft: 0, prev: null }], out = [];
  while (open.length) {
    let b = 0; for (let i = 1; i < open.length; i++) if (open[i].ft < open[b].ft) b = i;
    const cur = open.splice(b, 1)[0]; if (cur.ft > best.get(at(cur.x, cur.y))) continue; out.push(cur);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const to = { x: cur.x + dx, y: cur.y + dy }, c = stepCost(m, mover, cur, to, others); if (c === null) continue;
      const ft = cur.ft + c, k = at(to.x, to.y); if (ft > max || (best.has(k) && best.get(k) <= ft)) continue; best.set(k, ft); open.push({ ...to, ft, prev: cur });
    }
  }
  return out;
}
export const free = (c, sz, others) => !others.some(o => overlaps(c.x, c.y, sz, o));
const beside = (c, sz, p) => overlaps(c.x - 1, c.y - 1, sz + 2, p);
/** A walk toward the nearest of `people`, at most `speed` ft. It stops at a closed door, and at the first square where `inSight(x, y, sz)` says the party sees it.
    Returns {x, y, ft, seen} (where it ends up), or null when it stays. */
export function approach(m, mover, people, speed, { others = [], secret = new Set(), inSight = () => false, D } = {}) {
  const size = c => sizeAt(mover, c), goalIn = (map, squeeze) => flood(map, mover, others, 400, { squeeze, D }).find(c => free(c, size(c), others) && people.some(p => beside(c, size(c), p))), open = doorsOpen(m, secret), big = (mover.sz || 1) > 1;
  const goal = (!mover.big && (goalIn(m) || goalIn(open))) || ((mover.big || big) && (goalIn(m, true) || goalIn(open, true))); if (!goal) return null;
  const steps = []; for (let c = goal; c.prev; c = c.prev) steps.unshift(c);
  let end = null;
  for (const c of steps) {
    if (c.ft > speed) break; const sz = size(c);
    let shut = false; for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) if (kindAt(m, c.x + i, c.y + j) === 'D') shut = true; if (shut) break;
    if (!free(c, sz, others)) continue;
    const seen = !!inSight(c.x, c.y, sz); end = { x: c.x, y: c.y, ...(c.q ? { q: 1 } : {}), ft: c.ft, seen }; if (seen) break;
  }
  return end;
}
/** Does a hidden monster act now? It has a private place in the order: its turn comes once the creature now acting has a lower initiative, or at the latest when the next round starts. Returns the round it acts for, or 0. */
export const dueRound = (r, enc) => { const passed = (enc.init[enc.order[enc.turn]] ?? 0) < r.total, last = passed ? enc.round : enc.round - 1; return r.acted < last ? last : 0; };
