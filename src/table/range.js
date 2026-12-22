/* What an attack can reach on the grid, in one place: bots, the Attack button and the attack itself all ask here (owner, 2026-12-21). Pure.
   An attack is {reach, ranged, thrown, range}: melee uses `reach`; ranged uses `range`; a thrown weapon uses either. `range` is the normal range and `long` the long one, which is allowed with disadvantage (PD-370). Walls and closed doors stop every attack. */
import { line } from '../map/los.js';
import { kindAt } from '../map/grid.js';

const BLOCK = new Set(['s', 'D', 'L']);
const cells = t => { const n = t.sz || 1, o = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) o.push([t.x + i, t.y + j]); return o; };
/** Feet between two footprints (adjacent = 5). */
export const gap = (a, b) => Math.max(0, Math.max(Math.abs(a.x - b.x) - ((a.x < b.x ? (a.sz || 1) : (b.sz || 1)) - 1), Math.abs(a.y - b.y) - ((a.y < b.y ? (a.sz || 1) : (b.sz || 1)) - 1))) * 5;
/** Is there a line from some square of a to some square of b with no wall or closed door between? */
export const clear = (map, a, b) => { const free = l => l.slice(1, -1).every(([x, y]) => !BLOCK.has(kindAt(map, x, y))); return cells(a).some(([ax, ay]) => cells(b).some(([bx, by]) => free(line(ax, ay, bx, by)) || free(line(bx, by, ax, ay)))); };
/** The farthest an attack goes, in feet. */
export const rangeOf = at => at.ranged ? at.range || 60 : at.thrown ? Math.max(at.reach || 5, at.range || 20) : at.reach || 5;
/** The farthest it goes at all, long range included. */
export const longOf = at => at.ranged || at.thrown ? Math.max(rangeOf(at), at.long || 0) : rangeOf(at);
/** null when the attack can be made from `a` to `b`, else why not. `far` also allows long range. */
export function whyNot(map, a, b, at, far = false) {
  const d = gap(a, b), max = far ? longOf(at) : rangeOf(at);
  if (d > max) return `${d} ft away, and ${at.label || 'the attack'} reaches ${max} ft`;
  return map && !clear(map, a, b) ? 'a wall or a closed door is in the way' : null;
}
/** Why an attack from `a` to `b` is rolled with disadvantage (SRD), or '': at long range, or a ranged attack with a foe right next to the attacker. `near` = the footprints of the attacker's foes who could get in the way. */
export function hampered(a, b, at, near = []) {
  const d = gap(a, b), shot = at.ranged || (at.thrown && d > (at.reach || 5));
  if (!shot) return '';
  if (d > rangeOf(at)) return `long range (over ${rangeOf(at)} ft)`;
  return near.some(f => gap(a, f) <= 5) ? 'a foe is next to you' : '';
}
