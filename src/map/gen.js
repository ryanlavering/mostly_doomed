/* PD-449: random maps (docs/design/solo-adventure.md). Pure and seeded: the same {place, layout, w, h, seed} gives the same map, in the record form a sample map has.
   Three builders: rooms and doors, caves (cellular automaton), open ground. Each is drawn with the way in on the left, then turned to a random side.
   A try that fails check() is thrown away and the next derived seed is used, so what comes out is always playable. No Math.random. */
import { makeMap, kindAt, setKind, coverKind } from './grid.js';
import { startSpots, distances } from './scene.js';
import { wayDir } from './entries.js';
import { farm } from './farm.js';

/* builder; way-in name (`dir`: it is a stair or a hatch); `out`: what the way out can be; `more`: further ways, up to two (MD-5: so that a journey can branch); label; for caves and open ground, what walls are made of is always solid ('s'); `gap` is what a split is made of: water, or a drop (solid) */
const PLACE = {
  'warehouse': { b: 'rooms', label: 'Warehouse', way: 'Loading door', out: [['Back door']], more: [['Side door'], ['Cellar hatch', 'down'], ['Loft ladder', 'up']], gap: 'w' },
  'tavern': { b: 'rooms', label: 'Tavern', way: 'Front door', out: [['Back door'], ['Cellar stairs', 'down']], more: [['Side door'], ['Kitchen door'], ['Stairs up', 'up'], ['Cellar stairs', 'down']], gap: 'w' },
  'street-market': { b: 'open', label: 'Street market', way: 'Street', out: [['Far street']], more: [['Alley'], ['Side street'], ['Sewer grate', 'down']], gap: 'w' },
  'sewer': { b: 'rooms', label: 'Sewer', way: 'Drain hatch', dir: 'up', out: [['Outfall'], ['Ladder down', 'down']], more: [['Side pipe'], ['Low pipe'], ['Manhole', 'up'], ['Ladder down', 'down']], gap: 'w' },
  'crypt': { b: 'rooms', label: 'Crypt', way: 'Crypt stair', dir: 'up', out: [['Stairs down', 'down'], ['Old tunnel']], more: [['Broken wall'], ['Burial shaft', 'down'], ['Robbers\' hole', 'up']], gap: 'w' },
  'cave': { b: 'caves', label: 'Cave', way: 'Cave mouth', out: [['Far tunnel'], ['Shaft down', 'down']], more: [['Narrow crack'], ['Side tunnel'], ['Shaft down', 'down'], ['Chimney', 'up']], gap: 'w' },
  'mine': { b: 'caves', label: 'Mine', way: 'Adit', out: [['Ladder down', 'down'], ['Air shaft', 'up']], more: [['Side gallery'], ['Old shaft', 'down'], ['Air shaft', 'up']], gap: 's' },
  'forest': { b: 'open', label: 'Forest', way: 'Trail', out: [['Far trail']], more: [['Side trail'], ['Deer path'], ['Hollow under roots', 'down']], gap: 'w' },
  'desert': { b: 'open', label: 'Desert', way: 'Caravan track', out: [['Far track']], more: [['Dry gully'], ['Old road'], ['Buried steps', 'down']], gap: 's' },
  'swamp': { b: 'open', label: 'Swamp', way: 'Causeway', out: [['Far bank']], more: [['Log path'], ['Dike'], ['Sinkhole', 'down']], gap: 'w' },
  'coast': { b: 'open', label: 'Coast', way: 'Shore path', out: [['Far shore']], more: [['Cliff path'], ['Dune path'], ['Sea cave', 'down']], gap: 'w' },
  'ruined-keep': { b: 'rooms', label: 'Ruined keep', way: 'Broken gate', out: [['Postern'], ['Tower stairs', 'up'], ['Dungeon stairs', 'down']], more: [['Breach'], ['Side gate'], ['Tower stairs', 'up'], ['Dungeon stairs', 'down']], gap: 'w' },
  /* not on the die: a building leads to them (world.js) */
  'cellar': { b: 'rooms', label: 'Cellar', way: 'Cellar steps', dir: 'up', out: [['Bricked-up arch'], ['Drain cover', 'down']], more: [['Low door'], ['Coal tunnel'], ['Old well', 'down']], gap: 'w' },
  'upper-floor': { b: 'rooms', label: 'Upper floor', way: 'Stairs down', dir: 'down', out: [['Roof walk'], ['Attic ladder', 'up']], more: [['Balcony'], ['Plank to the next roof'], ['Ladder up', 'up']], gap: 's' },
  'farm': { b: 'open', label: 'Farm', way: 'Farm gate', out: [['Far field']], more: [['Cart track'], ['Gap in the hedge'], ['Root cellar', 'down']], gap: 'w' },   // MD-277: a road leads there
};
export const PLACES = Object.keys(PLACE);
export const LAYOUTS = ['one-big-space', 'two-halves', 'ring', 'maze-of-rooms', 'long-passage', 'split-by-water-or-a-chasm'];
export const builderOf = place => PLACE[place]?.b;
const MIN = 12, MAXSIDE = 48, TRIES = 40;

export const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
/** mulberry32 */
export function random(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));   // inclusive
  r.pick = l => l[Math.floor(r() * l.length)];
  r.chance = p => r() < p;
  return r;
}

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], AROUND = [...SIDES, [1, 1], [1, -1], [-1, 1], [-1, -1]];
const fill = (m, x0, y0, x1, y1, k) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) setKind(m, x, y, k); };
const inner = (m, x, y) => x > 0 && y > 0 && x < m.w - 1 && y < m.h - 1;
const each = (m, f) => { for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) f(x, y, m.cells[y * m.w + x]); };
const isDoor = k => k === 'D' || k === 'O' || k === 'L';

