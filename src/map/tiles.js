/* MD-103: what a square of the map looks like: chunky pixel art on an 8 by 8 grid, lit from the top left. The flat tile comes first and the depth is only hinted at (owner, 2026-12-25): water is dark with a faint ripple and one thin line at its far edge, cover and walls stand on the floor, so each kind has its own shape and not only its own colour.
   A tile is drawn once for each size and stamped from then on. It looks at its neighbours for the edges only; next to a square nobody has seen it draws no edge, which would tell what is there. */
import { PAL, PICS, LARGE } from './art/cover.js';
import { floorArt, kitOn } from './floors.js';
import { isPost, POST } from './lamppost.js';   // MD-297
import { blocks, coverKind, kindAt as kindOn } from './grid.js';
/** The one colour of each kind, for a map too small for pictures (the world map). Kinds: grid.js. */
export const COLORS = { o: '#2a2f3a', d: '#5a4a2a', s: '#4f586b', D: '#8a6a2a', L: '#9a3a3a', O: '#3f6a45', h: '#6f6a5e', t: '#8d8778', H: '#6f6a5e', T: '#8d8778', w: '#1b3f5e', u: '#000' };
const FLOOR = COLORS.o, SMALL = 12;   // below this many pixels a square has room for its big shapes only

/* the art: [x, y, width, height, colour] in eighths of a square */
const SPECKS = [[[1, 2, 1, 1, '#2e3440'], [5, 6, 1, 1, '#272b35']], [[6, 1, 1, 1, '#272b35'], [3, 5, 1, 1, '#2e3440']], [[2, 6, 2, 1, '#282c37']], []];
const WAVES = [[[1, 2, 2, 1], [3, 3, 1, 1]], [[4, 5, 2, 1], [6, 4, 1, 1]], [[2, 6, 1, 1], [3, 5, 2, 1]], []].map(l => l.map(r => [...r, '#234b6c']));   // hardly there: a pond is a quiet place
const STONES = [[[1, 1, 3, 2], [5, 3, 2, 2], [2, 5, 3, 2]], [[4, 1, 3, 2], [1, 3, 2, 2], [4, 5, 2, 2]], [[1, 2, 2, 2], [4, 3, 3, 2], [2, 6, 2, 1]], [[2, 1, 2, 2], [5, 2, 2, 1], [1, 4, 3, 2], [5, 5, 2, 2]]].map(l => l.flatMap(([a, b, w, h]) => [[a, b, w, h, '#5f5133'], [a, b + h, w, 1, '#3d331f']]));
/* cover: a small thing for half, a small one in front of a big one for three quarters; which things stand there comes from the place (KITS). Only for the look of it. Each piece: small (at most 5 wide) and big (at most 7), light from the left; colours light, middle, dark */
const EDGE = '#1c1e24', [R0, R1, R2] = ['#a59e8c', '#7b7568', '#514d44'], [B0, B1, B2] = ['#6fa04e', '#47763a', '#2a4a28'], [S0, S1, S2] = ['#c2a98a', '#8c745c', '#56463a'], [G0, G1, G2] = ['#9aa0a8', '#6d737c', '#454a52'];
const [Y0, Y1, Y2] = ['#d9bd6a', '#b08f42', '#77602c'], [F0, F1] = ['#a07a50', '#5f4630'];   // hay, fences
const PIECES = {
  hay: { small: [[0, 5, 5, 3, Y1], [0, 5, 5, 1, Y0], [0, 7, 5, 1, Y2], [1, 6, 1, 1, Y0], [3, 6, 1, 2, F1]], big: [[1, 2, 4, 1, Y0], [0, 3, 6, 5, Y1], [0, 3, 3, 1, Y0], [0, 7, 6, 1, Y2], [1, 5, 1, 1, Y0], [3, 4, 1, 1, Y2], [4, 6, 1, 1, Y0], [5, 4, 1, 3, Y2]] },
  rock: { small: [[1, 5, 3, 1, R0], [0, 6, 5, 2, R1], [0, 6, 2, 1, R0], [4, 6, 1, 2, R2], [2, 7, 1, 1, R2]], big: [[1, 3, 4, 1, R0], [0, 4, 6, 4, R1], [0, 4, 3, 1, R0], [0, 5, 1, 1, R0], [5, 4, 1, 4, R2], [2, 6, 1, 2, R2]] },
  bush: { small: [[1, 5, 3, 1, B0], [0, 6, 5, 1, B1], [1, 7, 3, 1, B2], [0, 6, 1, 1, B0], [3, 5, 1, 1, B1], [2, 6, 1, 1, B2]], big: [[1, 3, 4, 1, B0], [0, 4, 7, 3, B1], [1, 7, 5, 1, B2], [0, 4, 2, 1, B0], [3, 4, 1, 1, B0], [5, 4, 1, 1, B0], [1, 6, 1, 1, B0], [2, 5, 1, 1, B2], [6, 5, 1, 1, B2]] },
  spike: { small: [[1, 4, 1, 4, S0], [0, 6, 1, 2, S0], [2, 5, 1, 3, S1], [1, 7, 1, 1, S1], [3, 7, 1, 1, S2], [4, 6, 1, 2, S1]], big: [[2, 2, 1, 6, S0], [1, 4, 1, 4, S0], [0, 6, 1, 2, S1], [3, 3, 1, 5, S1], [4, 5, 1, 3, S2], [5, 7, 1, 1, S2], [2, 6, 1, 1, S1]] },
  statue: { small: [[1, 4, 2, 2, G0], [2, 5, 1, 1, G1], [0, 6, 4, 1, G1], [0, 6, 1, 1, G0], [0, 7, 4, 1, G2]], big: [[2, 1, 2, 2, G0], [3, 2, 1, 1, G1], [1, 3, 4, 1, G0], [1, 4, 1, 1, G0], [2, 4, 2, 2, G1], [4, 4, 1, 1, G2], [0, 6, 6, 1, G0], [0, 7, 6, 1, G2]] },
};
/** The two things that give cover in each kind of place (`kit` of PLACES in scenetables.js; public, with the map's mood). */
export const KITS = { wild: ['rock', 'bush'], cave: ['rock', 'spike'], street: ['crate', 'bush'], store: ['crate', 'barrel'], room: ['table', 'chair'], tomb: ['rock', 'grave'], ruin: ['statue', 'bush'], drain: ['rock', 'barrel'], wood: ['rock', 'bush'], farm: ['hay', 'bush'], barn: ['hay', 'barrel'] };
/** The kit of a map with this mood; one without was drawn by hand or is an old one. */
export const kitOf = mood => mood && Object.hasOwn(KITS, mood.kit) ? mood.kit : 'wild';
const shift = (l, a) => l.map(([x, ...r]) => [x + a, ...r]);
/* a thin dark line around a small thing, so that it stands out from the big one behind it */
const rims = {};
const rim = name => rims[name] ||= (() => { const on = new Set(PIECES[name].small.flatMap(([a, b, w, h]) => Array.from({ length: w * h }, (_, n) => `${a + n % w},${b + Math.floor(n / w)}`))), has = (x, y) => on.has(x + ',' + y), out = [];
  for (const c of on) { const [x, y] = c.split(',').map(Number); if (!has(x, y - 1)) out.push([x - (has(x - 1, y) ? 0 : .4), y - .4, 1 + (has(x - 1, y) ? 0 : .4), .4, EDGE]); if (!has(x - 1, y)) out.push([x - .4, y, .4, 1, EDGE]); if (!has(x + 1, y) && x + 3 < 7) out.push([x + 1, y, .4, 1, EDGE]); } return out; })();
