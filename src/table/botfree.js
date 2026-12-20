/* PD-342 E5: bots during free movement. Pure. A bot watches the other party members (their positions and queued moves), keeps a private "relative initiative" roll,
   and queues its own move after the party starts moving: leaders aim ahead of the party's average, sticklers at it, trailers behind it.
   First move: once enough of the others have moved (a high roll needs fewer). Always: once at least half of the human players have moved since this bot last moved, nudged by its private roll. */
import { findPath } from '../map/path.js';
import { isMonsterKey } from './encounter.js';

const d20 = rng => 1 + Math.floor(rng() * 20);
export const newMem = rng => ({init: d20(rng), moved: new Set(), seenQ: new Set(), last: {}, dir: {x: 0, y: 0}, moves: 0});
const party = (g, key) => Object.keys(g.pos).filter(k => k !== key && !isMonsterKey(k));
/** Whose movement the bots answer: the human players (party entries no bot plays). A party of only bots answers to its own members. */
export function leaders(g, key) {
  const others = party(g, key), cards = Object.values(g.cards || {}), human = k => { const c = cards.find(x => !x.away && 'c:' + x.card.cid === k); return !c || (!c.bot && !c.seat); };   // a token with no card is treated as a person
  const hs = others.filter(human); return hs.length ? hs : others;
}
const centroid = (ps) => ps.length ? {x: ps.reduce((n, p) => n + p.x, 0) / ps.length, y: ps.reduce((n, p) => n + p.y, 0) / ps.length} : null;

/** Fold the table's latest state into the bot's memory: who moved, and which way the party is heading. */
export function observe(g, key, mem) {
  const others = leaders(g, key), lead = new Set(others);
  for (const k of others) {
    const p = g.pos[k], l = mem.last[k];
    if (l && (l.x !== p.x || l.y !== p.y)) { mem.moved.add(k); mem.dir.x += p.x - l.x; mem.dir.y += p.y - l.y; }
    mem.last[k] = {x: p.x, y: p.y};
  }
  for (const q of (g.enc && g.enc.queue) || []) {
    if (q.key === key || isMonsterKey(q.key) || !lead.has(q.key) || mem.seenQ.has(q.id) || !g.pos[q.key]) continue;
    mem.seenQ.add(q.id); mem.moved.add(q.key);
    const e = q.path[q.path.length - 1]; mem.dir.x += e.x - g.pos[q.key].x; mem.dir.y += e.y - g.pos[q.key].y;
  }
  return mem;
}
/** How many of the human players must have moved since this bot last moved: at least half, nudged by its private roll. */
export function need(mem, othersN) {
  if (othersN <= 0) return 0;
  const base = Math.ceil(othersN / 2);
  const adj = mem.init >= 16 ? -1 : mem.init <= 5 ? 1 : 0;           // a high private roll goes sooner, a low one later
  return Math.max(1, Math.min(othersN, base + adj));
}
const STANCE = {lead: 3, stick: 0, trail: -3};
/** The bot's move (a path) or null. Does not mutate g. Re-rolls its private initiative after it moves. */
export function freeMove(g, key, me, mem, rng = Math.random) {
  if (!g.map || !g.enc || g.enc.phase !== 'free' || !g.pos[key]) return null;
  if (g.enc.queue.some(q => q.key === key)) return null;   // one pending move at a time
  observe(g, key, mem);
  const others = leaders(g, key);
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

/** A pure-bot party with nothing to follow: head for a visible reward, else the nearest edge of the unrevealed map. Returns a path (trimmed to the bot's speed) or null. */
export function exploreGoal(g, key, me) {
  if (!g.map || !g.pos[key]) return null;
  const pos = g.pos[key], oth = Object.entries(g.pos).filter(([o]) => o !== key).map(([o, p]) => ({...p, hostile: isMonsterKey(o)})), diag = (g.mode && g.mode.diag) || '555';
  const goals = (g.loot || []).map(l => ({x: l.x, y: l.y}));
  if (!goals.length) {   // the frontier: open revealed cells that touch an unrevealed one
    const {w, h, cells} = g.map, at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 's' : cells[y * w + x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ('od'.includes(at(x, y)) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx, y + dy) === 'u')) goals.push({x, y});
  }
  let best = null;
  for (const gl of goals.sort((a, b) => Math.hypot(a.x - pos.x, a.y - pos.y) - Math.hypot(b.x - pos.x, b.y - pos.y)).slice(0, 6)) {
    const adj = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({x: gl.x + dx, y: gl.y + dy}));
    for (const c of adj) { if (c.x === pos.x && c.y === pos.y) continue; const p = findPath(g.map, pos, c, oth, diag); if (p && (!best || p.ft < best.ft)) best = p; }
  }
  if (!best || !best.path.length) return null;
  return best.path.slice(0, Math.max(1, Math.floor(((me && me.speed) || 30) / 5)));
}
