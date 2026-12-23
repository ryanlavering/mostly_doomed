/* PD-342 E2: scene population. Pure (no DOM, no pretty_dice imports): a rough challenge budget, monster picks, and placement on open floor with simple incompatibility rules
   (nothing in walls, doors, water or rough ground; not next to the party start; spread out), plus a reward spot in the farthest room. Liftable into lib/game_table. */
import { kindAt, blocks } from './grid.js';
import { fits } from './path.js';

const MEDIUM_XP = {1: 50, 2: 100, 3: 150, 4: 250, 5: 500, 6: 600, 7: 750, 8: 1000, 9: 1100, 10: 1200};   // per-character medium encounter budget (SRD 5.1 thresholds)
const CR_XP = {0: 10, 0.125: 25, 0.25: 50, 0.5: 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800};
export const crNum = cr => { const s = String(cr == null ? '' : cr).trim(); if (s.includes('/')) { const [a, b] = s.split('/'); return (+a / +b) || 0; } return Number.isFinite(+s) && s !== '' ? +s : 0; };
export const xpOf = cr => CR_XP[crNum(cr)] ?? 0;
/** The XP the party can take on at medium difficulty; groups of 2+ foes count more (multiplier), so the budget is applied to the adjusted total. */
export const budgetOf = levels => levels.reduce((n, l) => n + (MEDIUM_XP[Math.max(1, Math.min(10, l | 0))] || 50), 0);
const mult = n => n <= 1 ? 1 : n === 2 ? 1.5 : n <= 6 ? 2 : n <= 10 ? 2.5 : 3;

/** Domestic animals are in the monster list but are not foes (a Draft Horse is not an encounter). */
export const LIVESTOCK = /^(draft horse|riding horse|mule|pony|donkey|camel|cow|ox|goat|sheep|pig|chicken)s?$/i;

/** Pick monsters that fit the budget: random from the pool within reach of the party level, repeating until the adjusted XP would pass the budget. */
export function pickMonsters(pool, levels, rng = Math.random, {maxCount = 6, avoid = []} = {}) {
  const top = Math.max(...levels, 1), budget = budgetOf(levels), cands = pool.filter(m => { const c = crNum(m.cr); return xpOf(m.cr) > 0 && c <= top + 1 && c >= 0.125 && !LIVESTOCK.test(m.name || ''); });
  if (!cands.length) return [];
  const fresh = cands.filter(m => !avoid.includes(m.name)), from = fresh.length >= 3 ? fresh : cands;   // vary between runs when there is room to
  const pick = []; let raw = 0;
  for (let guard = 0; guard < 40 && pick.length < maxCount; guard++) {
    const m = from[Math.floor(rng() * from.length)], next = raw + xpOf(m.cr);
    if (next * mult(pick.length + 1) > budget * 1.1) { if (pick.length) break; else continue; }
    pick.push(m); raw = next;
    if (raw * mult(pick.length) >= budget * 0.8) break;
  }
  return pick;
}

/** Walkable distance (in cells, 8-way, corners cut allowed only if both sides are open) from a start over cells that do not block. */
export function distances(map, start) {
  const d = new Map([[start.y * map.w + start.x, 0]]), q = [start];
  while (q.length) {
    const c = q.shift(), base = d.get(c.y * map.w + c.x);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const x = c.x + dx, y = c.y + dy, k = y * map.w + x;
      if (d.has(k) || x < 0 || y < 0 || x >= map.w || y >= map.h) continue;
      const kind = kindAt(map, x, y); if (blocks(kind) && kind !== 'u' && kind !== 'D' && kind !== 'L') continue;   // a closed or locked door is a way through for planning (run-1 F2: Crypt and Tavern had no cell beyond the entry room); it is never a place to put anything (plain())
      if (dx && dy && (blocks(kindAt(map, c.x + dx, c.y)) || blocks(kindAt(map, c.x, c.y + dy)))) continue;
      d.set(k, base + 1); q.push({x, y});
    }
  }
  return d;
}
const plain = (map, x, y, sz) => { for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) if (!'ou'.includes(kindAt(map, x + i, y + j))) return false; return true; };   // open floor (or fog over it): never walls, doors, water, rough, cover

