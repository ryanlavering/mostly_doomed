/* MD-236 (owner, 2026-12-31): "Secret doors: If the map has one, it should have a hint in a monument or dialogue … Inside should be a legitimately secret space with a guaranteed reward of high value." Pure.
   A secret room is a pocket in the rock with one hidden door and no other way in. Where it is stands in no record of its own: it is what the hidden doors of the DM's map close off (vaultOf). */
import { kindAt, encode, decode } from './grid.js';
import { reach, random, hash, builderOf } from './gen.js';

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], dry = k => k === 'o' || k === 'd', at = c => c.split(',').map(Number), cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
/** How many of the maps have one: built places more often than caves; there is no wall to hide it in under the sky. */
export const ODDS = { rooms: .4, caves: .25 };
const SIZES = [[3, 3], [3, 2], [2, 3], [2, 2]];

/** The floor behind the door 'x,y' that is cut off by it, the farthest from the door first: [{x, y}]; [] when it joins two places one can walk to. */
export function pocketOf(m, door) {
  const e = (m.entries || [])[0]; if (!e) return []; const shut = [...new Set([...(m.secret || []), door])], out = reach(m, e.x, e.y, shut), [x, y] = at(door), beside = SIDES.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).filter(c => dry(kindAt(m, c.x, c.y))), in_ = beside.find(c => !out.has(c.y * m.w + c.x));
  if (!in_ || !beside.some(c => out.has(c.y * m.w + c.x))) return []; return [...reach(m, in_.x, in_.y, shut)].map(i => ({ x: i % m.w, y: Math.floor(i / m.w) })).filter(c => dry(kindAt(m, c.x, c.y))).sort((a, b) => cheb(b, { x, y }) - cheb(a, { x, y }));
}
/** The first secret room of a map, not one with a way out of its own (passage.js): {door: 'x,y', spots: [{x, y}, ...] (its floor, the farthest from the door first)}, or null. `m` = the DM's own map with its doors as they are. */
export function vaultOf(m) {
  for (const door of m.secret || []) { const spots = pocketOf(m, door); if (spots.length && !(m.entries || []).some(e => spots.some(c => c.x === e.x && c.y === e.y))) return { door, spots }; } return null;
}
const LEAST = 4, MOST = 30;
/** `m` with the only door of a small room hidden, or null when no room has just one: no way in or out of the place may be in it. */
export function shutOff(m, R) {
  const e = m.entries[0], good = [];
  m.cells.forEach((k, i) => { if (k !== 'D' && k !== 'L') return; const x = i % m.w, y = Math.floor(i / m.w), door = x + ',' + y, out = reach(m, e.x, e.y, [door]), c = SIDES.map(([dx, dy]) => [x + dx, y + dy]).find(([a, b]) => dry(kindAt(m, a, b)) && !out.has(b * m.w + a)); if (!c) return;
    const room = reach(m, c[0], c[1], [door]), floor = [...room].filter(j => dry(m.cells[j])).length; if (floor >= LEAST && room.size <= MOST && !m.entries.some(q => room.has(q.y * m.w + q.x))) good.push({ i, door }); });
  if (!good.length) return null; const f = R.pick(good), cells = [...m.cells]; cells[f.i] = 'D'; return { ...m, cells, secret: [f.door] };
}
/** `m` with a corner of a room walled off, or null: whatever else could be walked to still can, and most of that room is left. */
export function wallOff(m, R) {
  const e = m.entries[0], out = reach(m, e.x, e.y, []), good = [], soft = 'odht';
  for (const [w, h] of SIZES.slice(1)) for (let y = 1; y + h < m.h; y++) for (let x = 1; x + w < m.w; x++) {
    let ok = true, turn = []; for (let j = -1; j <= h && ok; j++) for (let i = -1; i <= w && ok; i++) { const k = kindAt(m, x + i, y + j), ring = i < 0 || j < 0 || i === w || j === h; if (ring ? k !== 's' && !soft.includes(k) : !soft.includes(k)) ok = false; else if (ring && k !== 's') turn.push([x + i, y + j]); }
    if (!ok || !turn.length || turn.length > w + h + 1 || m.entries.some(q => q.x >= x - 3 && q.x <= x + w + 2 && q.y >= y - 3 && q.y <= y + h + 2)) continue; good.push({ x, y, w, h, turn });
  }
  for (let n = 0; n < 40 && good.length; n++) {
    const f = good.splice(R.int(0, good.length - 1), 1)[0], cells = [...m.cells], set = (x, y, k) => { cells[y * m.w + x] = k; }; for (const [x, y] of f.turn) set(x, y, 's'); for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) set(f.x + i, f.y + j, 'o');
    const c = { ...m, cells }, left = reach(c, e.x, e.y, []); if (left.size !== out.size - f.turn.length - f.w * f.h) continue;
    const ways = f.turn.flatMap(([x, y]) => SIDES.filter(([dx, dy]) => dry(kindAt(c, x + dx, y + dy)) && left.has((y + dy) * m.w + x + dx) && x - dx >= f.x && x - dx < f.x + f.w && y - dy >= f.y && y - dy < f.y + f.h).map(() => [x, y])); if (!ways.length) continue;
    const d = R.pick(ways); set(d[0], d[1], 'D'); return { ...m, cells, secret: [d.join(',')] };
  }
  return null;
}
/** `m` with a secret room cut into its rock, or null when there is no place for one. Rock stays on every side of it, corners too, so nothing but the door gives onto it. */
export function carve(m, R) {
  const e = m.entries[0], out = reach(m, e.x, e.y, m.secret || []), rock = (x, y) => kindAt(m, x, y) === 's';
  for (const [w, h] of SIZES) {
    const fits = [];
    for (let y = 2; y + h < m.h - 1; y++) for (let x = 2; x + w < m.w - 1; x++) {
      let ok = true; for (let j = -1; j <= h && ok; j++) for (let i = -1; i <= w && ok; i++) ok = rock(x + i, y + j); if (!ok) continue;
      for (let j = 0; j < h; j++) for (const [dx, wx] of [[-1, x - 1], [1, x + w]]) fits.push({ x, y, d: [wx, y + j], o: [wx + dx, y + j] });
      for (let i = 0; i < w; i++) for (const [dy, wy] of [[-1, y - 1], [1, y + h]]) fits.push({ x, y, d: [x + i, wy], o: [x + i, wy + dy] });
    }
    const good = fits.filter(f => dry(kindAt(m, ...f.o)) && out.has(f.o[1] * m.w + f.o[0]) && !m.entries.some(q => cheb(q, { x: f.o[0], y: f.o[1] }) < 3)); if (!good.length) continue;
    const f = R.pick(good), cells = [...m.cells]; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) cells[(f.y + j) * m.w + f.x + i] = 'o'; cells[f.d[1] * m.w + f.d[0]] = 'D';
    return { ...m, cells, secret: [...(m.secret || []), f.d.join(',')] };
  }
  return null;
}
/** The record of a new scene's map: a hidden door in it leads to a secret room, or there is none. One that only joined two known places becomes wall. The same map always gets the same (its own dice). */
export function withVault(rec, place, odds = ODDS[builderOf(place)] || 0) {
  const m0 = decode(rec.enc); if (!m0 || !(rec.entries || []).length) return rec; const m = { ...m0, cells: [...m0.cells], entries: rec.entries, secret: rec.secret || [] };
  if (vaultOf(m)) return rec; for (const c of m.secret) { const [x, y] = at(c); m.cells[y * m.w + x] = 's'; } m.secret = [];
  const R = random(hash('vault|' + rec.enc)), made = (R() < odds && (shutOff(m, R) || carve(m, R) || wallOff(m, R))) || m;
  return made.secret.length || (rec.secret || []).length ? { ...rec, enc: encode({ w: m.w, h: m.h, cells: made.cells }), secret: made.secret } : rec;
}

