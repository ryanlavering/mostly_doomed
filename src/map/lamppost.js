/* MD-297 (owner, 2027-01-01): "Street maps should include lampposts with lanterns attached." Pure but for drawLanterns().
   In a street a square of half cover with no other cover around it is a lamppost: told by the squares that are shown alone, so the map says nothing more than it did, one is painted like any other cover, and while a square beside it is still unseen it is ordinary cover.
   By night, out of doors, its lantern burns: what lies in its light is seen from as far as the weather allows, as by day. */
import { kindAt, coverKind } from './grid.js';
import { seenByAll } from './los.js';
import { litCells } from './light.js';

const LATE = ['evening', 'night', 'moonless'], AROUND = [-1, 0, 1].flatMap(b => [-1, 0, 1].map(a => [a, b])).filter(([a, b]) => a || b);
/** A lamp of 15 feet of bright light and 30 of dim, in squares. */
export const LANTERN = { bright: 3, dim: 6 };
/** `at(x, y)` = the kind shown there, undefined off the map. */
export const isPost = (k, x, y, at, kit) => kit === 'street' && k === 'h' && AROUND.every(([a, b]) => { const o = at(x + a, y + b); return !coverKind(o) && (o !== 'u' || a !== 0 && b !== 0); });
/** The lanterns that burn on a map now: [{x, y, sz, bright, dim}]. */
export function lanternsOn(map) {
  const m = map && map.mood; if (!m || m.kit !== 'street' || !m.out || !LATE.includes(m.time)) return [];
  const at = (x, y) => x < 0 || y < 0 || x >= map.w || y >= map.h ? undefined : kindAt(map, x, y), out = [];
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (isPost(at(x, y), x, y, at, m.kit)) out.push({ x, y, sz: 1, ...LANTERN });
  return out;
}
const kept = new Map(), none = new Map();
/** Every square in their light: Map 'x,y' -> 2 (bright) or 1 (dim). Remembered by what the map holds, as a map is changed in place; do not change the Map you get. */
export function lanternLight(map, secret = new Set()) {
  const m = map && map.mood; if (!m || m.kit !== 'street' || !m.out || !LATE.includes(m.time)) return none;
  const key = `${map.w}|${map.cells.join('')}|${[...secret].join(' ')}`; let o = kept.get(key); if (o) return o;
  o = litCells(map, lanternsOn(map), secret); kept.set(key, o); if (kept.size > 12) kept.delete(kept.keys().next().value); return o;
}
/** seenByAll() out of doors: `radius` squares in the night, `far` where a lantern shines. */
export function seenByLantern(map, viewers, { radius, far = radius, secret } = {}) {
  const more = secret ? { secret } : {}, near = seenByAll(map, viewers, { radius, ...more }); if (far <= radius) return near;
  const light = lanternLight(map, secret); if (light.size) for (const c of seenByAll(map, viewers, { radius: far, ...more })) if (light.has(c)) near.add(c); return near;
}
/** What is known of a map and not seen now, the same way. */
export function goneByLantern(map, viewers, opts) {
  const out = new Set(); if (!viewers.length) return out; const now = seenByLantern(map, viewers, opts);
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) { const c = x + ',' + y; if (kindAt(map, x, y) !== 'u' && !now.has(c)) out.add(c); } return out;
}
/** Does some of a token stand in the light of a lantern? */
export const underLantern = (map, t) => { const light = lanternLight(map), n = t.sz || 1; return light.size > 0 && Array.from({ length: n * n }, (_, i) => `${t.x + i % n},${t.y + Math.floor(i / n)}`).some(c => light.has(c)); };

const IRON = '#23262e', SHEEN = '#59606f', GLASS = '#c9b98a';
/** The post, in eighths of a square: a foot, a pole and a lantern under a little roof. */
export const POST = [[3, 7, 3, 1, IRON], [3, 7, 2, .5, SHEEN], [4, 3, 1, 4, IRON], [4, 3, .5, 4, SHEEN], [2.5, 0, 4, .5, IRON], [3, 0, 3, .5, SHEEN], [2.5, .5, 4, 2.5, IRON], [3, .5, 3, 2, GLASS], [4.25, .5, .5, 2, IRON]];

let sheet = null, sheetIs = '';
/** The light of the burning lanterns over squares of `C` pixels, after the night has been laid over the map and before the tokens. All of them on one black sheet, where the brighter one counts; walls keep the night on top. Returns how many burn. */
export function drawLanterns(x, map, C, secret = new Set()) {
  const all = lanternsOn(map); if (!all.length) return 0; const W = Math.ceil(map.w * C), H = Math.ceil(map.h * C), is = `${W}x${H}|${C}|${map.cells.join('')}|${[...secret].join(' ')}`;
  if (is !== sheetIs) {
    sheet ||= document.createElement('canvas'); sheet.width = W; sheet.height = H; sheetIs = is;
    const y = sheet.getContext('2d'); y.fillStyle = '#000'; y.fillRect(0, 0, W, H); y.globalCompositeOperation = 'lighten';
    for (const l of all) { const cx = (l.x + .5) * C, cy = (l.y + .5) * C, r = (l.bright + l.dim + .5) * C, g = y.createRadialGradient(cx, cy, C * .3, cx, cy, r);
      g.addColorStop(0, 'rgb(128,90,42)'); g.addColorStop(l.bright / (l.bright + l.dim + .5), 'rgb(66,42,18)'); g.addColorStop(1, '#000');
      y.save(); y.beginPath(); for (const c of litCells(map, [l], secret).keys()) { const [i, j] = c.split(',').map(Number), k = kindAt(map, i, j); if (k !== 's' && k !== 'u') y.rect(i * C, j * C, C, C); } y.clip(); y.fillStyle = g; y.fillRect(0, 0, W, H); y.restore(); }
  }
  x.save(); x.globalCompositeOperation = 'screen'; x.drawImage(sheet, 0, 0); x.globalCompositeOperation = 'source-over';
  for (const l of all) { const at = n => n * C / 8, cx = l.x * C + at(4.5), cy = l.y * C + at(1.5), g = x.createRadialGradient(cx, cy, 0, cx, cy, C * .7);
    g.addColorStop(0, '#ffd98acc'); g.addColorStop(.35, '#ffb55255'); g.addColorStop(1, '#ffb55200'); x.fillStyle = g; x.fillRect(cx - C * .7, cy - C * .7, C * 1.4, C * 1.4);
    x.fillStyle = '#ffe9ad'; x.fillRect(l.x * C + at(3), l.y * C + at(.5), at(1.25), at(2)); x.fillRect(l.x * C + at(4.75), l.y * C + at(.5), at(1.25), at(2)); }
  x.restore(); return all.length;
}
