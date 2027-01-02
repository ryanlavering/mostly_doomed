/* The mark of a way in or out on the map (owner, 2026-12-23: "clear entry and exit direction"): an arrow off the side it leads to, or steps with an arrow up or down, bigger than a square so that a phone shows it, with the name beside it. Canvas only. */
const TURN = { e: 0, s: Math.PI / 2, w: Math.PI, n: -Math.PI / 2, up: -Math.PI / 2, down: Math.PI / 2, short: -Math.PI / 4 };
/** MD-94 (owner, 2026-12-25: "a little heavy handed"): the everyday mark: a soft arrow, or steps with one, filling its own square (owner, 2026-12-28: they were too small), and a name. drawWay is the loud one, for where the party runs or was told to go. */
export function drawExit(x, e, dir, C, W, H) {
  const B = Math.max(14, C), hold = (v, max) => Math.max(B / 2, Math.min(max - B / 2, v)), cx = hold((e.x + .5) * C, W), cy = hold((e.y + .5) * C, H), stair = dir === 'up' || dir === 'down', low = cy > H / 2;
  x.save(); x.fillStyle = '#12382a80'; x.beginPath(); x.arc(cx, cy, B / 2, 0, 7); x.fill(); x.strokeStyle = x.fillStyle = '#86c79a';
  if (stair) { const up = dir === 'up' ? 1 : -1, s = B * .15; let px = cx - B * .32, py = cy + up * B * .22; x.lineWidth = Math.max(1, B * .07); x.beginPath(); x.moveTo(px, py); for (let i = 0; i < 3; i++) { py -= up * s; x.lineTo(px, py); px += s; x.lineTo(px, py); } x.stroke(); }
  x.save(); x.translate(stair ? cx + B * .24 : cx, cy); x.rotate(TURN[dir]); const k = B * (stair ? .55 : .9); x.scale(k, k);
  x.beginPath(); x.moveTo(.4, 0); x.lineTo(0, -.32); x.lineTo(0, -.1); x.lineTo(-.4, -.1); x.lineTo(-.4, .1); x.lineTo(0, .1); x.lineTo(0, .32); x.closePath(); x.fill(); x.restore();
  if (e.name) { x.font = `600 ${Math.max(12, Math.min(20, C * .5))}px system-ui`; x.textAlign = 'center'; x.textBaseline = low ? 'bottom' : 'top'; const w = x.measureText(e.name).width / 2 + 3, tx = Math.max(w, Math.min(W - w, cx)), ty = low ? cy - B / 2 - 1 : cy + B / 2 + 1; x.lineWidth = 2.5; x.strokeStyle = '#000a'; x.strokeText(e.name, tx, ty); x.fillText(e.name, tx, ty); }
  x.restore();
}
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
/** MD-59: where the party was told to look about: a pin with its point on the square. */
export function drawPin(x, p, C) {
  const cx = (p.x + .5) * C, cy = (p.y + .62) * C, r = Math.max(7, C * .34), top = cy - r * 2; x.save(); x.fillStyle = '#ffd166'; x.strokeStyle = '#000'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx - r * .85, top + r * .5); x.arc(cx, top, r, Math.PI * .83, Math.PI * .17); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#000'; x.beginPath(); x.arc(cx, top, r * .36, 0, 7); x.fill(); x.restore();
}
/** MD-59: the foe the party was told to go for: four gold corners around its token. */
export function drawAim(x, cx, cy, r) {
  const h = r / 2 + 1, l = r * .3; x.save(); for (const [c, w] of [['#000', 6], ['#ffd166', 3]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.moveTo(cx + a * h, cy + b * (h - l)); x.lineTo(cx + a * h, cy + b * h); x.lineTo(cx + a * (h - l), cy + b * h); } x.stroke(); } x.restore();
}
