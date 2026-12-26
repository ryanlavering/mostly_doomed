/* MD-111: an emoji on the canvas, centred on what is really drawn. Safari on the iPhone measures those made of several codes (⚔️, 🗡️, 🧑‍🌾) wrongly, and "centred" text landed half a picture to the right (owner, 2026-12-26).
   So each is drawn once on a small canvas of its own, the ink is looked for, and that piece is laid with its middle on the spot. */
const kept = new Map(), MOST = 80, STEP = 8;
/** {c: its canvas, w, h: size of the ink, px: the letter size it was drawn at}, or null when nothing was drawn. */
function cut(e, px) {
  const key = px + e; if (kept.has(key)) return kept.get(key); let out = null;
  try {
    const c = document.createElement('canvas'), W = c.width = px * 4, H = c.height = px * 2, x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.font = `${px}px system-ui`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(e, px * 1.5, px);
    const d = x.getImageData(0, 0, W, H).data; let l = W, r = -1, t = H, b = -1; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (d[(j * W + i) * 4 + 3] > 24) { if (i < l) l = i; if (i > r) r = i; if (j < t) t = j; b = j; }
    if (r >= l) { const s = document.createElement('canvas'), w = s.width = r - l + 1, h = s.height = b - t + 1; s.dataset.glyph = e; s.getContext('2d').drawImage(c, l, t, w, h, 0, 0, w, h); out = { c: s, w, h, px }; }
  } catch {}
  if (kept.size >= MOST) kept.delete(kept.keys().next().value); kept.set(key, out); return out;
}
/** Draws `e` at a letter size of `size` with the middle of its picture on (cx, cy). */
export function drawGlyph(x, e, cx, cy, size) {
  const m = x.getTransform ? x.getTransform() : null, k = m ? Math.hypot(m.a, m.b) || 1 : 1, g = cut(e, Math.min(256, Math.max(STEP, Math.ceil(size * k / STEP) * STEP)));   // in steps, so that zooming does not make one for every size
  if (g) { const s = size / g.px; x.drawImage(g.c, cx - g.w * s / 2, cy - g.h * s / 2, g.w * s, g.h * s); return; }
  x.fillStyle = '#fff'; x.font = `${Math.round(size)}px system-ui`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, cx, cy);
}
