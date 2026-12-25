/* After a fight the bots fan out over what is still unseen, and gather where one of them finds something (owner, 2026-12-23, MD-40). Pure.
   Before the first fight of a place they keep together behind one explorer (botfree.js). */
import { findPath, overlaps } from '../map/path.js';
import { distOf } from './range.js';
import { isMonsterKey, isOut, captives } from './encounter.js';

export const SEEN_ENOUGH = .9, LAST_MOVES = 5, RALLY = 3;   // with this much of the open ground seen, this many more moves by the whole party; a gathering stands within RALLY squares
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const othersOf = (g, key) => Object.entries(g.pos).filter(([k]) => k !== key).map(([k, p]) => ({...p, hostile: isMonsterKey(k) && !isOut(g, k)})).concat(captives(g));
const stepsOf = me => Math.max(1, Math.floor(((me && me.speed) ?? 30) / 5));
const trim = (path, n, oth, sz = 1) => { let k = Math.min(n, path.length); while (k > 0 && oth.some(o => overlaps(path[k - 1].x, path[k - 1].y, sz, o))) k--; return path.slice(0, k); };

/** How much of the ground that is no wall the players have seen, 0..1. `real`: the map the running device keeps (never sent). */
export function seenShare(real, shown) {
  if (!real || !shown || real.w !== shown.w || real.h !== shown.h) return 0;
  let all = 0, seen = 0; real.cells.forEach((c, i) => { if (c === 's' || c === 'u') return; all++; if (shown.cells[i] !== 'u') seen++; });
  return all ? seen / all : 1;
}
/** The way for `key` to within `reach` squares of the box `to` {x, y, sz}: {path (one move's worth), left (squares of the whole way)}; left 0 = already there; null = no way. */
export function walkTo(g, key, me, to, reach = 1, taken = []) {
  const pos = g.pos[key], sz = pos.sz || 1, ts = to.sz || 1, oth = [...othersOf(g, key), ...taken];
  const near = (x, y) => Math.max(to.x - (x + sz - 1), x - (to.x + ts - 1), to.y - (y + sz - 1), y - (to.y + ts - 1)) <= reach;
  if (near(pos.x, pos.y)) return {path: [], left: 0};
  const spots = []; for (let y = to.y - reach - sz + 1; y < to.y + ts + reach; y++) for (let x = to.x - reach - sz + 1; x < to.x + ts + reach; x++) if (x >= 0 && y >= 0 && x < g.map.w && y < g.map.h) spots.push({x, y});
  spots.sort((a, b) => cheb(a, pos) - cheb(b, pos) || Math.hypot(a.x - pos.x, a.y - pos.y) - Math.hypot(b.x - pos.x, b.y - pos.y));
  let tries = 0; for (const s of spots) { const p = findPath(g.map, pos, s, oth, (g.mode && g.mode.diag) || '555', 0, undefined, distOf(g)); if (p && p.path.length) { const path = trim(p.path, stepsOf(me), oth, sz); return path.length ? {path, left: p.path.length} : null; } if (++tries >= 12) break; }
  return null;
}
/** Everybody to where something was found: [{key, path}] for those not there yet. */
export function rallyPlan(g, keys, meFor, at) {
  const taken = [], out = [];
  for (const key of keys) { const w = walkTo(g, key, meFor(key), at, RALLY, taken); if (w && w.path.length) { const e = w.path.at(-1); taken.push({x: e.x, y: e.y, sz: g.pos[key].sz || 1}); out.push({key, path: w.path}); } }
  return out;
}
/** Where each of `keys` goes now: [{key, path} | {key, path: [], door}]. A prize in view is for whoever is nearest; the others share out the edges of the unseen, apart from one another, and rather where the last rounds opened something up.
    seenAt: cell index -> the round it was first seen; round: now; been: "x,y" looked at from close by; skip: ids of captives already seen to; shut: locks given up on. */
export function sweepPlan(g, keys, meFor, {seenAt = {}, round = 0, been = new Set(), skip = new Set(), shut = null} = {}) {
  if (!g.map || !keys.length) return [];
  const m = g.map, {w, h, cells} = m, diag = (g.mode && g.mode.diag) || '555', left = i => !!shut && shut.has((i % w) + ',' + Math.floor(i / w));
  const open = {...m, cells: cells.map((c, i) => (c === 'D' || c === 'L') && !left(i) ? 'o' : c)}, at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 's' : open.cells[y * w + x];
  const reach = new Set(), todo = keys.map(k => g.pos[k].y * w + g.pos[k].x); todo.forEach(i => reach.add(i));   // what can be walked to at all: a closed-off corner costs no search for a way
  while (todo.length) { const i = todo.pop(), x = i % w, y = Math.floor(i / w); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const c = at(x + dx, y + dy), j = (y + dy) * w + x + dx; if (!'suDL'.includes(c) && !reach.has(j)) { reach.add(j); todo.push(j); } } }
  const edges = [];
  for (const i of reach) { const x = i % w, y = Math.floor(i / w); if (been.has(x + ',' + y) || ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx, y + dy) === 'u')) continue;
    const age = seenAt[i] === undefined ? 99 : round - seenAt[i]; edges.push({x, y, fresh: age <= 1 ? 4 : age <= 3 ? 2 : 0}); }
  const free = [...keys], goals = [], ends = [], out = [];
  const go = (key, goal) => {   // plan `key` towards `goal`; true when there is something to do
    const pos = g.pos[key], sz = pos.sz || 1, oth = [...othersOf(g, key), ...ends];
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = {x: goal.x + dx, y: goal.y + dy}; if ((c.x === pos.x && c.y === pos.y) || !reach.has(c.y * w + c.x)) continue;
      const p = findPath(open, pos, c, oth, diag, 0, undefined, distOf(g)); if (!p || !p.path.length) continue;
      const k = p.path.findIndex(s => 'DL'.includes(cells[s.y * w + s.x]));
      if (k === 0) { const d = p.path[0]; if (out.some(o => o.door && o.door.x === d.x && o.door.y === d.y)) return false; out.push({key, path: [], door: {x: d.x, y: d.y, act: cells[d.y * w + d.x] === 'D' ? 'open' : 'unlock'}}); return true; }
      const path = trim(k < 0 ? p.path : p.path.slice(0, k), stepsOf(meFor(key)), oth, sz); if (!path.length) continue;
      const e = path.at(-1); ends.push({x: e.x, y: e.y, sz}); out.push({key, path}); return true;
    }
    return false;
  };
  for (const l of g.loot || []) { if (l.kind === 'npc' && (l.known || skip.has(l.id))) continue;
    for (const key of [...free].sort((a, b) => cheb(g.pos[a], l) - cheb(g.pos[b], l))) if (go(key, l)) { free.splice(free.indexOf(key), 1); goals.push(l); break; } }
  while (free.length && edges.length) {
    let best = null;
    for (const key of free) for (const e of edges) { const s = Math.hypot(e.x - g.pos[key].x, e.y - g.pos[key].y) - e.fresh + goals.reduce((n, q) => n + Math.max(0, 8 - cheb(q, e)) * 1.5, 0); if (!best || s < best.s) best = {s, key, e}; }
    if (go(best.key, best.e)) { free.splice(free.indexOf(best.key), 1); goals.push(best.e); }
    else edges.splice(edges.indexOf(best.e), 1);
  }
  return out;
}
