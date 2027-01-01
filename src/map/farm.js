/* MD-277 (owner, 2027-01-01): "New map tile type to add: Farm. One or two small buildings (farmhouse, shed) or a barn, a garden or paddock with livestock. Grass and dirt ground covers." Lays a farm out on open ground, for gen.js. Pure: `R` are its dice.
   `m.lay` says what one walks on, a letter for each square like `m.cells`: o grass, d trodden earth, D boards and O straw indoors (floors.js). */
import { kindAt, setKind } from './grid.js';

const at = (m, x, y) => y * m.w + x;
export function farm(m, R, n, keep) {
  const lay = m.lay = m.cells.map(() => 'o'), cx = m.w >> 1, cy = m.h >> 1, taken = [], put = (x, y, k) => { if (x > 0 && y > 0 && x < m.w - 1 && y < m.h - 1 && lay[at(m, x, y)] === 'o' && kindAt(m, x, y) !== 's') lay[at(m, x, y)] = k; };
  const clash = (x, y, w, h, gap) => taken.some(t => x < t.x + t.w + gap && t.x < x + w + gap && y < t.y + t.h + gap && t.y < y + h + gap);
  /* a free spot for something of w by h, with two squares of open ground round it, and off the edges, where the ways are */
  const spot = (w, h) => { const free = []; for (let y = 2; y <= m.h - h - 2; y++) for (let x = 3; x <= m.w - w - 3; x++) { if (clash(x, y, w, h, 2)) continue; let ok = true; for (let b = y - 1; b <= y + h && ok; b++) for (let a = x - 1; a <= x + w; a++) if (keep(a, b)) { ok = false; break; } if (ok) free.push({ x, y, w, h }); } if (!free.length) return null; const s = R.pick(free); taken.push(s); return s; };
  const doors = [];
  const build = (w, h, floor, fit) => {
    const s = spot(w, h) || spot(w = Math.min(w, 6), h = Math.min(h, 5)) || spot(w = Math.min(w, 5), h); if (!s) return false; const { x, y } = s, tall = Math.abs(cy - (y + h / 2)) >= Math.abs(cx - (x + w / 2));   // the door looks to the yard
    for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) { const edge = a === x || b === y || a === x + w - 1 || b === y + h - 1; setKind(m, a, b, edge ? 's' : 'o'); if (!edge) lay[at(m, a, b)] = floor; }
    const dx = tall ? x + R.int(2, w - 3) : x + w / 2 < cx ? x + w - 1 : x, dy = tall ? y + h / 2 < cy ? y + h - 1 : y : y + R.int(2, Math.max(2, h - 3)), out = tall ? [0, dy === y ? -1 : 1] : [dx === x ? -1 : 1, 0];
    setKind(m, dx, dy, fit === 'barn' ? 'O' : 'D'); doors.push([dx + out[0], dy + out[1]]); const inn = [dx - out[0], dy - out[1]], clear = (a, b) => Math.max(Math.abs(a - inn[0]), Math.abs(b - inn[1])) > 1;
    /* what stands in it: along the walls, never in the way of the door */
    const wall = []; for (let b = y + 1; b < y + h - 1; b++) for (let a = x + 1; a < x + w - 1; a++) if ((a === x + 1 || b === y + 1 || a === x + w - 2 || b === y + h - 2) && clear(a, b)) wall.push([a, b]);
    for (let i = fit === 'shed' ? 1 : 3; i > 0 && wall.length; i--) { const [a, b] = wall.splice(R.int(0, wall.length - 1), 1)[0]; setKind(m, a, b, fit === 'house' ? R.pick(['h', 't']) : fit === 'barn' ? R.pick(['t', 't', 'h']) : 't'); }
    return true;
  };
  const small = m.w < 18 || m.h < 15;
  const paddock = () => { const s = spot(small ? 5 : R.int(6, 8), small ? 5 : R.int(5, 7)); if (!s) return false; const { x, y, w, h } = s, gate = R.int(0, 3), g = R.int(1, (gate < 2 ? h : w) - 3);
    for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) { const l = a === x, r = a === x + w - 1, t = b === y, u = b === y + h - 1; if (!(l || r || t || u)) { if (R.chance(.3)) put(a, b, 'd'); continue; }
      const side = gate === 0 ? l : gate === 1 ? r : gate === 2 ? t : u, i = gate < 2 ? b - y : a - x; if (side && (i === g || i === g + 1)) put(a, b, 'd'); else setKind(m, a, b, 'h'); }
    return true; };
  const garden = () => { const s = spot(small ? 4 : R.int(5, 7), small ? 4 : 5); if (!s) return false; for (let b = s.y; b < s.y + s.h; b++) for (let a = s.x; a < s.x + s.w; a++) { put(a, b, 'd'); if ((b - s.y) % 2 === 0) setKind(m, a, b, 'd'); } return true; };
  const first = R.chance(.65), field = !small && (first ? paddock() : garden());   // the large thing first, while there is room; on a small farm the house
  const barn = R.chance(.45), got = barn ? build(small ? 6 : R.int(7, 9), small ? 5 : R.int(6, 7), 'O', 'barn') : build(small ? 6 : R.int(6, 8), small ? 5 : R.int(5, 6), 'D', 'house'); if (!got) { m.failed = true; return; }   // no farm without a roof: another try
  if (!small && (!barn || R.chance(.5))) barn ? build(6, 5, 'D', 'house') : build(4, 4, 'O', 'shed');
  if (small ? !(first ? paddock() : garden()) : true) first ? garden() : paddock();
  /* the yard: trodden from door to door and on to the way in */
  const paths = doors.length ? [[[1, cy], doors[0]], ...doors.slice(1).map((d, i) => [doors[i], d])] : [];
  for (const [[x0, y0], [x1, y1]] of paths) { let x = x0, y = y0; for (let g = 0; g < 200; g++) { put(x, y, 'd'); if (R.chance(.5)) put(x, y + 1, 'd'); if (x === x1 && y === y1) break; if (x !== x1 && (y === y1 || R.chance(.6))) x += Math.sign(x1 - x); else y += Math.sign(y1 - y); } }
  for (const [x, y] of doors) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (R.chance(.8)) put(x + c, y + b, 'd');
  /* hay, bushes and a cart about the place; nothing before a door */
  for (let i = 0, left = n * 4 + 2; i < 80 && left; i++) { const x = R.int(2, m.w - 3), y = R.int(2, m.h - 3); if (keep(x, y) || clash(x, y, 1, 1, 1) || kindAt(m, x, y) !== 'o' || doors.some(d => Math.max(Math.abs(d[0] - x), Math.abs(d[1] - y)) < 3)) continue; let free = true; for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (kindAt(m, x + c, y + b) !== 'o') free = false; if (free) { setKind(m, x, y, R.pick(['h', 't'])); left--; } }
}
/** Is (x, y) inside a fence? Three of four ways one comes to the fence before anything else. Told by the map alone, for the animals. */
export const fenced = (m, x, y) => kindAt(m, x, y) === 'o' && [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => { for (let i = 1; i < 8; i++) { const k = kindAt(m, x + a * i, y + b * i); if (k === 'h') return true; if (k !== 'o') return false; } return false; }).length >= 3;
