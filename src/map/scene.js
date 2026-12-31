/* PD-342 E2: scene population. Pure (no DOM, no pretty_dice imports): a rough challenge budget, monster picks, and placement on open floor with simple incompatibility rules
   (nothing in walls, doors, water or rough ground; not next to the party start; spread out), plus a reward spot in the farthest room. Liftable into lib/game_table. */
import { kindAt, blocks } from './grid.js';
import { fits } from './path.js';
import { bandOf } from './bands.js';
import { rulesetOfTable } from '../rulesets/table.js';

const FIVE = rulesetOfTable(null).threat;   // the default rules' sums; a table of another rule set gives its own as `T`
export const crNum = cr => { const s = String(cr == null ? '' : cr).trim(); if (s.includes('/')) { const [a, b] = s.split('/'); return (+a / +b) || 0; } return Number.isFinite(+s) && s !== '' ? +s : 0; };
export const xpOf = cr => FIVE.worth(crNum(cr));
/** The XP the party can take on at medium difficulty; groups of 2+ foes count more (multiplier), so the budget is applied to the adjusted total. */
export const budgetOf = levels => FIVE.budget(levels);

/** Domestic animals are in the monster list but are not foes (a Draft Horse is not an encounter). */
export const LIVESTOCK = /^(draft horse|riding horse|mule|pony|donkey|camel|cow|ox|goat|sheep|pig|chicken)s?$/i;

/** How tough the monsters of a scene are, as a part of the medium budget (owner, 2026-12-23: tougher, now that characters start with gear): 5e's hard is one and a half times medium, its deadly twice, its easy half; doomed is ours. */
export const TOUGH = {easy: .5, medium: 1, hard: 1.5, deadly: 2, doomed: 3};
/** MD-201 (owner, 2026-12-30: four to six of the same feel like a slog): how often an ordinary fight is one bigger foe with up to three weaker ones beside it. */
export const MINI = .45;
/** Its part of the budget: helpers count without the multiplier for groups, so the whole of it would be harder than a pack. */
const MINI_SHARE = .8;
/** Of the others, how many are a pack of one band (bands.js) and not a random mix. */
export const PACK = .7;
/** Of those, how many may be a horde: more than four, or more than three of one kind. The rest are fewer and stronger. */
export const HORDE = .2;
/** The damage of a creature's hardest hit, on average. */
export const hitOf = m => Math.max(0, ...((m && m.attacks) || []).map(a => { const d = /^(\d+)d(\d+)\s*([+-]\s*\d+)?/.exec(String(a.damage || '')); return d ? d[1] * (+d[2] + 1) / 2 + (d[3] ? +d[3].replace(/\s/g, '') : 0) : 0; }));
/** MD-60: one large enemy and a few small helpers of its band, the enemy first; [] when nothing in the pool is big enough. It takes 40 to 85 of 100 parts of the budget alone where the pool has such a one, at most `over` CR above the party.
    The helpers count without the multiplier for groups: they are far below it (as the SRD's successor says). `hp`: the party's mean full hit points: at levels 1 and 2 no boss fells that in one average hit. */
