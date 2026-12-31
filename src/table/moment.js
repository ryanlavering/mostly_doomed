/* MD-263, step 4: a moment of the game, worked out of the record (chronicle.js): the last picture before it, and the walks and falls since. Pure. Docs: docs/design/chronicle.md. */
import { decode, seen } from '../map/grid.js';

/** The index of row `i`, or of the last one before it. */
export function indexOf(rows, i) { let a = 0, b = rows.length - 1, n = -1; while (a <= b) { const m = (a + b) >> 1; if (rows[m].i <= i) { n = m; a = m + 1; } else b = m - 1; } return n; }
/** How it stood when row `i` had happened: {map, kit, name, c, f, r, pos: Map(key -> {x, y, sz}), out: Set(keys of who is down), who, walk?: the steps just made, from?, to?: who did it to whom}; null when there is no picture of that place. Only what the party had seen: a token in the dark is not in it. */
export function momentAt(rows, i) {
  let n = indexOf(rows, i); if (n < 0) return null; const row = rows[n];
  let a = n; while (a > 0 && rows[a].k !== 'place') a--;   // where this stay begins
  let f = n; while (f > a && rows[f].k !== 'frame') f--;
  if (rows[f].k !== 'frame') { f = a; while (f < rows.length && rows[f].k !== 'frame' && (f === a || rows[f].k !== 'place')) f++; if (!rows[f] || rows[f].k !== 'frame') return null; }
  if (row.f && rows[f].f !== row.f) for (let j = n + 1; j < rows.length && rows[j].k !== 'place'; j++) if (rows[j].k === 'frame' && rows[j].f === row.f) { f = j; break; }   // the first words of a fight come before its first picture
  const at = rows[f], map = decode(at.map); if (!map) return null;
  const pos = new Map(Object.entries(at.pos).map(([k, [x, y, sz]]) => [k, { x, y, sz }])), out = new Set(at.out || []);
  const tread = (key, x, y) => { if (key[0] !== 'm' && x >= 0 && y >= 0 && x < map.w && y < map.h && map.cells[y * map.w + x] === 'u') map.cells[y * map.w + x] = 'o'; };   // seen since the picture was taken: one of the party stood there
  for (let j = f + 1; j <= n; j++) {
    const { k, w, e } = rows[j];
    if (k === 'walk') { const [x, y] = w.path.at(-1); for (const [a, b] of w.path) tread(w.key, a, b); pos.set(w.key, { x, y, sz: (pos.get(w.key) || {}).sz || 1 }); }
    else if (k === 'put') { for (const [key, p] of Object.entries(rows[j].pos)) if (p) { tread(key, p[0], p[1]); pos.set(key, { x: p[0], y: p[1], sz: p[2] }); } else pos.delete(key); }
    else if (k === 'event' && !e.gone && e.k === 'down' && e.t) out.add(e.t); else if (k === 'event' && !e.gone && e.k === 'up') out.delete(e.t || e.a);
  }
  for (const [k, p] of pos) if (!seen(map, p)) pos.delete(k);
  const e = row.k === 'event' ? row.e : {}, has = k => pos.has(k) ? k : undefined;
  return { map, kit: at.kit || 'wild', name: rows[a].k === 'place' ? rows[a].name : '', c: row.c, f: row.f, r: row.r, p: row.p, pos, out, who: at.who || {}, ...(row.k === 'walk' ? { walk: row.w.path } : {}), ...(e.t && e.t !== e.a && has(e.a) && has(e.t) ? { from: e.a, to: e.t } : has(e.a || e.t) ? { from: e.a || e.t } : row.k === 'walk' ? { from: has(row.w.key) } : {}) };
}
/** The part of the map to show in a box of W by H: {C: size of a square, x, y: the square at the left top (may be a fraction)}. All that is known when it is large enough to read; else the part around what happens. */
export function framing(m, W, H, least = 17, most = 52) {
  const { w, h, cells } = m.map; let a = w, b = h, c = -1, d = -1; cells.forEach((k, n) => { if (k === 'u') return; const x = n % w, y = (n - x) / w; a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); });
  if (c < 0) { a = b = 0; c = w - 1; d = h - 1; } const nw = c - a + 1, nh = d - b + 1, C = Math.max(least, Math.min(most, Math.floor(Math.min(W / nw, H / nh))));
  const on = [m.from, m.to].map(k => m.pos.get(k)).filter(Boolean), all = on.length ? on : [...m.pos].filter(([k]) => k[0] === 'c').map(([, p]) => p), mid = f => all.length ? all.reduce((s, p) => s + p[f] + p.sz / 2, 0) / all.length : f === 'x' ? a + nw / 2 : b + nh / 2;
  const put = (from, n, room, want) => n <= room ? from - (room - n) / 2 : Math.max(from, Math.min(from + n - room, want - room / 2));
  return { C, x: put(a, nw, W / C, mid('x')), y: put(b, nh, H / C, mid('y')) };
}
