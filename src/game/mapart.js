// The torch-lit map pictures of the new game (PD-476), drawn as in the mock-up: inline SVG, no image files.
const CRYPT = ['##########', '#....#...#', '#.~~.D...#', '#.~~~#...#', '#..~.#...#', '####D#.o.#', '#....D...#', '#.o......#', '#......~~#', '####S#####'];
const rect = (x, y, w, h, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
function cells(rows, c) {
  let s = '';
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    const v = (x * 7 + y * 13 + x * y * 3) % 4;
    const fill = { '#': '#090a0d', '~': ['#1f4f7d', '#1d4a75', '#225583', '#1f4f7d'][v], o: '#365a72', D: '#8a6526', S: '#2f6b45', d: '#3a352c' }[ch] || ['#2b2f3a', '#2d313c', '#292d37', '#2f333e'][v];
    s += rect(x * c, y * c, c, c, fill, 'stroke="#444b5a" stroke-width=".7"');
    if (ch === 'D' || ch === 'S') s += rect(x * c + c * .3, y * c + c * .3, c * .4, c * .4, 'none', 'stroke="#f0c070" stroke-width="2"');
    if (ch === 'o') s += `<circle cx="${(x + .5) * c}" cy="${(y + .5) * c}" r="${c * .28}" fill="#5b7f96" stroke="#1c3342" stroke-width="1.5"/>`;
  }));
  return s;
}
function token(x, y, c, ini, col, foe, hp = 1) {
  const X = (x + .5) * c, Y = (y + .5) * c, r = c * .41, bw = c * .76;
  return `<ellipse cx="${X + 2}" cy="${Y + 3}" rx="${r}" ry="${r}" fill="#000" opacity=".45"/><circle cx="${X}" cy="${Y}" r="${r}" fill="${col}" stroke="${foe ? '#ff4a4a' : '#0b0c0f'}" stroke-width="${foe ? 3 : 2}"/>`
    + `<text x="${X}" y="${Y + c * .12}" text-anchor="middle" font-size="${c * .35}" font-weight="700" fill="#fff">${ini}</text>`
    + rect(X - bw / 2, y * c + c - 7, bw, 5, '#4a4f5c', 'stroke="#000"') + rect(X - bw / 2, y * c + c - 7, bw * hp, 5, hp > .5 ? '#3fae5a' : '#e0a02a');
}
const svg = (label, box, body, more = '') => `<svg role="img" aria-label="${label}" viewBox="${box}" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" ${more}>${body}</svg>`;
/** The picture on the start screen: a torch-lit crypt, three heroes and an orc behind the door. */
export function startPicture() {
  const c = 46, size = CRYPT.length * c;
  const lit = '<defs><radialGradient id="pdtorch" gradientUnits="userSpaceOnUse" cx="200" cy="320" r="290"><stop offset="0" stop-color="#ffb347" stop-opacity=".34"/><stop offset=".45" stop-color="#7a3d10" stop-opacity=".22"/><stop offset="1" stop-color="#050608" stop-opacity=".93"/></radialGradient></defs>';
  return svg('A torch-lit crypt with three heroes and an orc waiting behind the door', '35 70 390 390',
    lit + cells(CRYPT, c) + token(4, 6, c, 'TH', '#c23b57', false, .8) + token(3, 7, c, 'VX', '#7a53c9') + token(4, 8, c, 'OD', '#2f8f83', false, .45) + token(7, 6, c, 'OR', '#5d7a2b', true) + rect(0, 0, size, size, 'url(#pdtorch)'));
}
/** A real map (grid.js decode) for the scene screen, or the crypt while nothing is rolled. */
export function mapPicture(map) {
  const c = 24, kind = { o: '.', d: 'd', s: '#', u: '#', w: '~', h: 'o', t: 'o', D: 'D', L: 'D', O: 'D' };
  const rows = map ? Array.from({ length: map.h }, (_, y) => map.cells.slice(y * map.w, (y + 1) * map.w).map(k => kind[k] || '.').join('')) : CRYPT;
  return svg(map ? 'The map of the rolled scene' : 'A map, not rolled yet', `0 0 ${rows[0].length * c} ${rows.length * c}`, cells(rows, c)).replace('slice', 'meet');
}