/* MD-172 (owner, 2026-12-29): furniture, barrels, sacks and graves are Tiny Dungeon's, like the small tokens; rocks, bushes, stalagmites and statues are ours. [small ones, big ones] */
const FROM_PACK = { table: [['table', 'table'], ['shelf', 'shelf']], chair: [['stool', 'stool'], ['cabinet', 'cabinet']], crate: [['sack', 'sack'], ['shelf', 'shelf']], barrel: [['barrel', 'barrel'], ['cabinet', 'cabinet']], grave: [['stone', 'stone'], ['tomb', 'cross']] };
/** Which sides of a square its table goes on to: bits left 1, right 2, up 4, down 8. */
export const SIDES = [[-1, 0], [1, 0], [0, -1], [0, 1]];
export const LOW = 9 / 16;   // cover can be tall: it hides only what is below this of a token, or nobody would see who is there
const dots = {}, PLAIN = 8;   // a row of nothing but table top
/* a picture as pieces [x, y, w, h, colour]; a joined table goes on over the edge: its ends are left out and its middle is repeated */
const pieces = (name, join = 0, by = 0) => dots[name + join + '|' + by] ||= (() => { const g = PICS[name].split('/'), [l, r, u, d] = [1, 2, 4, 8].map(b => join & b), out = [];
  for (let y = 0; y < 16; y++) { const row = g[(u && y < PLAIN) || (d && y > PLAIN) ? PLAIN : y]; let was = '.', from = 0; for (let x = 0; x <= 16; x++) { const c = x === 16 ? '' : row[(l && x < 7) ? 7 : (r && x > 8) ? 8 : x]; if (c === was) continue; if (was !== '.' && was) out.push([(from + by) / 2, y / 2, (x - from) / 2, .5, PAL[was.charCodeAt(0) - 97]]); was = c; from = x; } }
  return out; })();
