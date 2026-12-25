/* v5.2 movement rules and pathfinding (docs/design/v5.2-map.md section 4). Pure: the reducer calls pathCost to validate and price a move; the UI calls findPath to preview one.
   A token is {x, y, sz, cat?}: top-left cell and footprint side. `others` are the other tokens' {x, y, sz, cat?, hostile}. */
import { kindAt, blocks, rough } from './grid.js';
import { rulesetOfTable } from '../rulesets/table.js';

const FIVE = rulesetOfTable(null).distance;   // MD-15: what a step costs is the rules' (`D`); callers that pass none get 5e's

const CAT = {1: 2, 2: 3, 3: 4, 4: 5};   // footprint side -> size category (medium 2 ... gargantuan 5) when a token has no explicit cat
const catOf = t => t.cat ?? CAT[t.sz || 1] ?? 2;
const cellsOf = (x, y, sz) => { const o = []; for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) o.push([x + i, y + j]); return o; };
export const overlaps = (x, y, sz, t) => x < t.x + (t.sz || 1) && t.x < x + sz && y < t.y + (t.sz || 1) && t.y < y + sz;

/** Can a footprint stand here: all cells in the map and not blocked (walls, closed doors, unknown)? */
export const fits = (m, x, y, sz) => cellsOf(x, y, sz).every(([cx, cy]) => !blocks(kindAt(m, cx, cy)));
/** Is a footprint still on the map and off walls and closed doors? Fog ('u') is not terrain: a token standing in fog stays (playtest F7: Hide all deleted every token). */
export const stands = (m, x, y, sz) => cellsOf(x, y, sz).every(([cx, cy]) => { const k = kindAt(m, cx, cy); return k === 'u' || !blocks(k); });
/** The other token you would be passing through at (x, y), or undefined. SRD: not through a hostile unless sizes differ by two or more. */
const passThrough = (mover, x, y, others) => {
  let soft = false;
  for (const o of others) {
    if (!overlaps(x, y, mover.sz || 1, o)) continue;
    if (o.hostile && Math.abs(catOf(o) - catOf(mover)) < 2) return {blocked: true};
    soft = true;   // a friendly or much-larger/smaller creature's space: allowed, counts as difficult terrain
  }
  return {blocked: false, soft};
};
/** Cost in feet of stepping the whole footprint to (x, y); null when illegal. `diagN` counts diagonals already taken this turn (for the 5-10-5 rule). */
export function stepCost(m, mover, from, to, others = [], diag = '555', diagN = 0, D = FIVE) {
  const dx = to.x - from.x, dy = to.y - from.y, sz = mover.sz || 1;
  if (!dx && !dy || Math.abs(dx) > 1 || Math.abs(dy) > 1) return null;
  if (!fits(m, to.x, to.y, sz)) return null;
  const diagonal = dx !== 0 && dy !== 0;
  if (diagonal && !(fits(m, from.x + dx, from.y, sz) && fits(m, from.x, from.y + dy, sz))) return null;   // no squeezing past a solid corner
  const pt = passThrough(mover, to.x, to.y, others);
  if (pt.blocked) return null;
  const hard = pt.soft || cellsOf(to.x, to.y, sz).some(([cx, cy]) => rough(kindAt(m, cx, cy)));
  return D.step(diagonal, hard, diag, diagN);
}
/** Validate and price a whole path (list of {x,y} after the start). Returns {ft, diagN, error?}; used by the reducer, never trusts a client number. */
export function pathCost(m, mover, path, others = [], diag = '555', diagN = 0, D = FIVE) {
  let cur = {x: mover.x, y: mover.y}, ft = 0, n = diagN;
  if (!Array.isArray(path) || path.length > 60) return {ft: 0, diagN, error: 'path'};
  for (const p of path) {
    const c = stepCost(m, mover, cur, p, others, diag, n, D);
    if (c === null) return {ft, diagN: n, error: 'blocked'};
    if (p.x !== cur.x && p.y !== cur.y) n++;
    ft += c; cur = p;
  }
  const end = others.find(o => overlaps(cur.x, cur.y, mover.sz || 1, o));
  if (end) return {ft, diagN: n, error: 'occupied'};   // cannot end in another creature's space
  return {ft, diagN: n};
}