/** Cells that can be walked to from (x, y), four ways, through ordinary doors; a secret door counts as wall. */
export function reach(m, x, y, secret = []) {
  const no = new Set(secret), seen = new Set([y * m.w + x]), q = [[x, y]];
  while (q.length) {
    const [cx, cy] = q.pop();
    for (const [dx, dy] of SIDES) {
      const a = cx + dx, b = cy + dy, i = b * m.w + a, k = kindAt(m, a, b);
      if (k === 's' || k === 'L' || k === 'H' || k === 'T' || seen.has(i) || no.has(a + ',' + b)) continue;
      seen.add(i); q.push([a, b]);
    }
  }
  return seen;
}

/** What is wrong with a map, or '' when it is good: all floor reachable, a way in by the edge with room for six, room for monsters 6 or more squares off, some cover. */
export function check(m) {
  const e = m.entries?.[0]; if (!e) return 'no way in';
  if (Math.min(e.x, e.y, m.w - 1 - e.x, m.h - 1 - e.y) > 1) return 'way in not by the edge';
  const got = reach(m, e.x, e.y, m.secret), no = new Set(m.secret);
  let lost = 0, cover = 0, open = 0, far = 0, big = false;
  const clear = (x, y) => kindAt(m, x, y) === 'o' && Math.max(Math.abs(x - e.x), Math.abs(y - e.y)) >= 6;
  each(m, (x, y, k) => {
    if (k !== 's' && k !== 'H' && k !== 'T') { open++; if (!got.has(y * m.w + x) && !no.has(x + ',' + y)) lost++; }
    if (coverKind(k)) cover++;
    if (clear(x, y)) { far++; if (!big && clear(x + 1, y) && clear(x, y + 1) && clear(x + 1, y + 1)) big = true; }
  });
  if (lost) return 'floor cut off';
  const six = startSpots(m, [1, 2, 3, 4, 5, 6], [e.x, e.y], []);
  if (six.length < 6 || six.some(s => kindAt(m, s.x, s.y) !== 'o' || Math.max(Math.abs(s.x - e.x), Math.abs(s.y - e.y)) > 3)) return 'no room for the party';
  if (far < 12 || !big) return 'no room for monsters';
  const x = m.entries[1]; if (!x) return 'no way out';
  if (Math.min(x.x, x.y, m.w - 1 - x.x, m.h - 1 - x.y) > 1 || kindAt(m, x.x, x.y) !== 'o' || !got.has(x.y * m.w + x.x)) return 'way out not on open floor by the edge';
  if (Math.max(Math.abs(x.x - e.x), Math.abs(x.y - e.y)) < 8) return 'way out too near';
  if (cover < 6) return 'no cover';
  return open < m.w * m.h * 0.2 ? 'too cramped' : '';
}

/* ---- rooms and doors ---- */
const doorKind = (R, place) => place === 'ruined-keep' ? R.pick(['O', 'o', 'd', 'D']) : place === 'sewer' ? R.pick(['D', 'o', 'O']) : R.pick(['D', 'D', 'O']);
/** Cut a wall into two rooms again and again, one door in each cut; a cut never ends against a door. */
function split(m, R, place, x0, y0, x1, y1) {
  const w = x1 - x0 + 1, h = y1 - y0 + 1, across = w < h || w === h && R.chance(0.5);
  if (Math.max(w, h) < 9 || (w * h < 80 && R.chance(0.4))) return;
  const lo = (across ? y0 : x0) + 3, hi = (across ? y1 : x1) - 3, ok = [];
  for (let s = lo; s <= hi; s++) if (across ? kindAt(m, x0 - 1, s) === 's' && kindAt(m, x1 + 1, s) === 's' : kindAt(m, s, y0 - 1) === 's' && kindAt(m, s, y1 + 1) === 's') ok.push(s);
  if (!ok.length) return;
  const s = R.pick(ok), a = across ? x0 : y0, b = across ? x1 : y1, at = R.int(a, b);
  for (let i = a; i <= b; i++) across ? setKind(m, i, s, 's') : setKind(m, s, i, 's');
  const door = p => across ? setKind(m, p, s, doorKind(R, place)) : setKind(m, s, p, doorKind(R, place));
  door(at); if (b - a > 8) door(at - a > b - at ? R.int(a, a + 2) : R.int(b - 2, b));
  if (across) { split(m, R, place, x0, y0, x1, s - 1); split(m, R, place, x0, s + 1, x1, y1); }
  else { split(m, R, place, x0, y0, s - 1, y1); split(m, R, place, s + 1, y0, x1, y1); }
}

