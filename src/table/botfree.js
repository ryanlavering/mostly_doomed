/* PD-342 E5: bots during free movement. Pure. A bot watches the other party members (their positions and queued moves), keeps a private "relative initiative" roll,
   and queues its own move after the party starts moving: leaders aim ahead of the party's average, sticklers at it, trailers behind it.
   First move: once enough of the others have moved (a high roll needs fewer). Later moves: once more than half the party has moved again, nudged by the new roll. */
import { findPath } from '../map/path.js';
import { isMonsterKey } from './encounter.js';

const d20 = rng => 1 + Math.floor(rng() * 20);
export const newMem = rng => ({init: d20(rng), moved: new Set(), seenQ: new Set(), last: {}, dir: {x: 0, y: 0}, moves: 0});
const party = (g, key) => Object.keys(g.pos).filter(k => k !== key && !isMonsterKey(k));
const centroid = (ps) => ps.length ? {x: ps.reduce((n, p) => n + p.x, 0) / ps.length, y: ps.reduce((n, p) => n + p.y, 0) / ps.length} : null;

/** Fold the table's latest state into the bot's memory: who moved, and which way the party is heading. */
export function observe(g, key, mem) {
  const others = party(g, key);
  for (const k of others) {
    const p = g.pos[k], l = mem.last[k];
    if (l && (l.x !== p.x || l.y !== p.y)) { mem.moved.add(k); mem.dir.x += p.x - l.x; mem.dir.y += p.y - l.y; }
    mem.last[k] = {x: p.x, y: p.y};
  }
  for (const q of (g.enc && g.enc.queue) || []) {
    if (q.key === key || isMonsterKey(q.key) || mem.seenQ.has(q.id) || !g.pos[q.key]) continue;
    mem.seenQ.add(q.id); mem.moved.add(q.key);
    const e = q.path[q.path.length - 1]; mem.dir.x += e.x - g.pos[q.key].x; mem.dir.y += e.y - g.pos[q.key].y;
  }
  return mem;
}
/** How many other members must have (re)moved before this bot goes. */
export function need(mem, othersN) {
  if (othersN <= 0) return 0;
  const base = mem.moves === 0 ? 1 : Math.floor(othersN / 2) + 1;   // first: the party has started; after: more than half moved again
  const adj = mem.init >= 16 ? -1 : mem.init <= 5 ? 1 : 0;           // a high private roll goes sooner, a low one later
  return Math.max(1, Math.min(othersN, base + adj));
}
const STANCE = {lead: 3, stick: 0, trail: -3};
/** The bot's move (a path) or null. Does not mutate g. Re-rolls its private initiative after it moves. */
export function freeMove(g, key, me, mem, rng = Math.random) {
  if (!g.map || !g.enc || g.enc.phase !== 'free' || !g.pos[key]) return null;
  if (g.enc.queue.some(q => q.key === key)) return null;   // one pending move at a time
  observe(g, key, mem);
  const others = party(g, key);
  if (!others.length || mem.moved.size < need(mem, others.length)) return null;
  const c = centroid(others.map(k => g.pos[k])), len = Math.hypot(mem.dir.x, mem.dir.y), ux = len ? mem.dir.x / len : 0, uy = len ? mem.dir.y / len : 0;
  const k = STANCE[me.stance || 'stick'] ?? 0, goal = {x: Math.round(c.x + ux * k), y: Math.round(c.y + uy * k)}, pos = g.pos[key];
  const oth = Object.entries(g.pos).filter(([o]) => o !== key).map(([o, p]) => ({...p, hostile: isMonsterKey(o) !== isMonsterKey(key)}));
  let best = null;   // the nearest cell to the goal we can reach, searched in rings
  for (let r = 0; r <= 4 && !best; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const cell = {x: goal.x + dx, y: goal.y + dy}; if (cell.x === pos.x && cell.y === pos.y) { best = {path: [], stay: true}; break; }
    const p = findPath(g.map, pos, cell, oth, (g.mode && g.mode.diag) || '555');
    if (p && (!best || p.ft < best.ft)) best = p;
  }
  mem.moved = new Set(); mem.dir = {x: 0, y: 0}; mem.moves++; mem.init = d20(rng);
  if (!best || best.stay || !best.path.length) return null;
  const limit = Math.max(1, Math.floor((me.speed || 30) / 5));
  return best.path.slice(0, limit);
}
