/* What an attack can reach on the grid, in one place: bots, the Attack button and the attack itself all ask here (owner, 2026-12-21). Pure.
   An attack is {reach, ranged, thrown, range}: melee uses `reach`; ranged uses `range`; a thrown weapon uses either. `range` is the normal range and `long` the long one, which is allowed with disadvantage (PD-370). Walls and closed doors stop every attack. */
import { line } from '../map/los.js';   // for the cover on the way only
import { kindAt } from '../map/grid.js';
import { sealed } from '../map/path.js';
import { aimsOn, farInLight, FAR } from '../map/scenetables.js';
import { underLantern } from '../map/lamppost.js';   // MD-297
import { rulesetOfTable } from '../rulesets/table.js';

const FIVE = rulesetOfTable(null).distance;

/** The distance rules of the table `g`, to pass on to what measures here. A table of rules this version does not know is still shown, and its queued free moves still run: counted 5e's way. */
export const distOf = g => { const R = rulesetOfTable(g); return R.known ? R.distance : FIVE; };
const BLOCK = new Set(['s', 'D', 'L', 'u']);   // 'u': nobody has seen that square, so nobody shoots through it: there may be a wall (MD-146)
const cells = t => { const n = t.sz || 1, o = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) o.push([t.x + i, t.y + j]); return o; };
/** Feet between two footprints (adjacent = 5), as the rules `D` count them (5e's when none are passed). */
export const gap = (a, b, D = FIVE) => D.feet(Math.max(0, Math.abs(a.x - b.x) - ((a.x < b.x ? (a.sz || 1) : (b.sz || 1)) - 1)), Math.max(0, Math.abs(a.y - b.y) - ((a.y < b.y ? (a.sz || 1) : (b.sz || 1)) - 1)));
/** Is there a straight line from a corner of one square to a corner of the other (a hair inside each), or from middle to middle, that enters no wall or closed door? One is enough (the grid rule; run 11). A line of squares is not enough: it steps past corners no arrow gets round (MD-146). */
const corners = (x, y) => [[x + .1, y + .1], [x + .9, y + .1], [x + .1, y + .9], [x + .9, y + .9]], middle = (x, y) => [[x + .5, y + .5]];
function cornerClear(map, ax, ay, bx, by) {
  const shut = (x, y) => BLOCK.has(kindAt(map, x, y));
  for (const at of [middle, corners]) for (const [px, py] of at(ax, ay)) for (const [qx, qy] of at(bx, by)) {
    const n = Math.ceil(Math.max(Math.abs(qx - px), Math.abs(qy - py)) * 16) || 1; let ok = true, lx = ax, ly = ay;
    for (let i = 1; i <= n && ok; i++) {
      const x = Math.floor(px + (qx - px) * i / n), y = Math.floor(py + (qy - py) * i / n); if (x === lx && y === ly) continue;
      if ((shut(x, y) && !(x === bx && y === by)) || (x !== lx && y !== ly && shut(x, ly) && shut(lx, y))) ok = false;   // never between two walls that touch at a corner
      lx = x; ly = y;
    }
    if (ok) return true;
  }
  return false;
}
/** How far off `b` can be and still be aimed at, in feet: who stands in the light of a lantern is seen as by day. */
const aimFeet = (map, b) => { const n = aimsOn(map); if (n === Infinity || !underLantern(map, b)) return n * 5; const f = farInLight(map); return f < FAR ? Math.max(n, f) * 5 : Infinity; };
export const clear = (map, a, b, D = FIVE) => !sealed(a, b) && gap(a, b, D) <= aimFeet(map, b) && open(map, a, b);   // near enough to be seen (night, fog: PD-450), and nothing in the way
const open = (map, a, b) => cells(a).some(([ax, ay]) => cells(b).some(([bx, by]) => cornerClear(map, ax, ay, bx, by)));
/** The farthest an attack goes, in feet. */
export const rangeOf = at => at.ranged ? at.range || 60 : at.thrown ? Math.max(at.reach || 5, at.range || 20) : at.reach || 5;
/** The farthest it goes at all, long range included. */
export const longOf = at => at.ranged || at.thrown ? Math.max(rangeOf(at), at.long || 0) : rangeOf(at);
/** null when the attack can be made from `a` to `b`, else why not. `far` also allows long range. */
export function whyNot(map, a, b, at, far = false, D = FIVE) {
  if (sealed(a, b)) return a.in && !a.open ? 'there is a monster around you' : 'they are inside a monster';   // MD-186
  const d = gap(a, b, D), max = far ? longOf(at) : rangeOf(at);
  if (d > max) return `${d} ft away, and ${at.label || 'the attack'} reaches ${max} ft`;
  if (map && d > aimFeet(map, b)) return `${d} ft away, and nobody sees farther than ${aimsOn(map) * 5} ft here`;   // night or fog (PD-450)
  return map && !clear(map, a, b, D) ? 'a wall or a closed door is in the way' : null;
}
/** Why an attack from `a` to `b` is rolled with disadvantage (SRD), or '': at long range, or a ranged attack with a foe right next to the attacker. `near` = the footprints of the attacker's foes who could get in the way. */
export function hampered(a, b, at, near = [], D = FIVE) {
  const d = gap(a, b, D), shot = at.ranged || (at.thrown && d > (at.reach || 5));
  if (!shot) return '';
  if (d > rangeOf(at)) return `long range (over ${rangeOf(at)} ft)`;
  return near.some(f => gap(a, f, D) <= 5) ? 'a foe is next to you' : '';
}

const HIDES = {h: 2, t: 5, H: 2, T: 5};
/** Cover (SRD) for a target at `b` against an attack from `a`: {ac: 0|2|5, by}. The clearest open line counts. Another creature standing in the line (`bodies`: [{x, y, sz, name}]) and a half-cover square give +2, a three-quarters square +5;
   the target's own square counts too, unless the attacker is right next to it. The best cover counts, not the sum (PD-372). */
export function coverOf(map, a, b, bodies = [], D = FIVE) {
  if (!map || a.in || (b.in && b.in === a.maw)) return {ac: 0, by: ''};
  let best = null; const close = gap(a, b, D) <= 5;
  const look = l => {
    const mid = l.slice(1, -1); if (mid.some(([x, y]) => BLOCK.has(kindAt(map, x, y)))) return;
    let ac = 0, by = '';
    for (const [x, y] of close ? mid : [...mid, l[l.length - 1]]) { const v = HIDES[kindAt(map, x, y)] || 0; if (v > ac) { ac = v; by = v === 5 ? 'three-quarters cover' : 'half cover'; } }
    if (ac < 2) for (const [x, y] of mid) { const o = bodies.find(o => x >= o.x && x < o.x + (o.sz || 1) && y >= o.y && y < o.y + (o.sz || 1)); if (o) { ac = 2; by = `half cover from ${o.name || 'a creature'}`; break; } }
    if (!best || ac < best.ac) best = {ac, by};
  };
  for (const [ax, ay] of cells(a)) for (const [bx, by] of cells(b)) { look(line(ax, ay, bx, by)); if (best && !best.ac) return best; look(line(bx, by, ax, ay).reverse()); if (best && !best.ac) return best; }
  return best || (open(map, a, b) ? {ac: 2, by: 'half cover from a corner'} : {ac: 0, by: ''});   // only a corner line is open: the wall hides part of the target
}