function rooms(R, W, H, place, layout) {
  const m = makeMap(W, H, 's'), X = W - 2, Y = H - 2, mid = W >> 1, cy = H >> 1;
  fill(m, 1, 1, X, Y, 'o');
  let entryY = null;
  if (layout === 'two-halves') {
    const at = mid + R.int(-2, 2);
    fill(m, at, 1, at, Y, 's'); setKind(m, at, R.int(2, cy - 2), doorKind(R, place)); setKind(m, at, R.int(cy + 1, Y - 1), doorKind(R, place));
  } else if (layout === 'ring') {
    const x0 = R.int(5, 6), x1 = W - 1 - R.int(4, 6), y0 = R.int(4, 5), y1 = H - 1 - R.int(4, 5);
    fill(m, x0, y0, x1, y1, 's'); fill(m, x0 + 1, y0 + 1, x1 - 1, y1 - 1, 'o');
    setKind(m, x0, R.int(y0 + 1, y1 - 1), doorKind(R, place)); setKind(m, x1, R.int(y0 + 1, y1 - 1), doorKind(R, place));
    if (R.chance(0.6)) setKind(m, R.int(x0 + 1, x1 - 1), R.pick([y0, y1]), doorKind(R, place));
  } else if (layout === 'maze-of-rooms') split(m, R, place, 1, 1, X, Y);
  else if (layout === 'long-passage') {
    const c = cy + R.int(-1, 0);
    entryY = c;
    for (const [wall, y0, y1] of [[c - 2, 1, c - 3], [c + 2, c + 3, Y]]) {
      fill(m, 1, wall, X, wall, 's');
      for (let x = 1; x <= X;) {
        let end = x + R.int(3, 6); if (X - end < 4) end = X;
        if (end < X) fill(m, end + 1, Math.min(y0, wall), end + 1, Math.max(y1, wall), 's');
        setKind(m, R.int(x, end), wall, doorKind(R, place));
        x = end + 2;
      }
    }
  } else if (layout === 'split-by-water-or-a-chasm') {
    const at = mid + R.int(-2, 1), wide = R.int(2, 3), gap = PLACE[place].gap;
    fill(m, at, 1, at + wide - 1, Y, gap);
    for (const y of [R.int(2, cy - 3), R.int(cy + 1, Y - 2)]) fill(m, at, y, at + wide - 1, y + 1, 'o');
  } else {   // one big space
    for (let x = R.int(5, 6); x < X - 2; x += R.int(4, 6)) for (const y of [3, Y - 2]) setKind(m, x, y, 's');
  }
  return { m, entryY };
}

/* ---- furniture and ground, shared ---- */
/** Lay `n` copies of one of `shapes` ([dx, dy, kind][]) on open floor, away from doors. `apart`: no other cover on any square around it, corners too. */
function lay(m, R, shapes, n, keep, apart = false) {
  for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) {
    const s = R.pick(shapes), x = R.int(1, m.w - 2), y = R.int(1, m.h - 2);
    if (!s.every(([dx, dy]) => inner(m, x + dx, y + dy) && !keep(x + dx, y + dy) && kindAt(m, x + dx, y + dy) === 'o' && AROUND.every(([a, b]) => { const k = kindAt(m, x + dx + a, y + dy + b); return !isDoor(k) && !(apart && coverKind(k)) && (k !== 's' || !s.some(c => c[2] === 's')); }))) continue;
    for (const [dx, dy, k] of s) setKind(m, x + dx, y + dy, k);
    i++;
  }
}
const block = (w, h, k) => Array.from({ length: w * h }, (_, i) => [i % w, Math.floor(i / w), k]);
/** A round patch of rough ground or water over open floor. */
function patches(m, R, k, n, rad, keep) {
  for (let i = 0; i < n; i++) {
    const cx = R.int(1, m.w - 2), cy = R.int(1, m.h - 2), r = R.int(1, rad);
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++)
      if (kindAt(m, x, y) === 'o' && !keep(x, y) && (x - cx) ** 2 + (y - cy) ** 2 <= r * r + R.int(-1, 1)) setKind(m, x, y, k);
  }
}

const LINES = [block(1, 1, 'h'), block(2, 1, 'h'), block(1, 2, 'h'), block(3, 1, 'h'), block(1, 3, 'h')];
/** MD-174: up to `n` large things of two by two squares, with a clear square all round and off the walls; returns `keep` with the squares about them added, so that nothing is put beside them later. */
function large(m, R, kinds, n, keep) {
  const got = [], off = (x, y) => keep(x, y) || AROUND.some(([a, b]) => kindAt(m, x + a, y + b) !== 'o'), room = [];
  each(m, (x, y) => { if ([[0, 0], [1, 0], [0, 1], [1, 1]].every(([a, b]) => inner(m, x + a, y + b) && kindAt(m, x + a, y + b) === 'o' && !off(x + a, y + b))) room.push([x, y]); });
  while (got.length < n && room.length) { const [x, y] = room.splice(R.int(0, room.length - 1), 1)[0]; if (got.some(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y)) < 5)) continue; got.push([x, y]); fill(m, x, y, x + 1, y + 1, R.pick(kinds)); }
  return (x, y) => keep(x, y) || got.some(([a, b]) => x >= a - 1 && x <= a + 2 && y >= b - 1 && y <= b + 2);
}
const FURNISH = {
  'warehouse': (m, R, n, keep) => { lay(m, R, [block(2, 2, 't'), block(3, 1, 't'), block(1, 3, 't'), block(2, 2, 'h')], n * 13, keep); lay(m, R, [block(1, 1, 'h')], n * 8, keep); },
  /* MD-172: tables and chairs stand in lines of three at most, with a clear square around each line (owner, 2026-12-29) */
  'tavern': (m, R, n, keep) => { lay(m, R, [block(3, 1, 'h')], 1, keep, true); lay(m, R, [block(1, 1, 't')], n * 2, keep, true); lay(m, R, LINES, n * 15, keep, true); },
  'sewer': (m, R, n, keep) => { patches(m, R, 'w', n * 4, 2, keep); patches(m, R, 'd', n * 2, 1, keep); lay(m, R, [block(1, 1, 'h'), block(2, 1, 'h')], n * 4, keep); lay(m, R, [block(1, 1, 's'), block(1, 1, 't')], n * 2, keep); },
  'crypt': (m, R, n, keep) => { keep = large(m, R, ['H', 'T'], n, keep); lay(m, R, [block(1, 2, 'h'), block(2, 1, 'h')], n * 5, keep); lay(m, R, [block(1, 1, 's'), block(1, 1, 't')], n * 3, keep); patches(m, R, 'd', n, 1, keep); },
  'cellar': (m, R, n, keep) => { lay(m, R, [block(3, 1, 'h'), block(1, 3, 'h'), block(2, 1, 't'), block(1, 2, 't')], n * 8, keep); lay(m, R, [block(1, 1, 'h'), block(1, 1, 't')], n * 7, keep); patches(m, R, 'd', n, 1, keep); patches(m, R, 'w', 1, 1, keep); },   // barrel racks, crates, a puddle
  'upper-floor': (m, R, n, keep) => { lay(m, R, [block(1, 1, 't'), block(2, 1, 't')], n * 5, keep, true); lay(m, R, LINES, n * 11, keep, true); patches(m, R, 'd', n, 1, keep); },   // beds and tables, wardrobes, broken boards
  'ruined-keep': (m, R, n, keep) => {
    for (let i = 0; i < n * 5; i++) { const x = R.int(2, m.w - 3), y = R.int(2, m.h - 3); if (kindAt(m, x, y) === 's') setKind(m, x, y, 'd'); }   // breaches in the inner walls
    keep = large(m, R, ['h', 'T'], n, keep); patches(m, R, 'd', n * 5, 2, keep); lay(m, R, [block(1, 1, 'h'), block(2, 1, 'h'), [[0, 0, 't'], [1, 1, 'h']]], n * 6, keep); lay(m, R, [block(1, 1, 's'), block(1, 1, 't')], n * 2, keep);
  },
};