const SIGNS = ['The dust around it is swept to one side, over and over.', 'A cold draft blows here, and no window is near.', 'Somebody has counted steps on it, in chalk.', 'The scratches on the floor run straight into the stone.', 'It was moved here to cover something up, and badly.'];
const RUMORS = ['They built one room more than there are doors.', 'I hear knocking there at night. Walls do not knock.', 'My uncle walked up to that wall once and was gone for an hour.', 'The old owner carried a chest that way. He came back without it.'];
const WAY = (dx, dy) => { const a = Math.abs(dx), b = Math.abs(dy), ns = dy < 0 ? 'north' : 'south', ew = dx < 0 ? 'west' : 'east'; return a > 2 * b ? ew : b > 2 * a ? ns : `${ns}-${ew}`; };
/** `feats` with the hint to a hidden door in one of them: a thing that hides nothing yet, or somebody one can talk to (never a trader's, a story's or a paid one's own words). Easy to notice. */
export function hinted(feats, door, rng = Math.random, keep = []) {   // keep: leave these alone
  const free = feats.filter(f => !keep.includes(f) && !(f.hides && (f.hides.loot || f.hides.door || f.hides.clue)) && !f.trade), plain = free.filter(f => f.who || !f.hides), l = plain.length ? plain : free; if (!l.length) return feats;
  const f = l[Math.floor(rng() * l.length)], [x, y] = at(door), way = WAY(x - f.x, y - f.y), say = f.who ? RUMORS : SIGNS, text = say[Math.floor(rng() * say.length)];
  return feats.map(q => q === f ? { ...f, dc: Math.min(f.dc, 9), hides: { text: f.who ? `${text} Look at the wall to the ${way}.` : `${text} Something is odd about the wall to the ${way}.`, clue: door } } : q);
}
/** About where to search, for one who has had the hint: a square one can stand on within 10 ft of the door, so that it does not say which stone. [x, y], or null. */
export function aboutThere(m, door, rng = Math.random) {
  const [x, y] = at(door), e = (m.entries || [])[0]; if (!e || !(m.secret || []).includes(door)) return null; const out = reach(m, e.x, e.y, m.secret), l = [];
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (dry(kindAt(m, x + i, y + j)) && out.has((y + j) * m.w + x + i)) l.push([x + i, y + j]);
  return l.length ? l[Math.floor(rng() * l.length)] : null;
}
