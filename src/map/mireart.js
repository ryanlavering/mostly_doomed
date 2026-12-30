/* MD-209: how the ground of a spell looks: strands of web, or vines, over every open square of it. Drawn on the floor, under everything that stands there. */
import { cellsOf } from './template.js';

const strands = (x, C) => { x.strokeStyle = '#f2f4ffb0'; x.lineWidth = Math.max(1, C * .035); x.beginPath(); for (const [a, b, c, d] of [[0, 0, 1, 1], [1, 0, 0, 1], [.5, 0, .5, 1], [0, .5, 1, .5]]) { x.moveTo(a * C, b * C); x.lineTo(c * C, d * C); }
  for (const r of [.2, .38]) { const p = [0, 1, 2, 3, 4, 5, 6, 7].map(n => [C / 2 + Math.cos(n * Math.PI / 4) * r * C, C / 2 + Math.sin(n * Math.PI / 4) * r * C]); x.moveTo(...p[7]); for (const q of p) x.lineTo(...q); } x.stroke(); };
const vines = (x, C) => { x.lineCap = 'round'; for (const [c, w] of [['#12300f', .13], ['#5fae4a', .07]]) { x.strokeStyle = c; x.lineWidth = C * w; x.beginPath(); x.moveTo(0, C * .3); x.bezierCurveTo(C * .4, 0, C * .5, C * .7, C, C * .35); x.moveTo(C * .2, C); x.bezierCurveTo(C * .1, C * .5, C * .8, C * .9, C * .75, C * .55); x.stroke(); } };
/** `open(i, j)`: is that square floor somebody can see? Returns how many squares were drawn. */
export function drawMire(x, m, list, C, open) {
  let n = 0; const done = new Set();
  for (const a of list || []) for (const [i, j] of cellsOf(a, m.w, m.h)) { const c = a.boon + i + ',' + j; if (done.has(c) || !open(i, j)) continue; done.add(c); n++; x.save(); x.beginPath(); x.rect(i * C, j * C, C, C); x.clip(); x.translate(i * C, j * C); (a.boon === 'web' ? strands : vines)(x, C); x.restore(); }
  return n;
}