/* ---- caves ---- */
function caves(R, W, H, place, layout) {
  const N = W * H, core = new Uint8Array(N), may = new Uint8Array(N), never = new Uint8Array(N), cx = (W - 1) / 2, cy = (H - 1) / 2, rx = (W - 3) / 2, ry = (H - 3) / 2, mine = place === 'mine';
  const at = (x, y) => y * W + x, edge = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1, open = (x, y) => { if (edge(x, y)) core[at(x, y)] = 1; };
  const blob = (bx, by, ax, ay) => { for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (((x - bx) / ax) ** 2 + ((y - by) / ay) ** 2 <= 1) open(x, y); };
  /* a tunnel 2 wide from a to b, wandering a little unless it is a mine's */
  const dig = ([x, y], [bx, by]) => {
    for (let g = 0; g < 200 && (x !== bx || y !== by); g++) {
      const horiz = y === by || x !== bx && R.chance(mine ? 0.85 : 0.5);
      if (horiz) x += Math.sign(bx - x); else y += Math.sign(by - y);
      open(x, y); open(x + 1, y); open(x, y + 1);
    }
  };
  let start = [Math.round(W * 0.3), Math.round(cy)];
  if (layout === 'one-big-space' || layout === 'split-by-water-or-a-chasm') blob(cx, cy, rx * 0.8, ry * 0.8);
  else if (layout === 'two-halves') {
    blob(W * 0.25, cy, W * 0.18, ry * 0.8); blob(W * 0.75, cy, W * 0.18, ry * 0.8);
    const y = R.int(4, H - 6), mid = W >> 1;
    for (let j = 0; j < H; j++) if (j !== y && j !== y + 1) for (let i = mid - 1; i <= mid; i++) never[at(i, j)] = 1;
    dig([Math.round(W * 0.25), y], [Math.round(W * 0.75), y]); for (let i = mid - 3; i <= mid + 2; i++) { open(i, y); open(i, y + 1); }
    start = [Math.round(W * 0.25), Math.round(cy)];
  } else if (layout === 'ring') {
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const d = Math.hypot((x - cx) / rx, (y - cy) / ry); if (d >= 0.55 && d <= 0.9) open(x, y); if (d < 0.38) never[at(x, y)] = 1; }
    start = [Math.round(cx - rx * 0.7), Math.round(cy)];
  } else if (layout === 'maze-of-rooms') {
    const nx = W >= 22 ? 3 : 2, ny = H >= 22 ? 3 : 2, c = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = [Math.round((i + 0.5) * (W - 2) / nx) + R.int(-1, 1), Math.round((j + 0.5) * (H - 2) / ny) + R.int(-1, 1)]; c.push(p); blob(p[0], p[1], Math.max(2, (W - 2) / nx / 2 - 1.5), Math.max(2, (H - 2) / ny / 2 - 1.5)); }
    for (let j = 0; j < ny; j++) for (let i = 1; i < nx; i++) dig(c[j * nx + i - 1], c[j * nx + i]);
    for (let j = 1; j < ny; j++) { const i = R.int(0, nx - 1); dig(c[(j - 1) * nx + i], c[j * nx + i]); }
    start = c[0];
  } else {   // long passage
    const pts = [];
    for (let i = 0; i <= 4; i++) pts.push([Math.round(2 + i * (W - 6) / 4), i % 2 ? R.int(3, 5) : R.int(H - 7, H - 5)]);
    for (let i = 1; i <= 4; i++) { dig(pts[i - 1], pts[i]); blob(pts[i][0], pts[i][1], R.int(2, 3), R.int(2, 3)); }
    start = pts[0];
  }
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (core[at(x, y)]) { may[at(x, y)] = 1; continue; }
    for (let j = -2; j <= 2 && !may[at(x, y)]; j++) for (let i = -2; i <= 2; i++) if (edge(x + i, y + j) && core[at(x + i, y + j)]) { may[at(x, y)] = 1; break; }
  }
  let live = Uint8Array.from({ length: N }, (_, i) => !never[i] && (core[i] || may[i] && R() < (mine ? 0.3 : layout === 'long-passage' ? 0.4 : 0.52)) ? 1 : 0);
  for (let turn = 0; turn < 3; turn++) live = live.map((v, i) => {
    if (core[i]) return never[i] ? 0 : 1;
    if (never[i] || !may[i]) return 0;
    let n = 0; for (const [dx, dy] of AROUND) n += live[i + dy * W + dx];
    return n >= 5 || n === 4 && v ? 1 : 0;
  });
  const m = makeMap(W, H, 's');
  for (let i = 0; i < N; i++) if (live[i]) m.cells[i] = 'o';
  const entryY = Math.max(2, Math.min(H - 3, start[1]));
  for (let x = 1; x <= Math.max(3, start[0]); x++) fill(m, x, entryY - 1, x, entryY + (x <= 3 ? 1 : 0), 'o');
  if (layout === 'split-by-water-or-a-chasm') {
    let x = (W >> 1) + R.int(-1, 1);
    const xs = []; for (let y = 1; y < H - 1; y++) { xs[y] = x; for (let i = x; i < x + 2; i++) if (kindAt(m, i, y) === 'o') setKind(m, i, y, PLACE[place].gap); if (R.chance(0.3)) x = Math.max(6, Math.min(W - 8, x + R.pick([-1, 1]))); }
    for (const y0 of [R.int(3, (H >> 1) - 2), R.int(H >> 1, H - 5)]) for (let y = y0; y <= y0 + 1; y++) fill(m, xs[y] - 2, y, xs[y] + 3, y, 'o');   // two dry crossings
  }
  return { m, entryY };
}

