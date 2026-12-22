// PD-340: the cells of a painted shape, from one corner or end to the other. Pure; every list is clipped to the map and holds each cell once.
import { line } from './los.js';
export const PAINT_SHAPES = [['free', 'Freehand'], ['line', 'Line'], ['rect', 'Rectangle'], ['rectfill', 'Rectangle, filled'], ['oval', 'Oval'], ['ovalfill', 'Oval, filled'], ['fill', 'Fill an area']];
const box = (a, b) => ({ x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y) });
/** The oval that touches all four sides of the box; a square box gives a circle. A cell is in it when its middle is. */
function inOval({ x0, x1, y0, y1 }) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0 + 1) / 2, ry = (y1 - y0 + 1) / 2;
  return (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
}
export function shapeCells(shape, a, b, w, h) {
  const out = [], q = box(a, b), put = (x, y) => { if (x >= 0 && y >= 0 && x < w && y < h) out.push({ x, y }); };
  if (shape === 'line') { for (const [x, y] of line(a.x, a.y, b.x, b.y)) put(x, y); return out; }
  const oval = shape.startsWith('oval'), full = shape.endsWith('fill'), has = oval ? inOval(q) : () => true, within = (x, y) => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1 && has(x, y);
  for (let y = q.y0; y <= q.y1; y++) for (let x = q.x0; x <= q.x1; x++) if (within(x, y) && (full || !within(x - 1, y) || !within(x + 1, y) || !within(x, y - 1) || !within(x, y + 1))) put(x, y);   // the outline: a cell with a side that looks out
  return out;
}
/** Every cell joined to (x, y) side by side with the same `key(x, y)`. */
export function floodCells(x, y, w, h, key) {
  if (x < 0 || y < 0 || x >= w || y >= h) return []; const want = key(x, y), had = new Set([y * w + x]), out = [{ x, y }];
  for (let i = 0; i < out.length; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = out[i].x + dx, ny = out[i].y + dy, n = ny * w + nx; if (nx < 0 || ny < 0 || nx >= w || ny >= h || had.has(n) || key(nx, ny) !== want) continue; had.add(n); out.push({ x: nx, y: ny }); }
  return out;
}
