/* The mark of a way in or out on the map (owner, 2026-12-23: "clear entry and exit direction"): an arrow off the side it leads to, or steps with an arrow up or down, bigger than a square so that a phone shows it, with the name beside it. Canvas only; the DM's own drawing. */
const TURN = { e: 0, s: Math.PI / 2, w: Math.PI, n: -Math.PI / 2, up: -Math.PI / 2, down: Math.PI / 2 };
export function drawWay(x, e, dir, C, W, H) {
  const B = C * 1.6, hold = (v, max) => Math.max(B / 2 + 1, Math.min(max - B / 2 - 1, v)), cx = hold((e.x + .5) * C, W), cy = hold((e.y + .5) * C, H), stair = dir === 'up' || dir === 'down', low = cy > H / 2;
  x.save(); x.fillStyle = '#12382ae6'; x.strokeStyle = '#7fe3a4'; x.lineWidth = Math.max(1.5, C * .07);
  x.fillRect(cx - B / 2, cy - B / 2, B, B); x.strokeRect(cx - B / 2, cy - B / 2, B, B);
  if (stair) { const up = dir === 'up' ? 1 : -1, s = B * .17; let px = cx - B * .4, py = cy + up * B * .28; x.lineWidth *= 1.4; x.beginPath(); x.moveTo(px, py); for (let i = 0; i < 3; i++) { py -= up * s; x.lineTo(px, py); px += s; x.lineTo(px, py); } x.stroke(); }
  x.save(); x.translate(stair ? cx + B * .27 : cx, cy); x.rotate(TURN[dir]); const k = B * (stair ? .7 : 1.05); x.scale(k, k);
  x.fillStyle = '#9ff0b0'; x.beginPath(); x.moveTo(.36, 0); x.lineTo(0, -.3); x.lineTo(0, -.11); x.lineTo(-.34, -.11); x.lineTo(-.34, .11); x.lineTo(0, .11); x.lineTo(0, .3); x.closePath(); x.fill(); x.restore();
  x.font = `700 ${Math.max(11, C * .55)}px system-ui`; x.textAlign = 'center'; x.textBaseline = low ? 'bottom' : 'top';
  const w = x.measureText(e.name).width / 2 + 3, tx = Math.max(w, Math.min(W - w, cx)), ty = low ? cy - B / 2 - 3 : cy + B / 2 + 3;
  x.lineWidth = 3; x.strokeStyle = '#000'; x.strokeText(e.name, tx, ty); x.fillStyle = '#9ff0b0'; x.fillText(e.name, tx, ty); x.restore();
}
