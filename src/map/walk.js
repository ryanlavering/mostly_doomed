/* PD-455: how a token gets from here to there, and how it strikes. Pure (no DOM): the state changes at once, only the drawing takes time, and every time and place is worked out here.
   A turn is six seconds of the game's time: at normal pace in a fight a full move takes about 4 s, an action about 2.7 s, with a breath before each turn. A walk's path is a list of [x, y] squares, the start first. */
import { seen, kindAt } from './grid.js';
import { goneByLantern } from './lamppost.js';
import { seesOn, farInLight } from './scenetables.js';
import { FLASH_MS } from './shots.js';
import { isDark, outOfLight } from '../table/lamps.js';   // MD-102

export const PACE_K = { ludicrous: .1, faster: .25, fast: .5, normal: 1, slow: 1.5 };
/** What the two quickest speeds make of the waits that are not a walk or a blow (MD-42). */
export const waitK = g => ({ ludicrous: .15, faster: .5 })[g && g.mode && g.mode.pace] || 1;
/** Owner, 2026-12-23: a fight a bit slower, so that it can be read; exploring a touch quicker. */
export const FIGHT_K = 1.35, EXPLORE_K = .85;
const fighting = g => !!(g && g.enc && g.enc.phase === 'combat');
export const paceK = g => (PACE_K[g && g.mode && g.mode.pace] || 1) * (fighting(g) ? FIGHT_K : g && g.enc ? EXPLORE_K : 1);
export const MOVE_MS = 3000, ACTION_MS = 2000, SHAKE_MS = 800, LUNGE_MS = 350, BREATH_MS = 200;
/** The wait before a bot's turn while tokens are seen to move: the rest of the six seconds. */
export const BREATH_START = { ludicrous: 80, faster: 300, fast: 700, normal: 1600, slow: 2600 };

const squares = path => Math.max(0, path.length - 1);
/** How long a walk lasts: a whole move (the creature's speed) takes MOVE_MS, so a short one takes its share; a dash is quicker on each square. Very long walks are hurried. */
export function walkMs(path, { dash = false, spd = 30, k = 1 } = {}) {
  const per = Math.max(150, Math.min(900, MOVE_MS / (Math.max(5, spd || 30) / 5))) * (dash ? .6 : 1);
  return Math.round(Math.min(4500, squares(path) * per) * k);
}
const next = (a, b) => Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1;
/* steady in the middle, eased at both ends: the first and last tenth and a half are spent getting going and stopping */
const E = .15, eased = u => u <= 0 ? 0 : u >= 1 ? 1 : (u < E ? u * u / (2 * E) : u > 1 - E ? (1 - E) - (1 - u) * (1 - u) / (2 * E) : u - E / 2) / (1 - E);
/** The place `ms` into a walk of `total` ms: {x, y} in squares, `lift` the hop (squares, up), `dir` of the step being taken. A gap in the path (squares cut out) is jumped, never slid over. */
export function walkAt(path, ms, total) {
  const n = squares(path), end = path[n];
  if (!n || !(total > 0) || ms >= total) return { x: end[0], y: end[1], lift: 0, dir: [0, 0], done: true };
  const at = eased(ms / total) * n, i = Math.min(n - 1, Math.floor(at)), f = at - i, a = path[i], b = path[i + 1];
  if (!next(a, b)) { const p = f < .5 ? a : b; return { x: p[0], y: p[1], lift: 0, dir: [0, 0], done: false }; }
  const s = f * f * (3 - 2 * f), u = f * .5 + s * .5;   // each step pushes off and lands
  return { x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, lift: Math.sin(Math.PI * f) * .14, dir: [b[0] - a[0], b[1] - a[1]], done: false };
}

/** The strike `now`: s = {start, land (when the shake ends; null while dice are still rolling), k, dir [unit x, y to the target], far}.
    {dx, dy} are in token widths for the shake and in squares for the lunge (lx, ly); `glow` 0..1. Null before it starts and after it is over. */
export function strikeAt(s, now) {
  if (now < s.start) return null;
  const k = s.k || 1, shaking = s.land == null || now < s.land;
  if (shaking) {
    const t = now - s.start, build = Math.min(1, t / (SHAKE_MS * k)), amp = .015 + .045 * build * build;   // anger, not a glitch: small, and growing
    return { phase: 'shake', dx: Math.sin(t * .105) * amp, dy: Math.sin(t * .083 + 1) * amp * .6, lx: 0, ly: 0, glow: Math.max(0, (build - .5) * 2) };
  }
  const u = (now - s.land) / (LUNGE_MS * k); if (u >= 1) return null;
  const reach = (s.far ? -.15 : .33) * Math.sin(Math.PI * u);   // a lunge at the foe; a bow or a spell kicks back
  return { phase: s.far ? 'recoil' : 'lunge', dx: 0, dy: 0, lx: s.dir[0] * reach, ly: s.dir[1] * reach, glow: Math.max(0, 1 - u * 1.5) };
}
/** When the blow arrives: the badge, the miss and the target's new HP bar wait for this. Infinity while the dice roll. */
export const impactAt = s => s.land == null ? Infinity : s.land + (s.fly || LUNGE_MS * (s.k || 1) / 2);   // MD-198: `fly` = ms something is in the air
export const strikeEnd = s => s.land == null ? Infinity : s.land + Math.max(LUNGE_MS * (s.k || 1), s.fly ? s.fly + FLASH_MS * (s.k || 1) : 0);

/** Whether the players see a token of `sz` squares with its corner at x, y: not all of it in the fog, and, on a map played by sight, some of it in view of a character (`eyes`). */
export function lit(map, x, y, sz, gone) {
  if (!seen(map, { x, y, sz })) return false;
  if (!gone) return true;
  for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) if (!gone.has((x + i) + ',' + (y + j)) && kindAt(map, x + i, y + j) !== 'u') return true;
  return false;
}
/** The squares out of view on a map played by sight (null otherwise). */
export const goneFrom = (map, pos, g) => map && map.sight ? g && isDark(g, map) ? outOfLight({ ...g, map, pos }) : goneByLantern(map, Object.entries(pos).filter(([k]) => k[0] === 'c').map(([, p]) => p), { radius: seesOn(map), far: farInLight(map) }) : null;

export const WALKS_KEPT = 8;
/** The public record of the latest walks, for every device to play: {n, key, path, spd, dash}. A monster's squares in the players' dark are cut out here, so they are never published. */
export function noteWalk(g, n, key, tok, path, dash = false, end = null) {   // `end`: where it stands after it, when it grew back out of a squeeze (MD-87)
  const all = [{ x: tok.x, y: tok.y, q: !!tok.big }, ...path], l = all[all.length - 1]; if (end && (end.x !== l.x || end.y !== l.y)) all.push({ x: end.x, y: end.y });
  let pts = all.map(p => [p.x, p.y, (tok.big || tok.sz || 1) - (p.q ? 1 : 0)]);
  if (key[0] === 'm' && g.map) { const gone = goneFrom(g.map, g.pos, g); pts = pts.filter(([x, y, sz]) => lit(g.map, x, y, sz, gone)); }
  const c = key[0] === 'c' && Object.values(g.cards || {}).find(x => x.card.cid === key.slice(2)), old = g.walks || [];
  if (pts.length < 2) return old;
  return [...old, { n, key, path: pts.map(([x, y]) => [x, y]), spd: (c && c.card.speed) || 30, ...(dash ? { dash: true } : {}) }].slice(-WALKS_KEPT);
}
