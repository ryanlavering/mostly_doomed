/* MD-103: what a square of the map looks like: chunky pixel art on an 8 by 8 grid, lit from the top left. The flat tile comes first and the depth is only hinted at (owner, 2026-12-25): water is dark with a faint ripple and one thin line at its far edge, cover and walls stand on the floor, so each kind has its own shape and not only its own colour.
   A tile is drawn once for each size and stamped from then on. It looks at its neighbours for the edges only; next to a square nobody has seen it draws no edge, which would tell what is there. */
/** The one colour of each kind, for a map too small for pictures (the world map). Kinds: grid.js. */
export const COLORS = { o: '#2a2f3a', d: '#5a4a2a', s: '#0b0c0f', D: '#8a6a2a', L: '#9a3a3a', O: '#3f6a45', h: '#6f6a5e', t: '#8d8778', w: '#1b3f5e', u: '#000' };
const FLOOR = COLORS.o, SMALL = 12;   // below this many pixels a square has room for its big shapes only

/* the art: [x, y, width, height, colour] in eighths of a square */
const SPECKS = [[[1, 2, 1, 1, '#2e3440'], [5, 6, 1, 1, '#272b35']], [[6, 1, 1, 1, '#272b35'], [3, 5, 1, 1, '#2e3440']], [[2, 6, 2, 1, '#282c37']], []];
const WAVES = [[[1, 2, 2, 1], [3, 3, 1, 1]], [[4, 5, 2, 1], [6, 4, 1, 1]], [[2, 6, 1, 1], [3, 5, 2, 1]], []].map(l => l.map(r => [...r, '#234b6c']));   // hardly there: a pond is a quiet place
const STONES = [[[1, 1, 3, 2], [5, 3, 2, 2], [2, 5, 3, 2]], [[4, 1, 3, 2], [1, 3, 2, 2], [4, 5, 2, 2]], [[1, 2, 2, 2], [4, 3, 3, 2], [2, 6, 2, 1]], [[2, 1, 2, 2], [5, 2, 2, 1], [1, 4, 3, 2], [5, 5, 2, 2]]].map(l => l.flatMap(([a, b, w, h]) => [[a, b, w, h, '#5f5133'], [a, b + h, w, 1, '#3d331f']]));
/* cover: a small thing for half, a small one in front of a big one for three quarters; each is a rock or a bush, only for the look of it */
const EDGE = '#1c1e24', ROCK = ['#a59e8c', '#7b7568', '#514d44'], BUSH = ['#6fa04e', '#47763a', '#2a4a28'];   // light, middle, dark
const small = (a, bush) => bush ? [[a + 1, 5, 3, 1, BUSH[0]], [a, 6, 5, 1, BUSH[1]], [a + 1, 7, 3, 1, BUSH[2]], [a, 6, 1, 1, BUSH[0]], [a + 3, 5, 1, 1, BUSH[1]], [a + 2, 6, 1, 1, BUSH[2]]]
  : [[a + 1, 5, 3, 1, ROCK[0]], [a, 6, 5, 2, ROCK[1]], [a, 6, 2, 1, ROCK[0]], [a + 4, 6, 1, 2, ROCK[2]], [a + 2, 7, 1, 1, ROCK[2]]];
const big = (a, bush) => bush ? [[a + 1, 3, 4, 1, BUSH[0]], [a, 4, 7, 3, BUSH[1]], [a + 1, 7, 5, 1, BUSH[2]], [a, 4, 2, 1, BUSH[0]], [a + 3, 4, 1, 1, BUSH[0]], [a + 5, 4, 1, 1, BUSH[0]], [a + 1, 6, 1, 1, BUSH[0]], [a + 2, 5, 1, 1, BUSH[2]], [a + 6, 5, 1, 1, BUSH[2]]]
  : [[a + 1, 3, 4, 1, ROCK[0]], [a, 4, 6, 4, ROCK[1]], [a, 4, 3, 1, ROCK[0]], [a, 5, 1, 1, ROCK[0]], [a + 5, 4, 1, 4, ROCK[2]], [a + 2, 6, 1, 2, ROCK[2]]];