export function pickBoss(pool, levels, rng = Math.random, {avoid = [], share = 1, over = 2, helpers = 4, hp = 0, T = FIVE} = {}) {
  const xpOf = cr => T.worth(crNum(cr), levels), top = Math.max(...levels, 1), budget = T.budget(levels) * share, foes = pool.filter(m => xpOf(m.cr) > 0 && T.foe(crNum(m.cr)) && !LIVESTOCK.test(m.name || ''));
  const fair = foes.filter(m => T.leads(crNum(m.cr)) && crNum(m.cr) <= top + over && !(hp && top <= 2 && hitOf(m) >= hp)), part = (lo, hi) => fair.filter(m => { const x = xpOf(m.cr) / budget; return x >= lo && x <= hi; });
  let big = part(.4, .85); if (!big.length) big = part(.4, 1); if (!big.length) { big = part(.1, .4); if (helpers > 3) helpers += 2; }   // a place without one so big: its biggest, with more about it
  if (!big.length) return [];
  const best = Math.max(...big.map(m => xpOf(m.cr))); big = big.filter(m => xpOf(m.cr) >= best * .6);
  const any = l => l[Math.floor(rng() * l.length)], small = b => foes.filter(m => m.name !== b.name && xpOf(m.cr) <= xpOf(b.cr) / 3 && bandOf(m) === bandOf(b)), fresh = l => { const f = l.filter(m => !avoid.includes(m.name)); return f.length ? f : l; };
  const led = big.filter(b => small(b).length), boss = any(fresh(led.length && rng() < .6 ? led : big)), out = [boss]; let left = Math.max(budget - xpOf(boss.cr), T.SPARE), kin = small(boss);
  if (!kin.length) { const one = foes.filter(m => xpOf(m.cr) <= Math.min(left, xpOf(boss.cr) / 3)); if (one.length) { const name = any(one).name; kin = one.filter(m => m.name === name); } }   // it keeps some creature of the place about it
  while (out.length <= helpers) { const ok = kin.filter(m => xpOf(m.cr) <= left); if (!ok.length) break; const m = any(ok); out.push(m); left -= xpOf(m.cr); }
  return out;
}
/** Pick monsters that fit the budget, out of the pool within reach of the party's level. Most often a pack: one creature, then more of it or of its band; otherwise a random mix. */
export function pickMonsters(pool, levels, rng = Math.random, {maxCount = 6, avoid = [], share = 1, many = false, pack = PACK, mini = MINI, hp = 0, least = 0, T = FIVE} = {}) {   // least (MD-170): only creatures of which that many fit the budget, when there are any; share: that part of the budget; many: one kind of creature, three or more, when the budget allows (PD-450)
  const xpOf = cr => T.worth(crNum(cr), levels), top = Math.max(...levels, 1), budget = T.budget(levels) * share, small = m => xpOf(m.cr) * least * T.crowd(least) <= budget * 1.1, all = pool.filter(m => { const c = crNum(m.cr); return xpOf(m.cr) > 0 && c <= top + 1 && T.foe(c) && !LIVESTOCK.test(m.name || ''); });
  const crowd = least ? all.filter(small) : [], cands = crowd.length ? crowd : all;
  if (!cands.length) return [];
  const fresh = cands.filter(m => !avoid.includes(m.name)), from = fresh.length >= 3 && fresh.some(m => xpOf(m.cr) * T.crowd(1) <= budget * 1.1) ? fresh : cands;   // vary between runs when there is room to; new ones that are all too strong for this party leave the room empty (MD-242)
  const any = l => l[Math.floor(rng() * l.length)], total = l => l.reduce((n, m) => n + xpOf(m.cr), 0) * T.crowd(l.length), within = l => total(l) <= budget * 1.1;
  if (many) { const n = c => { let k = 0; while (k < maxCount && within(Array(k + 1).fill(c))) k++; return k; }, small = from.filter(c => n(c) >= 3); if (small.length) { const c = any(small); return Array(n(c)).fill(c); } }
  if (!least && rng() < mini) { const l = pickBoss(from, levels, rng, {share: share * MINI_SHARE, over: 1, helpers: Math.min(3, maxCount - 1), hp, T}); if (l.reduce((n, m) => n + xpOf(m.cr), 0) >= budget * .35) return l; }   // too weak for this party: something else
  const horde = !!least || rng() < HORDE, most = l => l.length < maxCount && (horde || l.length < 4 || total(l) < budget * .5), room = (l, m) => horde || l.filter(o => o.name === m.name).length < 3 || total(l) < budget * .5;
  if (rng() < pack) {
    let best = null;
    for (let tries = 0; tries < 12; tries++) {   // a few packs, until one is a match for the party; else the strongest of them
      const first = any(from); if (!within([first, first])) continue;
      const kin = cands.filter(m => bandOf(m) === bandOf(first)), out = [first];
      while (most(out)) { const ok = kin.filter(m => within([...out, m]) && room(out, m)); if (!ok.length) break; const last = out[out.length - 1]; out.push(ok.includes(last) && rng() < .5 ? last : any(ok)); if (total(out) >= budget * .9) break; }
      if (out.length > 1 && (!best || total(out) > total(best))) best = out; if (best && total(best) >= budget * .7) break;
    }
    if (best) return best;
  }
  const pick = [];
  for (let guard = 0; guard < 40 && most(pick); guard++) {
    const m = any(from); if (!room(pick, m)) continue;
    if (!within([...pick, m])) { if (pick.length) break; else continue; }
    pick.push(m); if (total(pick) >= budget * 0.8) break;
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
const CELLS = {Tiny: 1, Small: 1, Medium: 1, Large: 2, Huge: 3, Gargantuan: 4};
const plain = (map, x, y, sz) => { for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) if (!'ou'.includes(kindAt(map, x + i, y + j))) return false; return true; };   // open floor (or fog over it): never walls, doors, water, rough, cover

/** Where a creature of `sz` squares a side can get to when it sets out from about `start`, doors standing open: a Set of cells (its top left corner). null for one square: `distances` says it. */
export function roams(map, start, sz) {
  if (sz < 2) return null;
  const open = {...map, cells: map.cells.map(c => c === 'D' || c === 'L' ? 'O' : c === 'u' ? 'o' : c)}, ok = (x, y) => x >= 0 && y >= 0 && x + sz <= map.w && y + sz <= map.h && fits(open, x, y, sz), seen = new Set(), q = [];
  const add = (x, y) => { const k = y * map.w + x; if (!seen.has(k) && ok(x, y)) { seen.add(k); q.push([x, y]); } };
  for (let y = start.y - sz; y <= start.y + 1; y++) for (let x = start.x - sz; x <= start.x + 1; x++) add(x, y);   // next to the start or on it
  while (q.length) { const [x, y] = q.shift(); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && (!dx || !dy || (ok(x + dx, y) && ok(x, y + dy)))) add(x + dx, y + dy); }
  return seen;
}
/** Place `things` ({sz}) on plain floor: far from `start` (>= minFar cells), not touching each other; the later a thing, the farther. Returns [{x, y}] aligned with things (null if nowhere). */
export function place(map, things, start, rng = Math.random, {minFar = 6, maxFar = Infinity, taken = [], near = null, together = false} = {}) {   // near: a spot to gather around instead of the way in (PD-450); together: a pack: the others stand around the first
  const dist = distances(map, start), used = [...taken], out = [], big = new Map();   // big: MD-75
  const cells = [...dist.entries()].map(([k, n]) => ({x: k % map.w, y: Math.floor(k / map.w), n})).filter(c => c.n >= minFar && c.n <= maxFar); if (near) { const by = distances(map, near); for (const c of cells) c.n = by.get(c.y * map.w + c.x) ?? 9999; }
  let by = null; for (const t of things) {
    if (together && !by && out[0]) by = distances(map, out[0]);
    const sz = t.sz || 1; if (!big.has(sz)) big.set(sz, roams(map, start, sz));
    let ok = cells.filter(c => plain(map, c.x, c.y, sz) && dist.has(c.y * map.w + c.x) && !used.some(u => Math.abs(u.x - c.x) <= (u.sz || 1) && Math.abs(u.y - c.y) <= (u.sz || 1) || (c.x < u.x + (u.sz || 1) + 1 && u.x < c.x + sz + 1 && c.y < u.y + (u.sz || 1) + 1 && u.y < c.y + sz + 1)));
    if (!ok.length) { out.push(null); continue; }
    if (big.get(sz)) { const free = ok.filter(c => big.get(sz).has(c.y * map.w + c.x) && (!near || c.n <= 7)); if (free.length) ok = free; }   // MD-75: a big one stands where it can come out, if there is such a place; one with a post (the prize, a captive) stays by it
    const far = c => by ? by.get(c.y * map.w + c.x) ?? 9999 : c.n; ok.sort((a, b) => far(a) - far(b));
    const c = ok[Math.min(ok.length - 1, Math.floor(rng() * Math.min(ok.length, by ? 4 : 12)))];   // a random one of the dozen nearest qualifying cells: monsters spread through the map, not all at the far end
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

/** PD-450: what the rolled trouble does with a scene. Pure: `pool` already fits the place. Returns {picks, spots, posts, reward: {x, y}|null, npc: {x, y, hurt}|null}; spots and posts line up with picks (spots: null = no room; posts: it guards something, or lies in wait, and does not wander: MD-89).
    ambush: close by; guards: around the prize; nest: many of one small kind; captive: around the captive; race: half way to the prize; wounded: a survivor near the way in; two groups: one near, one at the prize; quiet: far off, by the prize. */
export function layScene(map, start, pool, levels, rng, trouble, {taken = [], avoid = [], tough = TOUGH.hard, boss = null, hp = 0, least = 0, most = 0, T = FIVE} = {}) {   // least, most: how many monsters a hard room aims for (MD-170)
  const sizeOf = m => ({sz: CELLS[m.size] || 1}), opt = {avoid, share: tough, hp, T, ...(least ? {least, maxCount: most} : {})}, half = least ? {least: Math.ceil(least / 2), maxCount: Math.ceil(most / 2)} : {maxCount: 4}, reward = rewardSpot(map, start, taken), busy = reward ? [...taken, reward] : [...taken];
  const lay = (picks, o) => { const at = place(map, picks.map(sizeOf), start, rng, {taken: busy, together: true, ...o}); picks.forEach((p, i) => { if (!at[i]) at[i] = place(map, [sizeOf(p)], start, rng, {taken: busy.concat(at.filter(Boolean)), minFar: 3})[0]; if (at[i]) busy.push({...at[i], ...sizeOf(p)}); }); return at; };   // no room where they belong: anywhere away from the party
  if (trouble === 'welcome') return {picks: [], spots: [], posts: [], reward: null, npc: null};   // MD-32: only people (traders.js)
  let npc = null; const spot = o => { const p = place(map, [{}], start, rng, {taken: busy, ...o})[0] || place(map, [{}], start, rng, {taken: busy, minFar: 2})[0]; if (p) busy.push(p); return p; };
  if (trouble === 'captive') npc = spot({minFar: 9}); if (trouble === 'wounded') { npc = spot({minFar: 2, maxFar: 5}); if (npc) npc = {...npc, hurt: true}; }
  if (boss && boss.length) return {picks: boss, spots: lay(boss, reward ? {near: reward} : {minFar: 10}), posts: boss.map(() => true), reward, npc};   // MD-60: it guards the prize, whatever else goes on
  if (trouble === 'two-groups') {
    const a = pickMonsters(pool, levels, rng, {...opt, share: tough / 2, ...half}), theirs = new Set(a.map(bandOf)), b = pickMonsters(pool, levels, rng, {avoid: [...avoid, ...pool.filter(m => theirs.has(bandOf(m))).map(m => m.name)], share: tough / 2, mini: 0, ...half, T}), one = a.length + b.length ? [a, b] : [pickMonsters(pool, levels, rng, opt), []];   // too small a party for two groups: one
    return {picks: one.flat(), spots: [...lay(one[0], {minFar: 6}), ...lay(one[1], reward ? {near: reward} : {minFar: 10})], posts: [...one[0].map(() => false), ...one[1].map(() => !!reward)], reward, npc};
  }
  const picks = pickMonsters(pool, levels, rng, trouble === 'nest' ? {...opt, many: true, maxCount: Math.max(8, most)} : opt);
  const mid = trouble === 'race' && reward ? (d => { const far = d.get(reward.y * map.w + reward.x) || 0; let best = null; for (const [k, n] of d) { const c = {x: k % map.w, y: Math.floor(k / map.w)}; if (plain(map, c.x, c.y, 1) && (!best || Math.abs(n - far / 2) < best.e)) best = {...c, e: Math.abs(n - far / 2)}; } return best; })(distances(map, start)) : null;
  const how = trouble === 'ambush' ? {minFar: 5} : trouble === 'captive' && npc ? {near: npc} : trouble === 'race' && mid ? {near: mid} : ['guards', 'quiet'].includes(trouble) && reward ? {near: reward, minFar: trouble === 'quiet' ? 10 : 6} : trouble === 'wounded' ? {minFar: 8} : {};
  const post = trouble === 'ambush' || !!how.near && trouble !== 'race';
  return {picks, spots: lay(picks, how), posts: picks.map(() => post), reward, npc};
}
