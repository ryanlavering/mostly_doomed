/* MD-263: the world from above, as a slanted picture: every floor at once, the ones below under the ones above, and the party's way through it as one line. Pure: numbers only; src/table/worldpane.js draws them. Docs: docs/design/chronicle.md. */
import { stepFrom } from './world.js';
import { OPPOSITE } from './entries.js';

export const TILE = 80, STEP = 112, A = .62, B = .36, THICK = 9;   // a flat tile and the way to the next; what one unit east or south is on the slant
export const HALF_W = TILE * A, HALF_H = TILE * B, ROOM = 34;   // half a slab; ROOM = for its name
/** Columns and rows without a place are left out but for a small gap. */
function squeeze(values) { const at = new Map(); let p = 0, last = null; for (const v of [...new Set(values)].sort((a, b) => a - b)) { if (last !== null) p += v - last > 1 ? 1.4 : 1; at.set(v, p); last = v; } return at; }
/** {W, H, spots: [{p, x, y (the middle of the slab)}], ghosts: the same for a floor nobody has seen under one they have, lines: [[from, to, 'way'|'stairs']], stubs: [{x, y, dx, dy, dir}], floors: [{z, x, y}]}; spots are in the order to draw them: what lies behind or below first. */
export function isoLayout(world, pad = 26) {
  const all = Object.values(world.places), byAt = new Map(all.map(p => [p.at.join(), p])), xs = squeeze(all.map(p => p.at[0])), ys = squeeze(all.map(p => p.at[1])), zs = [...new Set(all.flatMap(p => p.at[2] > 0 ? Array.from({ length: p.at[2] + 1 }, (_, z) => z) : [p.at[2]]))].sort((a, b) => b - a);
  const ghost = all.flatMap(p => Array.from({ length: Math.max(0, p.at[2]) }, (_, z) => [p.at[0], p.at[1], z]).filter(a => !byAt.has(a.join()))).filter((a, i, l) => l.findIndex(b => b.join() === a.join()) === i).map(at => ({ at, ghost: true }));   // MD-273: the floors under a place upstairs that nobody has seen yet
  const flat = [...all, ...ghost].map(p => { const u = xs.get(p.at[0]) * STEP, v = ys.get(p.at[1]) * STEP; return { p, x: (u - v) * A, y: (u + v) * B }; });
  // a floor goes down as far as it must for none of its slabs to lie under one of a higher floor
  const down = new Map(), above = [];
  for (const z of zs) { const mine = flat.filter(s => s.p.at[2] === z); let d = above.length ? down.get(zs[zs.indexOf(z) - 1]) + 40 : 0; for (const a of above) for (const s of mine) if (Math.abs(a.x - s.x) < 2 * HALF_W) d = Math.max(d, a.y - s.y + 2 * HALF_H + THICK + ROOM); down.set(z, d); for (const s of mine) { s.y += d; above.push(s); } }
  const x0 = Math.min(...flat.map(s => s.x)) - HALF_W - pad, y0 = Math.min(...flat.map(s => s.y)) - HALF_H - pad; for (const s of flat) { s.x -= x0; s.y -= y0; }
  const ghosts = flat.filter(s => s.p.ghost), spots = flat.filter(s => !s.p.ghost).sort((a, b) => a.p.at[2] - b.p.at[2] || a.y - b.y || a.x - b.x), pos = new Map(spots.map(s => [s.p.id, s])), lines = [], stubs = [], done = new Set(), D = { n: [A, -B], s: [-A, B], e: [A, B], w: [-A, -B] };
  for (const s of spots) for (const e of s.p.ways) {
    const to = byAt.get(stepFrom(s.p.at, e.dir).join()), went = e.taken || to && to.ways.some(x => x.dir === OPPOSITE[e.dir] && x.taken), stairs = e.dir === 'up' || e.dir === 'down';
    if (!went || !to) { if (!stairs && !went) stubs.push({ x: s.x, y: s.y, dx: D[e.dir][0], dy: D[e.dir][1], dir: e.dir }); continue; }
    const key = [s.p.id, to.id].sort().join(); if (!done.has(key)) { done.add(key); lines.push([s, pos.get(to.id), stairs ? 'stairs' : 'way']); }
  }
  const floors = zs.map(z => { const l = flat.filter(s => s.p.at[2] === z).sort((a, b) => a.x - b.x)[0]; return { z, x: l.x - HALF_W, y: l.y - HALF_H - 6 }; });
  return { W: Math.max(...flat.map(s => s.x)) + HALF_W + pad, H: Math.max(...flat.map(s => s.y)) + HALF_H + THICK + ROOM + pad, spots, ghosts, lines, stubs, floors };
}
/** The party's way, from the rows of the record (chronicle.js): {stops: [{id, i (the row that begins the stay), c?}], at: Map(place id -> {visits: [stop], fell: how many heroes went down there, notes: how much of the story was found there})}. Only places the world still knows. */
export function trailOf(rows, world) {
  const stops = [], at = new Map(), of = id => { if (!at.has(id)) at.set(id, { visits: [], fell: 0, notes: 0 }); return at.get(id); };
  for (const r of rows) {
    if (!r.p || !world.places[r.p]) continue;
    if (r.k === 'place') { const s = { id: r.p, i: r.i, ...(r.c === undefined ? {} : { c: r.c }) }; of(r.p).visits.push(s); if (!stops.length || stops.at(-1).id !== r.p) stops.push(s); }
    else if (r.k === 'story' && r.how !== 'level') of(r.p).notes++;
    else if (r.k === 'event' && !r.e.gone && r.e.k === 'down' && (r.e.t || '')[0] === 'c') of(r.p).fell++;
  }
  return { stops, at };
}
/** MD-270: the stops with the places a quick trip went past put back in, so that the line follows the ways and does not cut across. */
export function between(stops, world) {
  const byAt = new Map(Object.values(world.places).map(p => [p.at.join(), p])), next = p => p.ways.filter(e => e.taken).map(e => byAt.get(stepFrom(p.at, e.dir).join())).filter(Boolean), out = stops.slice(0, 1);
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1].id, b = stops[i].id, seen = new Map([[a, null]]), todo = [a]; while (todo.length && !seen.has(b)) { const x = todo.shift(); for (const n of next(world.places[x])) if (!seen.has(n.id)) { seen.set(n.id, x); todo.push(n.id); } }
    const way = []; for (let x = seen.get(b); x && x !== a; x = seen.get(x)) way.unshift({ id: x }); out.push(...way, stops[i]);
  }
  return out;
}
const GAP = 5;   // between two lines side by side
/** The way through the layout: one leg for each two places, however often they went between them (MD-271: a line for each trip hid the map; strands() shows once, twice or more): [{key: the two places, x1, y1, x2, y2, n: how often, age: of the last time, 0 (oldest) to 1}], oldest first. Drawn behind the slabs. */
export function pathOf(stops, spots) {
  const pos = new Map(spots.map(s => [s.p.id, s])), most = stops.length - 2, legs = new Map();
  stops.slice(1).forEach((b, i) => {
    const p = pos.get(stops[i].id), q = pos.get(b.id); if (!p || !q) return; const key = [p.p.id, q.p.id].sort().join(), n = ((legs.get(key) || {}).n || 0) + 1;
    legs.delete(key); legs.set(key, { key, x1: p.x, y1: p.y, x2: q.x, y2: q.y, n, age: most > 0 ? i / most : 1 });
  });
  return [...legs.values()];
}
/** MD-272 (owner, 2027-01-01: "I like seeing one vs two vs many traversals"): a leg of pathOf as the thin lines to draw: one for once, two side by side for twice, three for more. Never wider than that. */
export function strands(p) {
  const k = Math.min(3, p.n), dx = p.x2 - p.x1, dy = p.y2 - p.y1, d = Math.hypot(dx, dy) || 1;
  return Array.from({ length: k }, (_, i) => { const o = (i - (k - 1) / 2) * GAP, ox = -dy / d * o, oy = dx / d * o; return { x1: p.x1 + ox, y1: p.y1 + oy, x2: p.x2 + ox, y2: p.y2 + oy }; });
}