/** What stands on a square of cover, without the ground: it is drawn over whoever stands there. `join`: the sides (SIDES) where a table goes on. */
export function coverArt(k, v = 0, kit = 'wild', join = 0) {
  k = coverKind(k);
  if (!k) return []; const K = KITS[kit], n = K[v & 1], two = v >> 1 & 1;
  if (join && joins(k, kit)) return kit === 'street' ? hedge(join) : kit === 'farm' ? fence(join) : pieces('table', join);
  const pic = FROM_PACK[n]; if (pic) return pieces(pic[k === 'h' ? 0 : 1][two], 0, two);
  if (k === 'h') return shift(PIECES[n].small, two ? 2 : 1);
  const b = PIECES[K[two]] ? K[two] : n, by = two && K.some(m => !PIECES[m]) ? 2 : 3; return [...PIECES[n].big, ...shift(rim(b), by), ...shift(PIECES[b].small, by)];
}
/** A hedge (MD-173): a bush that goes on to the next one. */
const hedge = join => { const [l, r, u, d] = [1, 2, 4, 8].map(b => join & b), a = l ? 0 : 1, b = r ? 8 : 7, t = u ? 0 : 3, e = d ? 8 : 7;
  return [[a, t, b - a, e - t, B1], ...(u ? [] : [[a, t, b - a, 1, B0]]), ...(d ? [] : [[a, e, b - a, 1, B2]]), ...(l ? [] : [[a, t, 1, e - t, B0]]), ...(r ? [] : [[b - 1, t + 1, 1, e - t - 1, B2]]), [2, 5, 1, 1, B0], [5, 4, 1, 1, B0], [3, 6, 1, 1, B2], [6, 5, 1, 1, B2], ...(u ? [[3, 1, 1, 1, B0], [5, 2, 1, 1, B2]] : [])]; };
/** A fence (MD-277): a post on every square and two rails to the next one. */
const fence = join => { const [l, r, u, d] = [1, 2, 4, 8].map(b => join & b), side = l || r, out = [];
  if (u || d) out.push([3.5, u ? 0 : 4, 1, (d ? 8 : 5) - (u ? 0 : 4), F1]); if (side) for (const y of [3, 5]) out.push([l ? 0 : 3, y, (r ? 8 : 5) - (l ? 0 : 3), .5, F0], [l ? 0 : 3, y + .5, (r ? 8 : 5) - (l ? 0 : 3), .5, F1]);
  return [...out, [3, 2, 2, 5, F0], [4.5, 2, .5, 5, F1], [3, 7, 2, .5, EDGE]]; };
