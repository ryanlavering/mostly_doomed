/* v5.3d spell templates (docs/design/v5.3-polish.md section 4). Pure geometry on the 5 ft grid.
   A template is {shape, x, y, dir, size, w?}: (x, y) is a grid INTERSECTION (0..w, 0..h), dir is degrees clockwise from east (screen y points down), size and w are feet.
   A cell is in the area when its CENTRE is inside the shape (a deterministic stand-in for the table rule); a token is hit when any cell of its footprint is in. */
import { sealed } from './path.js';
export const SHAPES = ['cone', 'line', 'sphere', 'cube'];
export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const EPS = 1e-9;

/** Is the point (px, py), in cell units, inside the template? */
export function inside(t, px, py) {
  const r = (t.dir || 0) * Math.PI / 180, dx = px - t.x, dy = py - t.y, S = t.size / 5;
  if (t.shape === 'sphere') return dx * dx + dy * dy <= S * S + EPS;
  const along = dx * Math.cos(r) + dy * Math.sin(r), lat = -dx * Math.sin(r) + dy * Math.cos(r);
  if (along < -EPS || along > S + EPS) return false;
  if (t.shape === 'cone') return Math.abs(lat) <= along / 2 + EPS;   // width at any distance equals that distance
  const half = t.shape === 'line' ? (t.w || 5) / 10 : S / 2;   // the origin sits in the middle of the first edge (line) or face (cube)
  return lat > -half + EPS && lat <= half + EPS;   // half-open across, so a centre exactly on the side counts on one side only and a 5 ft line is one cell wide
}
/** The cells ([x, y] top-left corners) whose centre is in the template, clipped to a w x h map. */
export function cellsOf(t, w, h) {
  const out = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(t, x + .5, y + .5)) out.push([x, y]);
  return out;
}
/** The keys of tokens (`pos`: key -> {x, y, sz}) with at least one footprint cell in the template. */
export function targets(t, pos) {   // MD-186: nothing gets into a monster that swallowed somebody; `t.by` in there reaches the monster and whoever is with them
  const hit = [], me = (t.by && pos[t.by]) || {};
  for (const [k, p] of Object.entries(pos)) { if (sealed(me, p)) continue; const sz = p.sz || 1; let any = false; for (let j = 0; j < sz && !any; j++) for (let i = 0; i < sz && !any; i++) if (inside(t, p.x + i + .5, p.y + j + .5)) any = true; if (any) hit.push(k); }
  return hit.sort();
}
/** Snap degrees to the nearest 45 (phone aiming). */
export const snap45 = d => ((Math.round(d / 45) * 45) % 360 + 360) % 360;
/** Validate and clean template data from an op; returns null if unusable. */
export function clean(d, mapW, mapH) {
  if (!d || !SHAPES.includes(d.shape) || !Number.isInteger(d.x) || !Number.isInteger(d.y) || d.x < 0 || d.y < 0 || d.x > mapW || d.y > mapH) return null;
  const size = d.size, dir = Number.isInteger(d.dir) ? ((d.dir % 360) + 360) % 360 : 0;
  if (!Number.isInteger(size) || size < 5 || size > 120 || size % 5) return null;
  const w = d.shape === 'line' ? (Number.isInteger(d.w) && d.w >= 5 && d.w <= 30 && d.w % 5 === 0 ? d.w : 5) : undefined;
  return { shape: d.shape, x: d.x, y: d.y, dir, size, ...(w ? { w } : {}) };
}
