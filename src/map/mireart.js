/* MD-209: how the ground of a spell looks: strands of web, or vines, over every open square of it. Drawn on the floor, under everything that stands there. */
import { cellsOf } from './template.js';

const strands = (x, C) => { x.strokeStyle = '#f2f4ffb0'; x.lineWidth = Math.max(1, C * .035); x.beginPath(); for (const [a, b, c, d] of [[0, 0, 1, 1], [1, 0, 0, 1], [.5, 0, .5, 1], [0, .5, 1, .5]]) { x.moveTo(a * C, b * C); x.lineTo(c * C, d * C); }
  for (const r of [.2, .38]) { const p = [0, 1, 2, 3, 4, 5, 6, 7].map(n => [C / 2 + Math.cos(n * Math.PI / 4) * r * C, C / 2 + Math.sin(n * Math.PI / 4) * r * C]); x.moveTo(...p[7]); for (const q of p) x.lineTo(...q); } x.stroke(); };
const vines = (x, C) => { x.lineCap = 'round'; for (const [c, w] of [['#12300f', .13], ['#5fae4a', .07]]) { x.strokeStyle = c; x.lineWidth = C * w; x.beginPath(); x.moveTo(0, C * .3); x.bezierCurveTo(C * .4, 0, C * .5, C * .7, C, C * .35); x.moveTo(C * .2, C); x.bezierCurveTo(C * .1, C * .5, C * .8, C * .9, C * .75, C * .55); x.stroke(); } };
/** MD-234: pale wisps that circle whoever called them. */
const wisps = (x, C) => { x.fillStyle = '#ffe9a81c'; x.fillRect(0, 0, C, C); x.lineCap = 'round'; x.strokeStyle = '#fff3c4a0'; x.lineWidth = Math.max(1, C * .05); x.beginPath(); x.moveTo(C * .22, C * .68); x.bezierCurveTo(C * .2, C * .3, C * .6, C * .2, C * .68, C * .42); x.bezierCurveTo(C * .72, C * .58, C * .5, C * .6, C * .5, C * .46); x.stroke(); };
/** `open(i, j)`: is that square floor somebody can see? Returns how many squares were drawn. */
export function drawMire(x, m, list, C, open) {
  let n = 0; const done = new Set();
  for (const a of list || []) for (const [i, j] of cellsOf(a, m.w, m.h)) { const c = a.boon + i + ',' + j; if (done.has(c) || !open(i, j)) continue; done.add(c); n++; x.save(); x.beginPath(); x.rect(i * C, j * C, C, C); x.clip(); x.translate(i * C, j * C); if (a.boon === 'spirit-guardians') { x.translate(C / 2, C / 2); x.rotate(((i * 7 + j * 3) % 4) * Math.PI / 2); x.translate(-C / 2, -C / 2); } (a.boon === 'web' ? strands : a.boon === 'spirit-guardians' ? wisps : vines)(x, C); x.restore(); }
  return n;
}