/** What joins: half cover in a room (tables), hedges in a street, and the fence of a paddock. */
const joins = (k, kit) => k === 'h' && (kit === 'room' || kit === 'street' || kit === 'farm'), loose = kit => kit === 'room' || kit === 'farm';
/** Does a wall stand beside this square, as far as is shown? */
const byWall = (i, j, kindAt) => SIDES.some(([a, b]) => kindAt(i + a, j + b) === 's');
/** The variant of a square. In a street the green stands by the walls and the goods in the open (MD-173). */
export const lookOf = (k, i, j, kindAt, kit) => { const v = variantOf(i, j); return kit === 'street' && (k === 'h' || k === 't') ? byWall(i, j, kindAt) ? v | 1 : v & 2 : v; };
/** The sides on which the same table goes on, by what is shown there: a square nobody has seen counts as none, whatever it is. */
export const joinOf = (k, i, j, kindAt, kit) => joins(k, kit) && (loose(kit) || byWall(i, j, kindAt)) ? SIDES.reduce((n, [a, b], s) => kindAt(i + a, j + b) === k && (loose(kit) || byWall(i + a, j + b, kindAt)) ? n | 1 << s : n, 0) : 0;
/* MD-277: a row of a kitchen garden: dark earth in furrows, with something green in it */
const CROPS = [0, 1, 2, 3].map(v => [[0, 0, 8, 8, '#3f3022'], [0, 1, 8, .5, '#2f241a'], [0, 7, 8, .5, '#2f241a'], ...[1, 4.5].flatMap(x => [[x, 3, 2, 2, B1], [x, 3, 1, 1, B0], [x + .5, 5, 1, .5, B2]]), ...(v === 1 ? [[1.5, 3.5, 1, 1, '#d98a3a']] : v === 2 ? [[5, 3.5, 1, 1, '#c9584a']] : [])]);
const planks = (base, light, dark) => [[0, 0, 8, 8, '#15171d'], [1, 0, 6, 8, base], [1, 0, 6, 1, light], [3, 1, 1, 7, dark], [5, 1, 1, 7, dark]];
/** `same(dx, dy)`: is the square there of this kind too, or not seen? `v` = which of the four variants. `bare`: a picture lies under it, so no floor is painted. */
export function artOf(k, same, v = 0, bare = false, kit = 'wild', join = 0, fl = '', odd = 0) {
  const laid = floorArt(fl, v, odd), floor = bare ? [] : laid || [[0, 0, 8, 8, FLOOR]];
  if (k === 'o') return [...floor, ...(bare || laid ? [] : SPECKS[v])];
  if (k === 'd' && kit === 'farm') return bare ? [] : CROPS[v];
  if (k === 'd') return bare ? [] : [[0, 0, 8, 8, '#4a3e27'], ...STONES[v]];
  if (k === 'w') return [[0, 0, 8, 8, COLORS.w], ...WAVES[v], ...(same(0, -1) ? [] : [[0, 0, 8, 1, '#173651']])];
  if (k === 's') return [[0, 0, 8, 8, COLORS.s], ...(same(0, 1) ? [] : [[0, 6, 8, 2, '#3a4150']]), ...(same(0, -1) ? [] : [[0, 0, 8, 1, '#657088']])];   // slate: apart from the floor and from the black nobody has seen, in every light (owner, 2026-12-26)
  if (coverKind(k)) return [...floor, ...coverArt(k, v, kit, join)];
  if (k === 'D') return [...planks('#8a6a2a', '#967534', '#7c5f26'), [6, 4, 1, 1, '#ffe39a']];
  if (k === 'L') return [...planks('#9a3a3a', '#a64843', '#8a3333'), [2, 3, 4, 3, '#c9ccd4'], [3, 4, 2, 1, '#15171d']];
  if (k === 'O') return [...floor, [0, 0, 8, 1, '#5d9a67'], [0, 7, 8, 1, '#3f6a45'], [0, 0, 1, 8, '#5d9a67'], [7, 0, 1, 8, '#3f6a45'], [1, 1, 1, 6, '#b08c43'], [2, 1, 1, 6, '#6a501e']];
  return [[0, 0, 8, 8, COLORS[k] || '#222']];
}
/** Always the same variant for the same square. */
const mixed = (i, j) => ((i * 73856093) ^ (j * 19349663)) >>> 5;
export const variantOf = (i, j) => mixed(i, j) & 3;
const EDGED = { w: [[0, -1]], s: [[0, 1], [0, -1]] };