const rim = a => [[a + .5, 4.6, 4, .4, EDGE], [a - .4, 5.6, .4, 2.4, EDGE], [a + .6, 5, .4, 1, EDGE], [a, 5.6, 1, .4, EDGE], [a + 4, 5, .4, 1, EDGE]];   // so that the front one stands out from its like
/** What stands on a square of cover, without the ground: it is drawn over whoever stands there. */
export const coverArt = (k, v = 0) => k === 'h' ? small(v & 2 ? 2 : 1, !!(v & 1)) : k === 't' ? [...big(0, !!(v & 1)), ...rim(3), ...small(3, !!(v & 2))] : [];
const planks = (base, light, dark) => [[0, 0, 8, 8, '#15171d'], [1, 0, 6, 8, base], [1, 0, 6, 1, light], [3, 1, 1, 7, dark], [5, 1, 1, 7, dark]];
/** `same(dx, dy)`: is the square there of this kind too, or not seen? `v` = which of the four variants. `bare`: a picture lies under it, so no floor is painted. */
export function artOf(k, same, v = 0, bare = false) {
  const floor = bare ? [] : [[0, 0, 8, 8, FLOOR]];
  if (k === 'o') return [...floor, ...(bare ? [] : SPECKS[v])];
  if (k === 'd') return bare ? [] : [[0, 0, 8, 8, '#4a3e27'], ...STONES[v]];
  if (k === 'w') return [[0, 0, 8, 8, COLORS.w], ...WAVES[v], ...(same(0, -1) ? [] : [[0, 0, 8, 1, '#173651']])];
  if (k === 's') return [[0, 0, 8, 8, '#0e1015'], ...(same(0, 1) ? [] : [[0, 6, 8, 2, '#1b1e26'], [0, 6, 8, .5, '#262a34']])];
  if (k === 'h' || k === 't') return [...floor, ...coverArt(k, v)];
  if (k === 'D') return [...planks('#8a6a2a', '#967534', '#7c5f26'), [6, 4, 1, 1, '#ffe39a']];
  if (k === 'L') return [...planks('#9a3a3a', '#a64843', '#8a3333'), [2, 3, 4, 3, '#c9ccd4'], [3, 4, 2, 1, '#15171d']];
  if (k === 'O') return [...floor, [0, 0, 8, 1, '#5d9a67'], [0, 7, 8, 1, '#3f6a45'], [0, 0, 1, 8, '#5d9a67'], [7, 0, 1, 8, '#3f6a45'], [1, 1, 1, 6, '#b08c43'], [2, 1, 1, 6, '#6a501e']];
  return [[0, 0, 8, 8, COLORS[k] || '#222']];
}
/** Always the same variant for the same square. */
export const variantOf = (i, j) => ((i * 73856093) ^ (j * 19349663)) >>> 5 & 3;
const EDGED = { w: [[0, -1]], s: [[0, 1]] };

let stamps = new Map();
function stamp(k, C, edges, v, bare) {   // edges -1: only the cover, without the ground
  const id = k + C + '|' + edges + '|' + v + bare; let c = stamps.get(id); if (c) return c;
  if (stamps.size > 600) stamps = new Map();   // zooming goes through many sizes
  c = document.createElement('canvas'); c.width = c.height = C; const x = c.getContext('2d'), at = n => Math.round(n * C / 8), sides = EDGED[k] || [];
  const art = edges < 0 ? coverArt(k, v) : artOf(k, (dx, dy) => { const n = sides.findIndex(([a, b]) => a === dx && b === dy); return n < 0 || !(edges >> n & 1); }, v, bare);
  for (const [a, b, w, h, col] of art) { if (C < SMALL && w * h < 3) continue; x.fillStyle = col; x.fillRect(at(a), at(b), Math.max(1, at(a + w) - at(a)), Math.max(1, at(b + h) - at(b))); }
  stamps.set(id, c); return c;
}
/** Draw square (i, j) of kind `k`; `kindAt(i, j)` = the kind shown there, undefined off the map. */
export function drawTile(x, k, i, j, C, kindAt, bare = false) {
  let edges = 0; (EDGED[k] || []).forEach(([dx, dy], n) => { const o = kindAt(i + dx, j + dy); if (o !== undefined && o !== 'u' && o !== k) edges |= 1 << n; });
  x.drawImage(stamp(k, C, edges, variantOf(i, j), bare), i * C, j * C);
}
/** The cover at (i, j) as it looks on the board now (its light, its shade), cut out along its outline: taken before the tokens are drawn, put over them after. */
export function liftCover(cv, k, i, j, C) {
  const c = document.createElement('canvas'); c.width = c.height = C; const x = c.getContext('2d');
  x.drawImage(cv, i * C, j * C, C, C, 0, 0, C, C); x.globalCompositeOperation = 'destination-in'; x.drawImage(stamp(k, C, -1, variantOf(i, j), true), 0, 0); return c;
}
/** The same picture as a CSS background, for the paint palette; darker, so the word on it can be read. */
const urls = {};
export const swatchOf = k => urls[k] || (urls[k] = `linear-gradient(#0007,#0007),url(${stamp(k, 32, k === 's' ? 1 : 0, 0, false).toDataURL()}) center/32px`);
