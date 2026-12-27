/* MD-102: light on the square grid. Pure. A map can be dark (mood.dark: a cave, a mine, a crypt); there one sees what is lit, what lies within one's darkvision, and what one can touch.
   A lamp = {x, y, sz, bright, dim}, a viewer = {x, y, sz, dv}: distances in squares. What light a rule set knows is in src/rulesets/<id>/light.js. */
import { visibleCells, line } from './los.js';
import { kindAt } from './grid.js';

const BLOCK = new Set(['s', 'D', 'L']);   // as in los.js

const mid = v => { const h = Math.floor(((v.sz || 1) - 1) / 2); return [v.x + h, v.y + h]; };
/** Every lit square: Map 'x,y' -> 2 (bright) or 1 (dim). Walls stop light as they stop eyes. */
export function litCells(map, lamps, secret = new Set()) {
  const out = new Map();
  for (const l of lamps) { const [x, y] = mid(l); for (const c of visibleCells(map, x, y, { radius: l.bright + l.dim, secret })) { const [cx, cy] = c.split(',').map(Number), n = (cx - x) ** 2 + (cy - y) ** 2 <= l.bright * l.bright ? 2 : 1; if ((out.get(c) || 0) < n) out.set(c, n); } }
  return out;
}
/** How deep in the dim part of a light a square lies: 0 at the bright part's edge, 1 where the light ends. */
export const dimness = (d, l) => l.dim > 0 ? Math.max(0, Math.min(1, (d - l.bright) / l.dim)) : 0;
/** What one viewer sees on a dark map: Map 'x,y' -> 'lit' | 'dark' (by darkvision) | 'touch' (the squares around it). `lit` = litCells(). */
export function seesInDark(map, v, lit, { radius = 12, secret = new Set() } = {}) {
  const [x, y] = mid(v), out = new Map(), dv = v.dv || 0, touch = Math.ceil((v.sz || 1) / 2) + ((v.sz || 1) > 1 ? 1 : 0);
  for (const c of visibleCells(map, x, y, { radius: Math.max(radius, dv), secret })) {
    const [cx, cy] = c.split(',').map(Number), d2 = (cx - x) ** 2 + (cy - y) ** 2;
    if (lit.has(c) && d2 <= radius * radius) out.set(c, 'lit'); else if (dv && d2 <= dv * dv) out.set(c, 'dark'); else if (Math.max(Math.abs(cx - x), Math.abs(cy - y)) <= touch) out.set(c, 'touch');
  }
  return out;
}
/** What all of them see together, the best way of seeing first. */
export function allSeeInDark(map, viewers, lit, opts) {
  const best = { lit: 3, dark: 2, touch: 1 }, out = new Map();
  for (const v of viewers) for (const [c, how] of seesInDark(map, v, lit, opts)) if (best[how] > (best[out.get(c)] || 0)) out.set(c, how);
  return out;
}
/** Nothing between two squares that stops light or eyes. */
const free = (map, a, b, secret) => line(a[0], a[1], b[0], b[1]).slice(1, -1).every(([x, y]) => !BLOCK.has(kindAt(map, x, y)) && !secret.has(x + ',' + y));
/** Is a square lit? The same answer as litCells(), for one square. */
export const isLit = (map, x, y, lamps, secret = new Set()) => lamps.some(l => { const [lx, ly] = mid(l); return (x - lx) ** 2 + (y - ly) ** 2 <= (l.bright + l.dim) ** 2 && free(map, [lx, ly], [x, y], secret); });
/** Does the viewer see any square of a footprint? The same answer as seesInDark(), without working out the whole view. */
export function seesToken(map, v, tok, lamps, { radius = 12, secret = new Set() } = {}) {
  const at = mid(v), dv = v.dv || 0, big = v.sz || 1, touch = Math.ceil(big / 2) + (big > 1 ? 1 : 0);
  for (let j = 0; j < (tok.sz || 1); j++) for (let i = 0; i < (tok.sz || 1); i++) {
    const x = tok.x + i, y = tok.y + j, d2 = (x - at[0]) ** 2 + (y - at[1]) ** 2, near = d2 <= dv * dv || Math.max(Math.abs(x - at[0]), Math.abs(y - at[1])) <= touch;
    if ((near || d2 <= radius * radius) && free(map, at, [x, y], secret) && (near || isLit(map, x, y, lamps, secret))) return true;
  }
  return false;
}
