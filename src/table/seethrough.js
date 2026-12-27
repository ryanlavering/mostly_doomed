/* MD-137 (owner, 2026-12-27): "The controls should go semitransparent when they're occluding the party's view to let the player see what's there."
   A button that lies on the map lets the map show through while a character of the party stands under it or within a square of it. It works as before; with its list open or the focus on it, it is solid. */
import { isOut } from './encounter.js';

const ROOM = 1, EVERY = 250;   // squares around a character that count as their view; ms
/** Does the box `r` cover any of the party? `c`: the board's box on the screen, `cell`: a square's side. Pure. */
export function covers(r, c, cell, party) {
  return party.some(p => { const x = c.left + (p.x - ROOM) * cell, y = c.top + (p.y - ROOM) * cell, n = ((p.sz || 1) + 2 * ROOM) * cell; return x < r.right && x + n > r.left && y < r.bottom && y + n > r.top; });
}
/** `now()`: {map: the element the buttons lie on, g}, or null. Looked at a few times a second, since the board also moves by scrolling, pinching and following the party. */
export function seeThrough(els, now) {
  const look = () => {
    const s = now(), cv = s && s.g && s.g.map && s.map.offsetParent && s.map.querySelector('canvas[data-map]'), c = cv && cv.getBoundingClientRect();
    const party = c && c.width ? Object.entries(s.g.pos || {}).filter(([k]) => k[0] === 'c' && !isOut(s.g, k)).map(([, p]) => p) : [];
    for (const el of els) el.classList.toggle('thru', party.length > 0 && el.isConnected && covers(el.getBoundingClientRect(), c, c.width / s.g.map.w, party));
  };
  setInterval(() => { if (!document.hidden) look(); }, EVERY); return look;
}
