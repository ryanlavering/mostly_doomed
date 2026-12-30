/* MD-207: pushed away from somebody (Thunderwave): straight away from them, square by square, as far as there is room. Pure, but for the last line. */
import { fits, overlaps } from '../map/path.js';
import { clear, distOf } from './range.js';
import { nameOf } from './powers.js';

/** Where `k` ends when `by` pushes it `ft` feet: {x, y, ft}; ft 0 = it does not move. */
export function shoveTo(g, by, k, ft) {
  const p = g.pos[k], c = g.pos[by]; if (!g.map || !p || !c || p.in || by === k) return { x: 0, y: 0, ft: 0 };
  const sz = p.sz || 1, dx = p.x + sz / 2 - c.x - (c.sz || 1) / 2, dy = p.y + sz / 2 - c.y - (c.sz || 1) / 2, a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4, sx = Math.round(Math.cos(a)), sy = Math.round(Math.sin(a));
  let at = { x: p.x, y: p.y }, n = 0; if (!dx && !dy) return { ...at, ft: 0 };
  for (; n < Math.floor(ft / 5); n++) { const q = { x: at.x + sx, y: at.y + sy }; if (!fits(g.map, q.x, q.y, sz) || !clear(g.map, { ...at, sz }, { ...q, sz }, distOf(g)) || Object.entries(g.pos).some(([o, t]) => o !== k && overlaps(q.x, q.y, sz, t))) break; at = q; }
  return { ...at, ft: n * 5 };
}
/** On the DM's device, once the damage has landed: not whoever fell to it. It provokes nothing. */
export function shove(t, by, k, ft) {
  const g = t.view().game; if ((g.enc && g.enc.down && g.enc.down[k]) || (g.dying || {})[k]) return; const to = shoveTo(g, by, k, ft); if (!to.ft) return;
  const was = g.pos[k]; if (t.submit('g/move', { key: k, from: { x: was.x, y: was.y }, path: [{ x: to.x, y: to.y }], forced: true })) t.submit('g/elog', { text: `${nameOf(g, k)} is pushed ${to.ft} ft away.`, ev: { k: 'cond', t: k, w: `is pushed ${to.ft} ft away` } });
}