/* ---- open ground ---- */
function ground(R, W, H, place, layout) {
  const m = makeMap(W, H, 'o'); if (place === 'farm') return { m, entryY: H >> 1 }; const mid = W >> 1, cy = H >> 1, wall = (x, y) => setKind(m, x, y, 's'), market = place === 'street-market';
  /* what stands in a barrier's square: mostly solid, with a bush or a stack at random in it outdoors */
  const thick = (x, y) => setKind(m, x, y, !market && R.chance(0.12) ? 't' : 's');
  if (layout === 'two-halves') {
    let x = mid + R.int(-2, 1); const gaps = [R.int(2, cy - 4), R.int(cy + 1, H - 5)];
    for (let y = 0; y < H; y++) { if (!gaps.some(g => y >= g && y < g + 3)) { thick(x, y); thick(x + 1, y); } if (!market && y % 3 === 2) x = Math.max(7, Math.min(W - 8, x + R.int(-1, 1))); }
  } else if (layout === 'ring') {
    const rx = W * 0.2, ry = H * 0.23, wet = (place === 'swamp' || place === 'coast') && R.chance(0.6);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const d = Math.hypot((x - (W - 1) / 2) / rx, (y - (H - 1) / 2) / ry); if (d <= 1) market || d < 0.7 ? wet ? setKind(m, x, y, 'w') : wall(x, y) : wet ? setKind(m, x, y, 'w') : thick(x, y); }
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; setKind(m, Math.round((W - 1) / 2 + Math.cos(a) * (rx + 2)), Math.round((H - 1) / 2 + Math.sin(a) * (ry + 2)), R.pick(['h', 't'])); }
  } else if (layout === 'maze-of-rooms') {
    const cuts = n => { const k = Math.max(2, Math.round(n / 7)); return Array.from({ length: k - 1 }, (_, i) => Math.round((i + 1) * n / k) + R.int(-1, 0)); };
    const xs = cuts(W), ys = cuts(H), spans = (l, n) => [0, ...l.map(v => v + 1)].map((a, i) => [a, i < l.length ? l[i] - 1 : n - 1]);
    for (const x of xs) for (let y = 0; y < H; y++) thick(x, y);
    for (const y of ys) for (let x = 0; x < W; x++) thick(x, y);
    for (const x of xs) for (const [a, b] of spans(ys, H)) { const g = R.int(a, Math.max(a, b - 1)); setKind(m, x, g, 'o'); setKind(m, x, g + 1, 'o'); }
    for (const y of ys) for (const [a, b] of spans(xs, W)) { const g = R.int(a, Math.max(a, b - 1)); setKind(m, g, y, 'o'); setKind(m, g + 1, y, 'o'); }
  } else if (layout === 'long-passage') {
    const wide = R.int(5, 7) + Math.max(0, Math.round((H - 20) / 3)); let top = R.int(3, H - wide - 3);
    for (let x = 0; x < W; x++) {
      for (let y = 0; y < H; y++) if (y < top || y >= top + wide) thick(x, y);
      if (x > 3 && x % 2 === 0) top = Math.max(2, Math.min(H - wide - 2, top + R.int(-1, 1)));
    }
  } else if (layout === 'split-by-water-or-a-chasm') {
    let x = mid + R.int(-2, 0); const wide = R.int(2, 4), xs = [];
    for (let y = 0; y < H; y++) { xs[y] = x; fill(m, x, y, x + wide - 1, y, PLACE[place].gap); if (y % 2) x = Math.max(7, Math.min(W - wide - 7, x + R.int(-1, 1))); }
    const a = R.int(2, cy - 3), b = R.int(cy + 1, H - 4);
    for (let y = a; y <= a + 1; y++) fill(m, xs[y] - 1, y, xs[y] + wide, y, 'o');   // a bridge
    for (let y = b; y <= b + 1; y++) fill(m, xs[y] - 1, y, xs[y] + wide, y, PLACE[place].gap === 'w' ? 'd' : 'o');   // a ford, or a second span
  }
  let entryY = null;
  for (let y = 2; y < H - 2 && entryY === null; y++) { const at = (cy + (y % 2 ? y >> 1 : -(y >> 1))); if (at > 1 && at < H - 2 && [-1, 0, 1].every(d => kindAt(m, 1, at + d) === 'o')) entryY = at; }
  return { m, entryY: entryY ?? cy };
}