/* MD-174 (owner, 2026-12-29): a block of two by two squares of cover with nothing else beside it is one large thing. Told by the squares that are shown alone: the map says nothing more, and before all four are seen it is ordinary cover. */
const LARGE_OF = { street: { h: ['fountain', 'fountain2'], T: ['princess', 'cat', 'mermaid'] }, ruin: { h: ['dry'], T: ['dragon', 'sword', 'archer', 'column', 'stump'] }, tomb: { H: ['coffin'], T: ['wraith', 'angel', 'twins'] }, wood: { t: ['tree', 'tree2'] }, farm: {} };
const HALL = ['elephant', 'centaur', 'orb', 'pillar'];   // MD-276: what stands on marble
/** {pic, qx, qy}: the large thing on this square and which quarter of it, or null. A lamppost is told the same way and fills its one square. */
export function largeOf(k, i, j, kindAt, kit, fl = '') {
  if (isPost(k, i, j, kindAt, kit)) return { pic: 'post', qx: 0, qy: 0 };
  const l = LARGE_OF[kit] && (k === 'T' && (fl === 'marble' || fl === 'cream') ? HALL : LARGE_OF[kit][k]); if (!l) return null;
  for (const [qx, qy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const x = i - qx, y = j - qy; let ok = true;
    for (let b = -1; b <= 2 && ok; b++) for (let a = -1; a <= 2; a++) { const o = kindAt(x + a, y + b), on = a >= 0 && a < 2 && b >= 0 && b < 2; if (on ? o !== k : coverKind(o)) { ok = false; break; } }
    if (ok) return { pic: l[mixed(x, y) % l.length], qx, qy }; }
  return null;
}
/** MD-183 (owner, 2026-12-29: statues and sarcophagi block): after a stroke of the brush, a block of two by two that this place shows as a statue or a sarcophagus cannot be walked through, and what is left of one can. Only with a clear square all round, so that it shuts nobody in, and not where somebody stands (`held(x, y)`). */
export function solidify(m, kit, held = () => false) {
  const at = (x, y) => kindOn(m, x, y), L = LARGE_OF[kit] || {}; if (!L.H && !L.T && !m.cells.some(k => k === 'H' || k === 'T')) return m;
  m.cells = m.cells.map(k => coverKind(k) || k);
  for (let y = 0; y < m.h - 1; y++) for (let x = 0; x < m.w - 1; x++) {
    const k = at(x, y), K = coverKind(k) === k ? k.toUpperCase() : ''; if (!K || !L[K]) continue; let ok = true;
    for (let b = -1; b <= 2 && ok; b++) for (let a = -1; a <= 2 && ok; a++) { const o = at(x + a, y + b), on = a >= 0 && a < 2 && b >= 0 && b < 2; ok = on ? o === k && !held(x + a, y + b) : !blocks(o) && !coverKind(o); }
    if (ok) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) m.cells[(y + b) * m.w + x + a] = K;
  }
  return m;
}
/** A quarter of a large thing, in eighths of a square like the rest. */
export const largeArt = ({ pic, qx, qy }) => { if (pic === 'post') return POST; const [pal, text] = LARGE[pic], rows = text.split('/'), out = [];
  for (let y = 0; y < 16; y++) for (let x = 0, row = rows[qy * 16 + y]; x < 16;) { const c = row[qx * 16 + x]; let e = x + 1; while (e < 16 && row[qx * 16 + e] === c) e++; if (c !== '.') out.push([x / 2, y / 2, (e - x) / 2, .5, pal[c.charCodeAt(0) - 97]]); x = e; }
  return out; };