/** Place `things` ({sz}) on plain floor: far from `start` (>= minFar cells), not touching each other; the later a thing, the farther. Returns [{x, y}] aligned with things (null if nowhere). */
export function place(map, things, start, rng = Math.random, {minFar = 6, taken = []} = {}) {
  const dist = distances(map, start), used = [...taken], out = [];
  const cells = [...dist.entries()].map(([k, n]) => ({x: k % map.w, y: Math.floor(k / map.w), n})).filter(c => c.n >= minFar);
  for (const t of things) {
    const sz = t.sz || 1, ok = cells.filter(c => plain(map, c.x, c.y, sz) && dist.has(c.y * map.w + c.x) && !used.some(u => Math.abs(u.x - c.x) <= (u.sz || 1) && Math.abs(u.y - c.y) <= (u.sz || 1) || (c.x < u.x + (u.sz || 1) + 1 && u.x < c.x + sz + 1 && c.y < u.y + (u.sz || 1) + 1 && u.y < c.y + sz + 1)));
    if (!ok.length) { out.push(null); continue; }
    ok.sort((a, b) => a.n - b.n);
    const c = ok[Math.min(ok.length - 1, Math.floor(rng() * Math.min(ok.length, 12)))];   // a random one of the dozen nearest qualifying cells: monsters spread through the map, not all at the far end
    used.push({x: c.x, y: c.y, sz}); out.push({x: c.x, y: c.y});
  }
  return out;
}
/** The reward spot: the farthest plain cell from the start (the last room), clear of the given tokens. */
export function rewardSpot(map, start, taken = []) {
  const dist = distances(map, start); let best = null;
  for (const [k, n] of dist) { const x = k % map.w, y = Math.floor(k / map.w); if (!plain(map, x, y, 1) || taken.some(t => Math.abs(t.x - x) <= 1 && Math.abs(t.y - y) <= 1)) continue; if (!best || n > best.n) best = {x, y, n}; }
  return best && {x: best.x, y: best.y};
}
const LOOT = ['a pouch of 40 gp', 'a potion of healing', 'a silvered dagger', 'a scroll of Shield', 'a jeweled cup worth 100 gp', 'a +1 shield', '2 potions of healing'];
export const rewardFor = (levels, rng = Math.random) => LOOT[Math.min(LOOT.length - 1, Math.floor(rng() * LOOT.length))];

/** Where the party starts: for each key in turn, the first open, seen cell from the top left that fits a Medium token and is not already taken. Keys with no room are left out. */
/** Squares around a map's own starting point, nearest first, that can be walked to from it without opening a door. */
export function startSpots(map, keys, [sx, sy], taken = []) {
  const out = [], seen = new Set([sx + ',' + sy]), queue = [[sx, sy]];
  while (queue.length && out.length < keys.length) {
    const [x, y] = queue.shift(); if (!fits(map, x, y, 1)) continue;
    if (!taken.some(o => x >= o.x && x < o.x + (o.sz || 1) && y >= o.y && y < o.y + (o.sz || 1))) out.push({key: keys[out.length], x, y});
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const k = (x + dx) + ',' + (y + dy); if (!seen.has(k)) { seen.add(k); queue.push([x + dx, y + dy]); } }
  }
  return out;
}
export function entrySpots(map, keys, taken = []) {
  const used = taken.map(o => ({x: o.x, y: o.y})), out = [];
  for (const key of keys) {
    let spot = null;
    for (let y = 0; y < map.h && !spot; y++) for (let x = 0; x < map.w && !spot; x++) if (fits(map, x, y, 1) && map.cells[y * map.w + x] !== 'u' && !used.some(o => o.x === x && o.y === y)) spot = {x, y};
    if (spot) { used.push(spot); out.push({key, ...spot}); }
  }
  return out;
}
