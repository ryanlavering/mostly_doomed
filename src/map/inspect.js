/* The describe tool for the board (PD-415): hover a square with a mouse, or switch Describe on and tap (a phone has no hover, and a tap there already means select or move).
   The box lives outside the drawer, so a redraw never closes it or moves the board. */
const st = {on: false, at: null, timer: 0, spot: null};
const spot = () => { const c = document.querySelector('#tabledrawer canvas[data-map]'), r = c && c.getBoundingClientRect(); return r && r.width ? [r.left, r.top] : null; };
export const describing = () => st.on;
export function setDescribing(v) { st.on = !!v; hide(); }
const box = () => { let b = document.getElementById('tileinfo'); if (!b) { b = document.createElement('div'); b.id = 'tileinfo'; b.setAttribute('role', 'status'); b.hidden = true; document.body.append(b); } return b; };
export function hide() { clearTimeout(st.timer); st.at = null; const b = document.getElementById('tileinfo'); if (b) b.hidden = true; }
function show(d, cx, cy) {
  const b = box(), h = document.createElement('b'); h.textContent = d.title; b.replaceChildren(h, ...d.lines.map(l => { const p = document.createElement('div'); p.textContent = l; return p; })); b.hidden = false;
  const w = b.offsetWidth, H = b.offsetHeight; b.style.left = Math.max(4, Math.min(innerWidth - w - 4, cx + 14)) + 'px'; b.style.top = (cy + 18 + H > innerHeight - 4 ? Math.max(4, cy - H - 14) : cy + 18) + 'px';
}
/** Wire a canvas. `at(e)` gives the square under the pointer, `describe(x, y, asked)` its words (or null; `asked` = a tap with Describe on, not a mouse passing over), `busy()` is true while painting or aiming. Returns tap(e): describes the square and says true when Describe is on. */
export function attachInspect(cv, {at, describe, busy = () => false, signal}) {   // signal: the board keeps its canvas and wires it anew at each redraw (PD-460)
  const put = (e, now) => {
    const c = at(e), id = c.x + ',' + c.y, {clientX, clientY} = e; if (busy()) return hide(); if (st.at === id && !now) return;
    if (!describe(c.x, c.y, now)) return hide(); clearTimeout(st.timer); st.at = id; st.spot = spot(); if (now) return show(describe(c.x, c.y, now), clientX, clientY);
    box().hidden = true; st.timer = setTimeout(() => { const d = st.at === id && describe(c.x, c.y, now); if (d) show(d, clientX, clientY); }, 350);   // a short rest on the square, so crossing the map does not flicker
  };
  cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.buttons) put(e, false); }, {signal});
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(); }, {signal});
  cv.addEventListener('pointerdown', hide, {capture: true, signal});
  return e => { if (!st.on || busy()) return false; put(e, true); return true; };   // for the board's own tap, so a pinch still pans and zooms while Describe is on
}
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', e => { if (!(e.target && e.target.closest && e.target.closest('canvas[data-map]'))) hide(); }, true);
  document.addEventListener('scroll', () => { const a = st.spot, b = st.at && a && spot(); if (!b || Math.hypot(a[0] - b[0], a[1] - b[1]) > 3) hide(); }, true);   // only when the board has moved: a redraw puts every scroller back where it was, and that is a scroll event too
}
