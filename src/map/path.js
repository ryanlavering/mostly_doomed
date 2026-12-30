/* v5.2 movement rules and pathfinding (docs/design/v5.2-map.md section 4). Pure: the reducer calls pathCost to validate and price a move; the UI calls findPath to preview one.
   A token is {x, y, sz, cat?}: top-left cell and footprint side. `others` are the other tokens' {x, y, sz, cat?, hostile}. */
import { kindAt, blocks, rough } from './grid.js';
import { inside } from './template.js';
import { rulesetOfTable } from '../rulesets/table.js';

const FIVE = rulesetOfTable(null).distance;   // MD-15: what a step costs is the rules' (`D`); callers that pass none get 5e's

/** Hard going at a cell: by its kind, or because a spell lies on it (MD-209: `m.mire`, areas as in template.js). */
export const hardAt = (m, x, y) => rough(kindAt(m, x, y)) || (!!m.mire && m.mire.some(a => inside(a, x + .5, y + .5)));

const CAT = {1: 2, 2: 3, 3: 4, 4: 5};   // footprint side -> size category (medium 2 ... gargantuan 5) when a token has no explicit cat
const catOf = t => t.cat ?? CAT[t.big || t.sz || 1] ?? 2;
const cellsOf = (x, y, sz) => { const o = []; for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) o.push([x + i, y + j]); return o; };
/** MD-186: does a monster's belly lie between `a` and `b`? `in`: swallowed by that one, `maw`: the one that swallowed (src/table/gullet.js). From inside, whoever shares it and the monster itself can be got at. */
export const sealed = (a, b) => a.in && !a.open ? !(b.in === a.in || b.maw === a.in) : !!b.in && !b.open;   // `open`: only wrapped up (MD-187)
/** Whoever was swallowed is in nobody's way. */
export const overlaps = (x, y, sz, t) => !t.in && x < t.x + (t.sz || 1) && t.x < x + sz && y < t.y + (t.sz || 1) && t.y < y + sz;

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
  const hard = pt.soft || cellsOf(to.x, to.y, sz).some(([cx, cy]) => hardAt(m, cx, cy));
  return D.step(diagonal, hard, diag, diagN);
}
/* MD-87: squeezing (SRD). A big creature may take a footprint one smaller, `sz: n - 1, big: n`, and a point of a path walked that way carries `q: 1`. What it costs, and whether it can be done, is the rules' (`D.squeeze`). */
export const fullOf = t => t.big || t.sz || 1;
/** The size a token is as somebody else should keep it: {sz} or {sz, big}. */
export const sidesOf = t => ({sz: t.sz || 1, ...(t.big ? {big: t.big} : {})});
/** The side of its footprint at a point of its path. */
export const sizeAt = (mover, p) => fullOf(mover) - (p.q ? 1 : 0);
const startOf = mover => ({x: mover.x, y: mover.y, ...(mover.big ? {q: 1} : {})});
/** One step of a path, squeezed or not; null when illegal. Drawing itself in goes with a step out of any smaller square inside its footprint; growing back takes the time of a step, into any full square that holds the small one. */
function moveCost(m, mover, from, to, others, diag, diagN, D) {
  const n = fullOf(mover), full = {...mover, sz: n, big: undefined}, small = {...mover, sz: n - 1, big: n}, plain = d => D.step(d, false, diag, diagN);
  if (!from.q && !to.q) return stepCost(m, full, from, to, others, diag, diagN, D);
  if (n < 2) return null;
  if (from.q && to.q) { const c = stepCost(m, small, from, to, others, diag, diagN, D); return c === null ? null : D.squeeze(c, plain(from.x !== to.x && from.y !== to.y)); }
  if (to.q) {
    let best = null; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const c = stepCost(m, small, {x: from.x + i, y: from.y + j}, to, others, '555', 0, D); if (c !== null && (best === null || c < best)) best = c; }
    return best === null ? null : D.squeeze(best, plain(false));
  }
  const dx = from.x - to.x, dy = from.y - to.y; if (dx < 0 || dx > 1 || dy < 0 || dy > 1 || !fits(m, to.x, to.y, n)) return null;
  const pt = passThrough(full, to.x, to.y, others); return pt.blocked ? null : D.step(false, pt.soft || cellsOf(to.x, to.y, n).some(([cx, cy]) => hardAt(m, cx, cy)), diag, diagN);
}
const slants = (a, b) => !a.q === !b.q && a.x !== b.x && a.y !== b.y;
/** Every step it can take from `cur` ({x, y, q?}): [{x, y, q?, c}]. `squeeze`: squeezed ones too. */
export function stepsFrom(m, mover, cur, others, {diag = '555', diagN = 0, D = FIVE, squeeze = !!mover.big} = {}) {
  const out = [];
  for (const q of squeeze ? [0, 1] : [0]) for (let dy = -1; dy <= (q && !cur.q ? 2 : 1); dy++) for (let dx = -1; dx <= (q && !cur.q ? 2 : 1); dx++) {
    if (!dx && !dy && !(cur.q && !q)) continue;
    const to = {x: cur.x + dx, y: cur.y + dy, ...(q ? {q: 1} : {})}, c = moveCost(m, mover, cur, to, others, diag, diagN, D); if (c !== null) out.push({...to, c});
  }
  return out;
}
/** The token where its path ends (`last`): squeezed, unless there is room for all of it right there. The table and whoever plans ahead both ask this. */
export function landed(m, tok, last, others = []) {
  const {big: _b, ...rest} = tok, n = fullOf(tok);
  if (!last.q) return tok.big ? {...rest, x: last.x, y: last.y, sz: n} : {...tok, x: last.x, y: last.y};
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const x = last.x - i, y = last.y - j; if (fits(m, x, y, n) && !others.some(o => overlaps(x, y, n, o))) return {...rest, x, y, sz: n}; }
  return {...rest, x: last.x, y: last.y, sz: n - 1, big: n};
}
/** The cheapest way to a place that `want({x, y, sz})` accepts, squeezing where it must: {path, ft}, or null. One search, however many places would do. */
export function squeezeTo(m, mover, want, others = [], diag = '555', diagN = 0, D = FIVE) {
  if (fullOf(mover) < 2) return null;
  const par = D.alternates(diag) ? 1 : 0, key = c => (c.y * m.w + c.x) * 4 + (c.q ? 2 : 0) + c.p, start = {...startOf(mover), p: par ? diagN % 2 : 0, g: 0, prev: null}, best = new Map([[key(start), start]]), rings = [[start]];
  for (let r = 0; r < rings.length; r++) for (const cur of (rings[r] || []).sort((a, b) => (a.q || 0) - (b.q || 0))) {   // of two ways as cheap, the one that ends at full size
    if (best.get(key(cur)) !== cur) continue;
    const sz = sizeAt(mover, cur);
    if (want({x: cur.x, y: cur.y, sz}) && !others.some(o => overlaps(cur.x, cur.y, sz, o))) { const out = []; for (let n = cur; n.prev; n = n.prev) out.push({x: n.x, y: n.y, ...(n.q ? {q: 1} : {})}); return {path: out.reverse(), ft: cur.g}; }
    for (const {c, ...to} of stepsFrom(m, mover, cur, others, {diag, diagN: cur.p, D, squeeze: true})) {
      const n = {...to, p: par && slants(cur, to) ? 1 - cur.p : cur.p, g: cur.g + c, prev: cur}, k = key(n), was = best.get(k); if (was && was.g <= n.g) continue;
      best.set(k, n); (rings[n.g / 5] = rings[n.g / 5] || []).push(n);
    }
  }
  return null;
}
/** findPath, and for a big creature with no way at its full size, the way it can squeeze. */
export const findWay = (m, mover, goal, others = [], diag = '555', diagN = 0, limit = 6000, D = FIVE) => findPath(m, mover, goal, others, diag, diagN, limit, D) || (mover.big ? null : squeezeTo(m, mover, c => c.x === goal.x && c.y === goal.y, others, diag, diagN, D));

/** Validate and price a whole path (list of {x,y} after the start). Returns {ft, diagN, error?}; used by the reducer, never trusts a client number. */
export function pathCost(m, mover, path, others = [], diag = '555', diagN = 0, D = FIVE) {
  let cur = startOf(mover), ft = 0, n = diagN;
  if (!Array.isArray(path) || path.length > 60) return {ft: 0, diagN, error: 'path'};
  for (const p of path) {
    const c = moveCost(m, mover, cur, p, others, diag, n, D);
    if (c === null) return {ft, diagN: n, error: 'blocked'};
    if (slants(cur, p)) n++;
    ft += c; cur = p;
  }
  const end = others.find(o => overlaps(cur.x, cur.y, sizeAt(mover, cur), o));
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
  if (mover.big) return squeezeTo(m, mover, c => c.x === goal.x && c.y === goal.y, others, diag, diagN, D);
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
