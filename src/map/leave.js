/* MD-230 (owner, 2026-12-30): "when they flee, they should be shown leaving through an exit (preferably toward the surface level)". Where somebody the party has freed walks off to, from the public map alone: it is only for show, the same on every device. Pure. */
import { findPath } from './path.js';
import { wayDir } from './entries.js';
import { PLACES } from './scenetables.js';
import { isSurface } from './world.js';

/** The ways out they would like, best first, in groups: under ground a way up; on an upper floor the stairs down; else, and when there is none, a way that stays level; then any. */
export function likes(map, ways, label = '') {
  const name = String(label).split(',')[0].trim(), p = PLACES.find(x => x.name === name), dir = w => wayDir(map, w), best = p && p.id === 'upper-floor' ? ['down'] : p && !isSurface(p.id) ? ['up'] : [];
  ways = ways.filter(w => !w.win); return [ways.filter(w => best.includes(dir(w))), ways.filter(w => !['up', 'down'].includes(dir(w))), ways].filter(l => l.length);
}
/** The walk out from `from`: [[x, y], ...] with the start, or null when no way out that has been seen can be reached. */
export function walkOff(map, from) {
  if (!map || !map.cells || !(map.ways || []).length) return null;
  for (const group of likes(map, map.ways, map.label)) {
    let best = null; for (const w of group) { if (w.x === from.x && w.y === from.y) return [[from.x, from.y]]; const p = findPath(map, { x: from.x, y: from.y, sz: 1 }, { x: w.x, y: w.y }, []); if (p && (!best || p.path.length < best.length)) best = p.path; }
    if (best) return [[from.x, from.y], ...best.map(c => [c.x, c.y])];
  }
  return null;
}
