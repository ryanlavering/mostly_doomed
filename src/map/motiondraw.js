/* PD-455: what is painted under a moving token: the shadow of its hop, the trail of a dash, the red glow of a blow being wound up. */
export function noteUnder(x, at, C, r, color) {
  x.save();
  at.trail.forEach(([tx, ty], i) => { x.globalAlpha = i ? .14 : .28; x.fillStyle = color; x.beginPath(); x.arc(tx * C + r / 2, ty * C + r / 2, r / 2 - 4, 0, 7); x.fill(); });
  x.globalAlpha = 1;
  if (at.lift > 0) { x.fillStyle = '#0006'; x.beginPath(); x.ellipse(at.x * C + r / 2, at.y * C + r * .82, r * .32, r * .12, 0, 0, 7); x.fill(); }
  if (at.glow > 0) { const cx = at.x * C + r / 2, cy = (at.y - at.lift) * C + r / 2, g = x.createRadialGradient(cx, cy, r * .35, cx, cy, r * .75); g.addColorStop(0, `rgba(255,48,24,${.85 * at.glow})`); g.addColorStop(1, 'rgba(255,48,24,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r * .75, 0, 7); x.fill(); }
  x.restore();
}
