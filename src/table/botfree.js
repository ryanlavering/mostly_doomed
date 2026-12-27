/* PD-342 E5: bots during free movement. Pure. A bot watches the other party members (their positions and queued moves), keeps a private "relative initiative" roll,
   and queues its own move after the party starts moving: leaders aim ahead of the party's average, sticklers at it, trailers behind it.
   First move: once enough of the others have moved (a high roll needs fewer). Always: once at least half of the human players have moved since this bot last moved, nudged by its private roll. */
import { guestly } from './owners.js';
import { findPath, overlaps } from '../map/path.js';
import { distOf } from './range.js';
import { isMonsterKey, isOut, captives, settled } from './encounter.js';
import { openBodies, atBody } from './bodies.js';

const d20 = rng => 1 + Math.floor(rng() * 20);
export const newMem = rng => ({init: d20(rng), moved: new Set(), seenQ: new Set(), last: {}, dir: {x: 0, y: 0}, moves: 0});
const party = (g, key) => Object.keys(g.pos).filter(k => k !== key && !isMonsterKey(k));
/** Whose movement the bots answer: the human players, else the characters the DM plays by hand (a seat no bot plays). A party of only bots answers to its explorer, the first one standing (PD-358): answering to each other would never settle. */
export function leaders(g, key) {
  const others = party(g, key), cards = Object.values(g.cards || {}), of = k => cards.find(x => !x.away && 'c:' + x.card.cid === k), human = k => { const c = of(k); return !c || (!c.bot && !c.seat && !guestly(g, c)); };   // a token with no card is treated as a person
  const hs = others.filter(human); if (hs.length) return hs;
  const byHand = others.filter(k => !of(k).bot && !guestly(g, of(k))); if (byHand.length) return byHand;
  const first = Object.keys(g.pos).find(k => !isMonsterKey(k) && !(g.dying && g.dying[k])); return first && first !== key ? [first] : [];
}
/** The longest start of a path, at most `n` steps, that ends on a square nobody occupies. */
const upTo = (path, n, oth, sz = 1) => { let k = Math.min(n, path.length); while (k > 0 && oth.some(o => overlaps(path[k - 1].x, path[k - 1].y, sz, o))) k--; return path.slice(0, k); };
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
  const oth = Object.entries(g.pos).filter(([o]) => o !== key).map(([o, p]) => ({...p, hostile: isMonsterKey(o) !== isMonsterKey(key) && !isOut(g, o)})).concat(captives(g));
  let best = null;   // the nearest cell to the goal we can reach, searched in rings
  for (let r = 0; r <= 4 && !best; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const cell = {x: goal.x + dx, y: goal.y + dy}; if (cell.x === pos.x && cell.y === pos.y) { best = {path: [], stay: true}; break; }
    const p = findPath(g.map, pos, cell, oth, (g.mode && g.mode.diag) || '555', 0, undefined, distOf(g));
    if (p && (!best || p.ft < best.ft)) best = p;
  }
  mem.moved = new Set(); mem.dir = {x: 0, y: 0}; mem.moves++; mem.init = d20(rng);
  if (!best || best.stay || !best.path.length) return null;
  const close = Math.max(Math.abs(pos.x - c.x), Math.abs(pos.y - c.y)) <= 3; if (close && (best.path.length > 4 || settled(g))) return null;   // already with the party: no long way round for a few feet, and no pacing once there is nothing left to find (run 8, action 027)
  const limit = Math.max(1, Math.floor((me.speed ?? 30) / 5));
  const out = upTo(best.path, limit, oth, pos.sz); return out.length ? out : null;
}

/** A bot with nothing to follow: head for a visible reward, else the nearest edge of the unrevealed map. Doors on the way are planned through: the result is
    {path, door, search}: walk `path` (trimmed to speed); `door` {x, y, act} when the next step is a closed or locked door to open or unlock; `search` when there is nowhere left to go. */
