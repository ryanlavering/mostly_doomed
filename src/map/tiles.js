/* MD-103: what a square of the map looks like: chunky pixel art on an 8 by 8 grid, lit from the top left. Water lies below the floor, cover and walls stand on it, so each kind has its own shape and not only its own colour.
   A tile is drawn once for each size and stamped from then on. It looks at its neighbours for the edges only; next to a square nobody has seen it draws no edge, which would tell what is there. */
/** The one colour of each kind, for a map too small for pictures (the world map). Kinds: grid.js. */
export const COLORS = { o: '#2a2f3a', d: '#5a4a2a', s: '#0b0c0f', D: '#8a6a2a', L: '#9a3a3a', O: '#3f6a45', h: '#6f6a5e', t: '#8d8778', w: '#1f5a86', u: '#000' };
const FLOOR = COLORS.o, SMALL = 12;   // below this many pixels a square has room for its big shapes only

/* the art: [x, y, width, height, colour] in eighths of a square */
const SPECKS = [[[1, 2, 1, 1, '#333947'], [5, 6, 1, 1, '#242832']], [[6, 1, 1, 1, '#242832'], [3, 5, 1, 1, '#333947']], [[2, 6, 2, 1, '#262a35']], []];
const WAVES = [[[1, 3, 1, 1], [2, 2, 2, 1], [4, 3, 2, 1], [4, 6, 2, 1], [6, 5, 1, 1]], [[2, 5, 2, 1], [4, 4, 1, 1], [5, 5, 2, 1], [1, 2, 1, 1], [2, 1, 1, 1]], [[0, 4, 1, 1], [1, 3, 2, 1], [3, 4, 2, 1], [5, 6, 2, 1]], [[3, 2, 2, 1], [5, 3, 2, 1], [1, 6, 2, 1], [3, 5, 1, 1]]].map(l => l.map(r => [...r, '#3479a8']));
const STONES = [[[1, 1, 3, 2], [5, 3, 2, 2], [2, 5, 3, 2]], [[4, 1, 3, 2], [1, 3, 2, 2], [4, 5, 2, 2]], [[1, 2, 2, 2], [4, 3, 3, 2], [2, 6, 2, 1]], [[2, 1, 2, 2], [5, 2, 2, 1], [1, 4, 3, 2], [5, 5, 2, 2]]].map(l => l.flatMap(([a, b, w, h]) => [[a, b, w, h, '#7d6b46'], [a, b + h, w, 1, '#30281a']]));
const block = (a, top, w, light) => [[a, 7, w + 1, 1, '#14161c'], [a, top, w, 2, light], [a, top + 2, w, 7 - top - 2, '#6f6a5e'], [a + w - 1, top + 2, 1, 7 - top - 2, '#514d44']];
const planks = (base, light, dark) => [[0, 0, 8, 8, '#15171d'], [1, 0, 6, 8, base], [1, 0, 6, 1, light], [3, 1, 1, 7, dark], [5, 1, 1, 7, dark]];
/** `same(dx, dy)`: is the square there of this kind too, or not seen? `v` = which of the four variants. `bare`: a picture lies under it, so no floor is painted. */
export function artOf(k, same, v = 0, bare = false) {
  const floor = bare ? [] : [[0, 0, 8, 8, FLOOR]];
  if (k === 'o') return [...floor, ...(bare ? [] : SPECKS[v])];
  if (k === 'd') return bare ? [] : [[0, 0, 8, 8, '#4a3e27'], ...STONES[v]];
  if (k === 'w') return [[0, 0, 8, 8, COLORS.w], ...WAVES[v], ...(same(0, 1) ? [] : [[0, 7, 8, 1, '#4b93bf']]), ...(same(1, 0) ? [] : [[7, 0, 1, 8, '#2f749f']]), ...(same(-1, 0) ? [] : [[0, 0, 1, 8, '#0f3048']]), ...(same(0, -1) ? [] : [[0, 0, 8, 1, '#0a2234'], [0, 1, 8, 1, '#143f5e']])];
  if (k === 's') return [[0, 0, 8, 8, '#0e1015'], ...(same(0, 1) ? [] : [[0, 4, 8, 1, '#5b6170'], [0, 5, 8, 3, '#3d424f'], [v % 2 ? 2 : 5, 5, 1, 1, '#2a2e38'], [v % 2 ? 6 : 1, 6, 1, 2, '#2a2e38'], [0, 7, 8, 1, '#2a2e38']])];
  if (k === 'h') return [...floor, ...block(1, 3, 6, '#a59e8c')];
  if (k === 't') return [...floor, ...block(0, 0, 7, '#c2baa5'), [3, 3, 1, 3, '#23252c']];
  if (k === 'D') return [...planks('#8a6a2a', '#b08c43', '#6a501e'), [6, 4, 1, 1, '#ffe39a']];
  if (k === 'L') return [...planks('#9a3a3a', '#c25a52', '#722828'), [2, 3, 4, 3, '#c9ccd4'], [3, 4, 2, 1, '#15171d']];
  if (k === 'O') return [...floor, [0, 0, 8, 1, '#5d9a67'], [0, 7, 8, 1, '#3f6a45'], [0, 0, 1, 8, '#5d9a67'], [7, 0, 1, 8, '#3f6a45'], [1, 1, 1, 6, '#b08c43'], [2, 1, 1, 6, '#6a501e']];
  return [[0, 0, 8, 8, COLORS[k] || '#222']];
}
/** Always the same variant for the same square. */
export const variantOf = (i, j) => ((i * 73856093) ^ (j * 19349663)) >>> 5 & 3;
const EDGED = { w: [[0, -1], [1, 0], [0, 1], [-1, 0]], s: [[0, 1]] };

let stamps = new Map();
function stamp(k, C, edges, v, bare) {
  const id = k + C + '|' + edges + '|' + v + bare; let c = stamps.get(id); if (c) return c;
  if (stamps.size > 600) stamps = new Map();   // zooming goes through many sizes
  c = document.createElement('canvas'); c.width = c.height = C; const x = c.getContext('2d'), at = n => Math.round(n * C / 8), sides = EDGED[k] || [];
  const art = artOf(k, (dx, dy) => { const n = sides.findIndex(([a, b]) => a === dx && b === dy); return n < 0 || !(edges >> n & 1); }, v, bare);
  for (const [a, b, w, h, col] of art) { if (C < SMALL && w * h < 3) continue; x.fillStyle = col; x.fillRect(at(a), at(b), Math.max(1, at(a + w) - at(a)), Math.max(1, at(b + h) - at(b))); }
  stamps.set(id, c); return c;
}
/** Draw square (i, j) of kind `k`; `kindAt(i, j)` = the kind shown there, undefined off the map. */
export function drawTile(x, k, i, j, C, kindAt, bare = false) {
  let edges = 0; (EDGED[k] || []).forEach(([dx, dy], n) => { const o = kindAt(i + dx, j + dy); if (o !== undefined && o !== 'u' && o !== k) edges |= 1 << n; });
  x.drawImage(stamp(k, C, edges, variantOf(i, j), bare), i * C, j * C);
}
/** The same picture as a CSS background, for the paint palette; darker, so the word on it can be read. */
const urls = {};
export const swatchOf = k => urls[k] || (urls[k] = `linear-gradient(#0007,#0007),url(${stamp(k, 32, k === 's' ? 1 : 0, 0, false).toDataURL()}) center/32px`);
