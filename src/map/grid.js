/* v5.2 map grid (docs/design/v5.2-map.md section 2): square 5 ft cells, one kind letter per cell, run-length string encoding. Pure, no DOM. */
export const MAX = 80;
/** o open, d difficult, s solid, D door closed, L door locked, O door open, h half cover, t three-quarters cover, H and T the same but too solid to walk through (a sarcophagus, a statue; MD-183), w water, u unknown (players only: not yet revealed). */
export const KINDS = 'odsDLOhtHTwu';
export const blocks = k => k === 's' || k === 'D' || k === 'L' || k === 'u' || k === 'H' || k === 'T';
/** Cover of any kind as 'h' or 't', whether one can walk through it or not; '' for the rest. */
export const coverKind = k => k === 'h' || k === 'H' ? 'h' : k === 't' || k === 'T' ? 't' : '';
export const rough = k => k === 'd' || k === 'w';   // each foot costs 2

export function makeMap(w, h, fill = 'o') {
  if (!(Number.isInteger(w) && Number.isInteger(h) && w >= 1 && h >= 1 && w <= MAX && h <= MAX)) throw new Error('bad map size');
  return {w, h, cells: new Array(w * h).fill(fill)};
}
export const kindAt = (m, x, y) => (x >= 0 && y >= 0 && x < m.w && y < m.h) ? m.cells[y * m.w + x] : 's';   // off the map reads as a wall
export const setKind = (m, x, y, k) => { if (KINDS.includes(k) && x >= 0 && y >= 0 && x < m.w && y < m.h) m.cells[y * m.w + x] = k; };

/** '40x30:12o3d...' run-length: a count then a kind letter, row-major. */
export function encode(m) {
  let out = `${m.w}x${m.h}:`, i = 0;
  while (i < m.cells.length) { let j = i; while (j < m.cells.length && m.cells[j] === m.cells[i]) j++; out += (j - i) + m.cells[i]; i = j; }
  return out;
}
/** Strict: returns null for anything malformed rather than a half map (ops come from other devices). */
export function decode(s) {
  const mt = /^(\d{1,2})x(\d{1,2}):((?:\d+[odsDLOhtHTwu])*)$/.exec(String(s));
  if (!mt) return null;
  const w = +mt[1], h = +mt[2];
  if (w < 1 || h < 1 || w > MAX || h > MAX) return null;
  const cells = [];
  for (const [, n, k] of mt[3].matchAll(/(\d+)([odsDLOhtHTwu])/g)) { if (cells.length + +n > w * h) return null; for (let i = 0; i < +n; i++) cells.push(k); }
  return cells.length === w * h ? {w, h, cells} : null;
}

/** A token is seen by players unless every cell of its footprint is unknown fog ('u'). Cosmetic (the position is public); real secrecy is a staged token. */
export function seen(map, p) {
  if (!map) return true;
  for (let j = 0; j < p.sz; j++) for (let i = 0; i < p.sz; i++) if (kindAt(map, p.x + i, p.y + j) !== 'u') return true;
  return false;
}