export function explorePlan(g, key, me, seen = new Set(), shut = null) {   // `seen`: ids of captives already looked over, no longer somewhere to go; `shut`: doors ("x,y") left alone (PD-466), no way through
  if (!g.map || !g.pos[key]) return null;
  const pos = g.pos[key], diag = (g.mode && g.mode.diag) || '555', real = g.map;
  const left = i => !!shut && shut.has((i % real.w) + ',' + Math.floor(i / real.w));
  const open = {...real, cells: real.cells.map((c, i) => (c === 'D' || c === 'L') && !left(i) ? 'o' : c)};   // plan as if the doors were open
  const oth = Object.entries(g.pos).filter(([o]) => o !== key).map(([o, p]) => ({...p, hostile: isMonsterKey(o) && !isOut(g, o)})).concat(captives(g));
  const goals = (g.loot || []).filter(l => l.kind !== 'npc' || !(seen.has(l.id) || l.known)).map(l => ({x: l.x, y: l.y}));
  if (!goals.length) {   // the frontier: open revealed cells that touch an unrevealed one
    const {w, h, cells} = real, at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 's' : cells[y * w + x];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ('odDLO'.includes(at(x, y)) && !left(y * w + x) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx, y + dy) === 'u')) goals.push({x, y});
  }
  let best = null;
  for (const gl of goals.sort((a, b) => Math.hypot(a.x - pos.x, a.y - pos.y) - Math.hypot(b.x - pos.x, b.y - pos.y)).slice(0, shut && shut.size ? 30 : 6)) {
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = {x: gl.x + dx, y: gl.y + dy}; if (c.x === pos.x && c.y === pos.y) continue; const p = findPath(open, pos, c, oth, diag, 0, undefined, distOf(g)); if (p && (!best || p.ft < best.ft)) best = p; }
  }
  if (!best || !best.path.length) return real.cells.includes('u') ? {path: [], door: null, search: true} : null;   // search only where something is still hidden
  const k = best.path.findIndex(c => 'DL'.includes(real.cells[c.y * real.w + c.x]));
  const limit = Math.max(1, Math.floor(((me && me.speed) ?? 30) / 5));
  if (k === 0) { const c = best.path[0]; return {path: [], door: {x: c.x, y: c.y, act: real.cells[c.y * real.w + c.x] === 'D' ? 'open' : 'unlock'}, search: false}; }
  return {path: upTo(k < 0 ? best.path : best.path.slice(0, k), limit, oth, pos.sz), door: null, search: false};
}
/** PD-452: who explores and how: the first of the party who can get on. In a narrow passage the leader can stand behind the others with nowhere to step past them; whoever is in front goes then, or the party stood still for good.
    A plan with nothing to do (no step, no door, no search) is nobody's. {key, plan}. */
export function exploreWho(g, keys, meFor, seen, shut) {
  const plans = keys.map(k => ({key: k, plan: explorePlan(g, k, meFor(k), seen, shut)})), first = plans[0];
  if (!first || !first.plan) return first || null;
  return plans.find(x => x.plan && (x.plan.path.length || x.plan.door)) || plans.find(x => x.plan && x.plan.search) || {key: first.key, plan: {path: [], door: null, search: true}};
}
/** PD-469: which of `keys` walks where to reach the nearest body still to search: {key, id, path} (one move's worth), or null when none can be reached. `skip`: ids given up on. */
export function bodyPlan(g, keys, meFor, skip = new Set(), list = openBodies(g), most = Infinity) {   // `list`: something else to go and stand by, at most `most` feet away
  if (!g.map) return null;
  let best = null;
  for (const b of list) { if (skip.has(b.id) || keys.some(k => atBody(g.pos[k], b))) continue;
    for (const key of keys) { const pos = g.pos[key], sz = pos.sz || 1, oth = Object.entries(g.pos).filter(([o]) => o !== key).map(([o, p]) => ({...p, hostile: isMonsterKey(o) && !isOut(g, o)})).concat(captives(g));
      for (let y = b.y - sz; y <= b.y + b.sz; y++) for (let x = b.x - sz; x <= b.x + b.sz; x++) {
        const p = x >= 0 && y >= 0 && x < g.map.w && y < g.map.h && findPath(g.map, pos, {x, y}, oth, (g.mode && g.mode.diag) || '555', 0, undefined, distOf(g));
        if (p && p.path.length && p.ft <= most && (!best || p.ft < best.ft)) best = {key, id: b.id, ft: p.ft, path: p.path, oth, sz};
      } } }
  if (!best) return null;
  const path = upTo(best.path, Math.max(1, Math.floor((meFor(best.key).speed ?? 30) / 5)), best.oth, best.sz);
  return path.length ? {key: best.key, id: best.id, path} : null;
}
/** The walk part only (null when there is nothing to walk). */
export function exploreGoal(g, key, me) { const p = explorePlan(g, key, me); return p && p.path.length ? p.path : null; }
