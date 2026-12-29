/* PD-345 / PD-339: line of sight on the square grid. Pure (no DOM, no pretty_dice imports beyond grid kinds): what a token standing at (x, y) can see.
   Walls, closed and locked doors, and secret doors block a line; open doors, cover, water and rough ground do not. A blocking cell is itself seen (you see the wall that stops you). */
import { kindAt } from './grid.js';

const BLOCK = new Set(['s', 'D', 'L']);
/** Cells on the line from a to b (inclusive both ends), Bresenham. */
export function line(ax, ay, bx, by) {
  const out = []; let x = ax, y = ay; const dx = Math.abs(bx - ax), dy = Math.abs(by - ay), sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1; let err = dx - dy;
  for (;;) { out.push([x, y]); if (x === bx && y === by) break; const e2 = 2 * err; if (e2 > -dy) { err -= dy; x += sx; } if (e2 < dx) { err += dx; y += sy; } }
  return out;
}
/** The set of 'x,y' strings a viewer at (x, y) sees within `radius` cells. `secret` is a Set of 'x,y' cells that read as walls. */
export function visibleCells(map, x, y, {radius = 12, secret = new Set()} = {}) {
  // MD-160: the same view is asked for many times over (the light, the fog, the bots, each drawing). Remembered by what the map holds, as a map is changed in place. Do not change the Set you get.
  const key = `${x},${y},${radius}|${secret.size ? [...secret].sort().join(' ') : ''}|${map.w}x${map.h}|${Array.isArray(map.cells) ? map.cells.join('') : map.cells}`;
  let o = views.get(key); if (o) { views.delete(key); views.set(key, o); return o; }
  o = lookAround(map, x, y, radius, secret); views.set(key, o); if (views.size > 160) views.delete(views.keys().next().value); return o;
}
const views = new Map();   // the last ones used stay
function lookAround(map, x, y, radius, secret) {
  const seen = new Set([x + ',' + y]), blocked = (cx, cy) => BLOCK.has(kindAt(map, cx, cy)) || secret.has(cx + ',' + cy);
  for (let ty = Math.max(0, y - radius); ty <= Math.min(map.h - 1, y + radius); ty++) for (let tx = Math.max(0, x - radius); tx <= Math.min(map.w - 1, x + radius); tx++) {
    if ((tx - x) ** 2 + (ty - y) ** 2 > radius * radius || seen.has(tx + ',' + ty)) continue;
    const l = line(x, y, tx, ty); let ok = true;
    for (let i = 1; i < l.length - 1; i++) if (blocked(l[i][0], l[i][1])) { ok = false; break; }
    if (ok) seen.add(tx + ',' + ty);
  }
  return seen;
}
/** Cells the party knows but does not see now: 'x,y' strings (PD-348.23). Fog is not among them. */
export function outOfSight(map, viewers, opts) {
  const out = new Set(); if (!viewers.length) return out; const now = seenByAll(map, viewers, opts);
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) { const c = x + ',' + y; if (kindAt(map, x, y) !== 'u' && !now.has(c)) out.add(c); }
  return out;
}
/** Everything any of the viewers ({x, y, sz}) sees; a larger token looks from its middle cell. */
export function seenByAll(map, viewers, opts) {
  const all = new Set();
  for (const v of viewers) { const sz = v.sz || 1; for (const c of visibleCells(map, v.x + Math.floor((sz - 1) / 2), v.y + Math.floor((sz - 1) / 2), opts)) all.add(c); }
  return all;
}