/** MD-173 (owner, 2026-12-29): `n` hedges of three to six squares along the walls, each with two squares of open ground beside it, so that none closes a way. */
function hedges(m, R, n, keep) {
  const runs = [], open = (x, y) => kindAt(m, x, y) === 'o' && !keep(x, y);
  for (const [dx, dy] of SIDES) { const ok = (x, y) => inner(m, x, y) && open(x, y) && kindAt(m, x + dx, y + dy) === 's' && open(x - dx, y - dy) && open(x - 2 * dx, y - 2 * dy), [ax, ay] = dx ? [0, 1] : [1, 0];
    each(m, (x, y) => { if (!ok(x, y) || ok(x - ax, y - ay)) return; const run = []; while (ok(x, y)) { run.push([x, y]); x += ax; y += ay; } if (run.length >= 3) runs.push(run); }); }
  for (let i = 0; i < n && runs.length; i++) { const [run] = runs.splice(R.int(0, runs.length - 1), 1), len = Math.min(run.length, R.int(3, 6)), at = R.int(0, run.length - len); if (run.every(([x, y]) => AROUND.every(([a, b]) => kindAt(m, x + a, y + b) !== 'h'))) for (const [x, y] of run.slice(at, at + len)) setKind(m, x, y, 'h'); }
}
/** MD-297: `n` lampposts along the house fronts (then anywhere), at least six squares apart, each with nothing but open ground and walls around it; what told them apart stays so: returns `keep` with the squares about them added. */
function lampposts(m, R, n, keep) {
  const got = [], walls = (x, y) => SIDES.filter(([a, b]) => kindAt(m, x + a, y + b) === 's'), clear = (x, y) => inner(m, x, y) && !keep(x, y) && kindAt(m, x, y) === 'o' && AROUND.every(([a, b]) => ['o', 's'].includes(kindAt(m, x + a, y + b)) && !keep(x + a, y + b));
  const spots = [[], []]; each(m, (x, y) => { if (!clear(x, y)) return; const w = walls(x, y); if (w.length === 0) spots[1].push([x, y]); else if (w.length === 1 && kindAt(m, x - 2 * w[0][0], y - 2 * w[0][1]) === 'o') spots[0].push([x, y]); });
  for (const list of spots) while (got.length < n && list.length) { const [x, y] = list.splice(R.int(0, list.length - 1), 1)[0]; if (got.some(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y)) < 6)) continue; got.push([x, y]); setKind(m, x, y, 'h'); }
  return (x, y) => keep(x, y) || got.some(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y)) <= 1);
}
const OUTDOOR = {
  farm,
  'street-market': (m, R, n, keep) => {
    for (let i = 0; i < n * 3; i++) { const w = R.int(3, 5), h = R.int(2, 4), x = R.int(4, m.w - w - 1), y = R.chance(0.5) ? 0 : m.h - h; for (let j = y; j < y + h; j++) for (let k = x; k < x + w; k++) if (!keep(k, j) && kindAt(m, k, j) === 'o') setKind(m, k, j, 's'); }   // house fronts
    keep = large(m, R, ['h', 'T'], n, keep); hedges(m, R, n * 3 + 1, keep); keep = lampposts(m, R, n * 2 + 1, keep); const off = (x, y) => keep(x, y) || SIDES.some(([a, b]) => kindAt(m, x + a, y + b) === 's');   // the goods stand off the walls: what is green there is a hedge
    lay(m, R, [block(3, 1, 'h'), block(2, 1, 'h'), block(1, 2, 'h')], n * 13, off); lay(m, R, [block(1, 1, 't'), block(2, 1, 't')], n * 7, off); patches(m, R, 'd', n, 1, keep);
  },
  'forest': (m, R, n, keep) => { keep = large(m, R, ['t'], n + 1, keep); patches(m, R, 'd', n * 5, 2, keep); lay(m, R, [block(1, 1, 's'), block(1, 1, 's'), block(2, 2, 's'), [[0, 0, 's'], [1, 1, 's']]], n * 22, keep); lay(m, R, [block(1, 1, 't'), block(2, 1, 't')], n * 11, keep); lay(m, R, [block(3, 1, 'h'), block(1, 2, 'h')], n * 4, keep); },
  'desert': (m, R, n, keep) => { patches(m, R, 'd', n * 5, 3, keep); lay(m, R, [block(2, 2, 's'), block(3, 2, 's'), [[0, 0, 's'], [1, 0, 's'], [1, 1, 's']]], n * 2, keep); lay(m, R, [block(1, 1, 'h'), block(2, 1, 'h'), block(1, 1, 't')], n * 6, keep); },
  'swamp': (m, R, n, keep) => { patches(m, R, 'd', n * 6, 2, keep); patches(m, R, 'w', n * 6, 3, keep); lay(m, R, [block(1, 1, 's'), block(1, 1, 't'), block(2, 1, 't')], n * 7, keep); lay(m, R, [block(2, 1, 'h'), block(1, 2, 'h')], n * 4, keep); },
  'coast': (m, R, n, keep) => {
    const low = R.chance(0.5); let d = R.int(3, 5);
    for (let x = 0; x < m.w; x++) { for (let j = 0; j < d + 2; j++) { const y = low ? m.h - 1 - j : j; if (!keep(x, y) && kindAt(m, x, y) !== 's') setKind(m, x, y, j < d ? 'w' : 'd'); } if (x % 2) d = Math.max(2, Math.min(6, d + R.int(-1, 1))); }
    patches(m, R, 'd', n * 3, 2, keep); lay(m, R, [block(2, 2, 's'), block(1, 1, 's')], n * 3, keep); lay(m, R, [block(3, 1, 'h'), block(1, 1, 'h'), block(1, 1, 't'), [[0, 0, 't'], [1, 0, 'h']]], n * 7, keep);
  },
};
const UNDER = {
  'cave': (m, R, n, keep) => { patches(m, R, 'd', n * 5, 2, keep); patches(m, R, 'w', n, 2, keep); lay(m, R, [block(1, 1, 't'), block(1, 1, 'h'), block(2, 1, 'h')], n * 8, keep); },
  'mine': (m, R, n, keep) => { patches(m, R, 'd', n * 3, 1, keep); lay(m, R, [block(2, 1, 'h'), block(1, 2, 'h'), block(1, 1, 't')], n * 8, keep); lay(m, R, [block(2, 2, 't')], n, keep); },
};