let stamps = new Map();
function stamp(k, C, edges, v, bare, kit = 'wild', join = 0, large = null, fl = '', odd = 0) {   // edges -1: only the cover, without the ground
  const id = k + C + '|' + edges + '|' + v + bare + (coverKind(k) || k === 'd' ? kit + join : '') + (large ? large.pic + large.qx + large.qy : '') + (edges < 0 || bare ? '' : fl + odd); let c = stamps.get(id); if (c) return c;
  if (stamps.size > 600) stamps = new Map();   // zooming goes through many sizes
  c = document.createElement('canvas'); c.width = c.height = C; const x = c.getContext('2d'), at = n => Math.round(n * C / 8), sides = EDGED[k] || [];
  const art = large ? [...(edges < 0 || bare ? [] : floorArt(fl, v, odd) || [[0, 0, 8, 8, FLOOR]]), ...largeArt(large)] : edges < 0 ? coverArt(k, v, kit, join) : artOf(k, (dx, dy) => { const n = sides.findIndex(([a, b]) => a === dx && b === dy); return n < 0 || !(edges >> n & 1); }, v, bare, kit, join, fl, odd);
  for (const [a, b, w, h, col] of art) { if (C < SMALL && w * h < 3 && h > .5) continue; x.fillStyle = col; x.fillRect(at(a), at(b), Math.max(1, at(a + w) - at(a)), Math.max(1, at(b + h) - at(b))); }
  stamps.set(id, c); return c;
}
/** Draw square (i, j) of kind `k`; `kindAt(i, j)` = the kind shown there, undefined off the map. */
export function drawTile(x, k, i, j, C, kindAt, bare = false, kit = 'wild', fl = '') { kit = kitOn(kit, fl);   // fl: what one walks on (floors.js)
  let edges = 0; (EDGED[k] || []).forEach(([dx, dy], n) => { const o = kindAt(i + dx, j + dy); if (o !== undefined && o !== 'u' && o !== k) edges |= 1 << n; });
  x.drawImage(stamp(k, C, edges, lookOf(k, i, j, kindAt, kit), bare, kit, joinOf(k, i, j, kindAt, kit), largeOf(k, i, j, kindAt, kit, fl), fl, i + j & 1), i * C, j * C);
}
/** The cover at (i, j) as it looks on the board now (its light, its shade), cut out along its outline: taken before the tokens are drawn, put over the lower part of them after (`bandOf`). */
export function liftCover(cv, k, i, j, C, kit = 'wild', q = 1, kindAt = () => undefined, fl = '') { kit = kitOn(kit, fl);   // q: dots of the board for one of the page (MD-142); the piece keeps them all
  const c = document.createElement('canvas'), n = c.width = c.height = Math.round(C * q), x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  x.drawImage(cv, Math.round(i * C * q), Math.round(j * C * q), n, n, 0, 0, n, n); x.globalCompositeOperation = 'destination-in'; x.drawImage(stamp(k, C, -1, lookOf(k, i, j, kindAt, kit), true, kit, joinOf(k, i, j, kindAt, kit), largeOf(k, i, j, kindAt, kit, fl)), 0, 0, n, n);
  return c;
}
/** A treasure chest on square (i, j) (MD-175). */
export function drawChest(x, i, j, C) { const at = n => Math.round(n * C / 8); for (const [a, b, w, h, col] of pieces('chest')) { x.fillStyle = col; x.fillRect(i * C + at(a), j * C + at(b), Math.max(1, at(a + w) - at(a)), Math.max(1, at(b + h) - at(b))); } }
/** The part of a token at (x, y), `sz` squares wide, that cover hides, and the squares it lies on. It goes with the token and not with the square, so walking behind something is smooth (MD-176). */
export function bandOf(x, y, sz = 1) {
  const b = {x, y: y + sz - 1 + LOW, w: sz, h: 1 - LOW}, e = 1e-6, at = [];
  for (let j = Math.floor(b.y + e); j < b.y + b.h - e; j++) for (let i = Math.floor(x + e); i < x + sz - e; i++) at.push([i, j]);
  return {...b, at};
}
/** The same picture as a CSS background, for the paint palette; darker, so the word on it can be read. */
const urls = {};
export const swatchOf = k => urls[k] || (urls[k] = `linear-gradient(#0007,#0007),url(${stamp(k, 32, k === 's' ? 1 : 0, 0, false).toDataURL()}) center/32px`);