/** The closed or locked door that keeps `mover` from `goal`: the first one on the way there if they all stood open. null when no door is to blame. */
export function doorInWay(m, mover, goal, others = [], D = FIVE) {
  if (!m.cells.some(c => c === 'D' || c === 'L')) return null;
  const r = findPath({...m, cells: m.cells.map(c => c === 'D' || c === 'L' ? 'O' : c)}, mover, goal, others, '555', 0, 6000, D); if (!r || !r.path) return null;
  const at = r.path.find(p => ['D', 'L'].includes(m.cells[p.y * m.w + p.x])); return at ? {x: at.x, y: at.y} : null;
}
/** Cheapest path (A*, heuristic: the feet in a straight line) from the mover to a goal cell; null if none or the goal is occupied. For 5-10-5 the diagonal parity is part of the search state.
    With 5 ft diagonals many paths cost the same. Among those (never at the price of a foot more): the one with the fewest steps away from a foe's side, then the one closest to the straight line, so a charge along a row stays in the row (P23-1). */
export function findPath(m, mover, goal, others = [], diag = '555', diagN = 0, limit = 6000, D = FIVE) {
  const sz = mover.sz || 1;
  if (!fits(m, goal.x, goal.y, sz) || others.some(o => overlaps(goal.x, goal.y, sz, o))) return null;
  const key = (x, y, p) => (y * m.w + x) * 2 + p, par = D.alternates(diag) ? 1 : 0;
  const h = (x, y) => D.feet(x - goal.x, y - goal.y);
  const lx = goal.x - mover.x, ly = goal.y - mover.y, len = Math.hypot(lx, ly) || 1, off = (x, y) => Math.abs((x - mover.x) * ly - (y - mover.y) * lx) / len;
  const foes = others.filter(o => o.hostile), by = (x, y, o) => x <= o.x + (o.sz || 1) && o.x <= x + sz && y <= o.y + (o.sz || 1) && o.y <= y + sz;
  const leaves = (a, x, y) => { let n = 0; for (const o of foes) if (by(a.x, a.y, o) && !by(x, y, o)) n++; return n; };
  const start = {x: mover.x, y: mover.y, p: par ? diagN % 2 : 0, g: 0, t: 0, f: h(mover.x, mover.y), prev: null};
  const best = new Map([[key(start.x, start.y, start.p), start]]), open = [start];
  let seen = 0;
  while (open.length && seen++ < limit) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f || open[i].f === open[bi].f && open[i].t < open[bi].t) bi = i;   // 80x80 at most; a linear scan is fine
    const cur = open.splice(bi, 1)[0];
    if (cur !== best.get(key(cur.x, cur.y, cur.p))) continue;
    if (cur.x === goal.x && cur.y === goal.y) { const out = []; for (let n = cur; n.prev; n = n.prev) out.push({x: n.x, y: n.y}); return {path: out.reverse(), ft: cur.g}; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cur.x + dx, ny = cur.y + dy, d = dx && dy;
      const c = stepCost(m, mover, {x: cur.x, y: cur.y}, {x: nx, y: ny}, others, diag, par ? cur.p === 1 ? 1 : 0 : 0, D);   // with parity p=1 the NEXT diagonal is the even one
      if (c === null) continue;
      const np = par && d ? 1 - cur.p : cur.p, g = cur.g + c, k = key(nx, ny, np);
      const was = best.get(k), t = cur.t + 1e6 * leaves(cur, nx, ny) + off(nx, ny); if (was && (was.g < g || was.g === g && was.t <= t + 1e-9)) continue;
      const nd = {x: nx, y: ny, p: np, g, t, f: g + h(nx, ny), prev: cur}; best.set(k, nd); open.push(nd);
    }
  }
  return null;
}