/** The way out: open floor by an edge with room for the party around it, on the side across from the way in when it can be, and as long a walk as there is. {x, y} or null. */
function farWay(m, e, secret) {
  const no = new Set(secret), walk = distances({ ...m, cells: m.cells.map((k, i) => no.has((i % m.w) + ',' + Math.floor(i / m.w)) ? 's' : k) }, e), list = [];
  for (const [i, n] of walk) {
    const x = i % m.w, y = Math.floor(i / m.w), ends = [x, y, m.w - 1 - x, m.h - 1 - y].sort((a, b) => a - b);
    if (m.cells[i] === 'o' && ends[0] <= 1 && ends[1] >= 3 && Math.max(Math.abs(x - e.x), Math.abs(y - e.y)) >= 8) list.push({ x, y, n: n + (x >= m.w - 2 ? 100 : 0) });
  }
  list.sort((a, b) => b.n - a.n);
  for (const c of list.slice(0, 30)) { const six = startSpots(m, [1, 2, 3, 4, 5, 6], [c.x, c.y]); if (six.length === 6 && six.every(p => Math.max(Math.abs(p.x - c.x), Math.abs(p.y - c.y)) <= 3)) return { x: c.x, y: c.y }; }
  return null;
}
const SIDE_OF = { w: 0, e: 1, n: 2, s: 3 };
/** One try. Cells that cannot be walked to become solid. `arrive`: the side of the map the way in must be on, or 'up' / 'down' for a stair that leads there. */
function attempt(R, place, layout, w, h, arrive) {
  const P = PLACE[place], any = R.int(0, 3), side = SIDE_OF[arrive] ?? any, turn = side > 1, W = turn ? h : w, H = turn ? w : h;
  const built = (P.b === 'rooms' ? rooms : P.b === 'caves' ? caves : ground)(R, W, H, place, layout), m = built.m;
  let ey = built.entryY;
  if (ey === null) {   // rooms: any stretch of the left wall with a clear 3 x 3 in front
    const ok = []; for (let y = 2; y < H - 2; y++) if ([1, 2, 3].every(x => [-1, 0, 1].every(d => kindAt(m, x, y + d) === 'o'))) ok.push(y);
    if (!ok.length) return null;
    ey = R.pick(ok);
  }
  if (P.b !== 'rooms') fill(m, 1, ey - 1, 3, ey + 1, 'o');
  if (P.b === 'caves') {   // a tunnel from the farthest floor on the right to the edge
    let best = null; each(m, (x, y, k) => { if (k === 'o' && y > 2 && y < H - 3 && (!best || x > best[0])) best = [x, y]; });
    if (best) fill(m, Math.min(best[0], W - 4), best[1] - 1, W - 2, best[1] + 1, 'o');
  }
  const keep = (x, y) => x <= 3 && Math.abs(y - ey) <= 2, n = Math.max(1, Math.round(W * H / 430));
  (P.b === 'rooms' ? FURNISH : P.b === 'caves' ? UNDER : OUTDOOR)[place](m, R, n, keep); if (m.failed) return null;
  const got = reach(m, 1, ey), secret = [];
  each(m, (x, y, k) => { if (k !== 's' && k !== 'H' && k !== 'T' && !got.has(y * W + x)) setKind(m, x, y, 's'); });
  if (P.b === 'rooms' && R.chance(0.45)) {   // a secret way through a wall between two places that are joined anyway
    const ok = []; each(m, (x, y, k) => { if (k !== 's' || !inner(m, x, y)) return; const f = (dx, dy) => kindAt(m, x + dx, y + dy), floor = c => c === 'o' || c === 'd'; if (floor(f(1, 0)) && floor(f(-1, 0)) && f(0, 1) === 's' && f(0, -1) === 's' || floor(f(0, 1)) && floor(f(0, -1)) && f(1, 0) === 's' && f(-1, 0) === 's') ok.push([x, y]); });
    if (ok.length) { const [x, y] = R.pick(ok); setKind(m, x, y, 'D'); secret.push([x, y]); }
  }
  const far = farWay(m, { x: 1, y: ey }, secret.map(c => c.join(','))); if (!far) return null;
  /* turn the way in to its side: 0 left, 1 right, 2 top, 3 bottom */
  const spin = (x, y) => side === 0 ? [x, y] : side === 1 ? [W - 1 - x, y] : side === 2 ? [y, x] : [y, W - 1 - x];
  const out = makeMap(w, h); if (m.lay) out.lay = m.lay.slice();
  each(m, (x, y, k) => { const [a, b] = spin(x, y); out.cells[b * w + a] = k; if (m.lay) out.lay[b * w + a] = m.lay[y * W + x]; });
  const [x, y] = spin(1, ey), [a, b] = spin(far.x, far.y);
  return { ...out, entries: ways(place, { x, y }, { x: a, y: b }, arrive, R), secret: secret.map(c => spin(...c).join(',')), start: [x, y] };
}
/** The two ways of a map, named. Someone who took a stair arrives by one, except out of doors, where nothing leads down from the sky. */
function ways(place, at, far, arrive, R) {
  const P = PLACE[place], stair = arrive === 'down' || arrive === 'up' && P.b !== 'open', [name, dir] = R.pick(P.out);
  const way = SIDE_OF[arrive] !== undefined ? P.dir ? { name: P.b === 'rooms' ? 'Old tunnel' : P.way } : { name: P.way } : stair && P.dir !== arrive ? { name: arrive === 'up' ? 'Stairs up' : 'Stairs down', dir: arrive } : { name: P.way, ...(P.dir ? { dir: P.dir } : {}) };
  if (P.dir === 'down' && way.dir !== 'down') return [{ ...at, ...way }, { ...far, name: P.way, dir: P.dir }];   // MD-69: whoever comes over the roofs finds stairs down: past an upper floor there are only more of them, and a party stayed up there for nine places
  return [{ ...at, ...way }, { ...far, name: name === way.name ? 'Far tunnel' : name, ...(dir ? { dir } : {}) }];
}
/** Up to two more ways, each to a side of its own (by the edge), or up or down (anywhere), on floor with room for the party, well apart from the others. From dice of their own: the map itself stays what its seed says. */
function moreWays(m, place, R) {
  const list = [...m.entries], want = R.pick([0, 1, 1, 2]), got = reach(m, list[0].x, list[0].y, m.secret), spots = [];
  for (const i of got) { const x = i % m.w, y = Math.floor(i / m.w), ends = [x, y, m.w - 1 - x, m.h - 1 - y].sort((a, b) => a - b); if (m.cells[i] === 'o') spots.push({ x, y, side: ends[0] <= 1 && ends[1] >= 3 }); }
  const names = [...PLACE[place].more];
  const inn = place === 'tavern' && !list.some(e => wayDir(m, e) === 'up'); if (inn) names.push(names.splice(names.findIndex(n => n[1] === 'up'), 1)[0]);   // MD-227: there are always rooms upstairs
  for (let first = inn; names.length && (first || list.length < 2 + want); first = false) {
    const [name, dir] = names.splice(first ? names.length - 1 : R.int(0, names.length - 1), 1)[0], used = list.map(e => wayDir(m, e)); if (dir && used.includes(dir) || list.some(e => e.name === name)) continue;
    for (const far of first ? [6, 5, 4] : [6]) { if (first && list.some(e => e.name === name)) break; const free = spots.filter(s => list.every(e => Math.max(Math.abs(s.x - e.x), Math.abs(s.y - e.y)) >= far) && (dir || s.side && !used.includes(wayDir(m, s))));
    for (let k = 0; k < (first ? 400 : 12) && free.length; k++) { const s = free.splice(R.int(0, free.length - 1), 1)[0], six = startSpots(m, [1, 2, 3, 4, 5, 6], [s.x, s.y]); if (six.length === 6 && six.every(p => Math.max(Math.abs(p.x - s.x), Math.abs(p.y - s.y)) <= 3)) { list.push({ x: s.x, y: s.y, name, ...(dir ? { dir } : {}) }); break; } } }
  }
  return list;
}
/** The map of last resort: one walled room with rows of cover. Passes check() at every size. */
function plain(place, w, h, arrive) {
  const turned = arrive === 'n' || arrive === 's', m = makeMap(w, h, 's'), y = h >> 1;
  fill(m, 1, 1, w - 2, h - 2, 'o');
  for (let x = 6; x < w - 3; x += 3) { setKind(m, x, 3, 'h'); setKind(m, x, h - 4, 'h'); }
  const mid = w >> 1, l = { x: 1, y }, r = { x: w - 2, y }, t = { x: mid, y: 1 }, b = { x: mid, y: h - 2 }, [at, far] = turned ? arrive === 'n' ? [t, b] : [b, t] : arrive === 'e' ? [r, l] : [l, r];
  return { ...m, entries: ways(place, at, far, arrive, random(1)), secret: [], start: [at.x, at.y] };
}

/** generate() plus how many tries it took (0 = the last resort), for the tests. */
export function generateTries({ place, layout, w = 24, h = 18, seed = 1, arrive = null } = {}) {
  if (!PLACE[place]) throw new Error('unknown place ' + place);
  if (!LAYOUTS.includes(layout)) throw new Error('unknown layout ' + layout);
  const side = v => Math.max(MIN, Math.min(MAXSIDE, Math.round(+v) || MIN)), W = side(w), H = side(h);
  const done = (map, tries) => ({ map: { ...map, entries: moreWays(map, place, random(hash(`${seed}|ways|${place}|${W}x${H}`))), label: PLACE[place].label, seed }, tries });
  for (let i = 0; i < TRIES; i++) {
    const map = attempt(random(hash(`${seed}|${place}|${layout}|${W}x${H}|${i}`)), place, layout, W, H, arrive);
    if (map && !check(map)) return done(map, i + 1);
  }
  return done(plain(place, W, H, arrive), 0);
}
/** A playable map: {w, h, cells, entries, secret, label, seed, start}. Sides are held to 12..48. entries: the way in, then the way out, then up to two more. */
export const generate = opts => generateTries(opts).map;
