/* PD-456: the class picture of PD-443 as a small badge on the edge of a character's token; the skull for the dead. Left out where it would be too small to read. */
import { iconFor } from '../table/classicon.js';
import { isGone } from '../table/dead.js';

const AT = -Math.PI / 4, HALF = .5, MIN = 28;   // top right: the HP bar is at the foot; halo arcs leave this much of the ring free for it
export function badgeFor(g, key, size) {
  if (key[0] !== 'c' || size < MIN) return '';
  const c = Object.values(g.cards).find(q => q.card.cid === key.slice(2));
  return iconFor(c && c.card.cls, isGone(g, key));
}
/** A halo arc's angle, squeezed into the part of the ring the badge leaves. */
export const roundBadge = a => AT + HALF + (a + Math.PI / 2) * (Math.PI * 2 - HALF * 2) / (Math.PI * 2);
export function drawBadge(x, icon, cx, cy, r) {
  const rr = Math.max(7, r * .18), bx = cx + r * .34, by = cy - r * .34;
  x.save(); x.beginPath(); x.arc(bx, by, rr, 0, 7); x.fillStyle = '#10131a'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#e8e2d0'; x.stroke();
  x.fillStyle = '#fff'; x.font = `${Math.round(rr * 1.3)}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(icon, bx, by + rr * .08); x.restore();
}
