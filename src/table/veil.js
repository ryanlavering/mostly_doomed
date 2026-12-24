/* The curtain between two scenes when the party moves on by itself (owner, 2026-12-23: "clunky and jerky", MD-40): it closes over the table panel once everybody has walked out, and opens again when they stand in the next place.
   Under it the old map goes, the rest is taken and the new map is laid out. Only drawing: nothing waits for it but the start of the next scene. */
let v = null;
export const FADE_MS = 350, HOLD_MS = 900, LONGEST_MS = 8000;
const CSS = 'position:fixed;z-index:61;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:24px;box-sizing:border-box;text-align:center;background:var(--gt-bg,#15171c);color:var(--gt-fg,#eee);opacity:0;transition:opacity ' + FADE_MS + 'ms ease';
/** Close it. False when there is no panel to cover. */
export function closeVeil(text) {
  const d = document.getElementById('tabledrawer'); if (v || !d || !d.getClientRects().length) return !!v;
  const r = d.getBoundingClientRect(), el = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'), cs = getComputedStyle(d);
  el.className = 'sceneveil'; el.setAttribute('role', 'status'); el.style.cssText = CSS + `;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;background:${cs.backgroundColor};color:${cs.color}`;
  b.style.cssText = 'font-size:20px;line-height:1.3'; s.style.cssText = 'font-size:15px;opacity:.75;min-height:1.4em'; b.textContent = text; el.append(b, s); document.body.append(el);
  v = { el, b, s, at: Date.now(), named: 0, timer: setTimeout(openVeil, LONGEST_MS) }; void el.offsetWidth; el.style.opacity = '1'; return true;
}
export const veiled = () => !!v;
export function openVeil() { if (!v) return; const { el, timer } = v; v = null; clearTimeout(timer); el.style.opacity = '0'; el.style.pointerEvents = 'none'; setTimeout(() => el.remove(), FADE_MS + 50); }
/** Every tick: the next place has its name on the curtain as soon as it is known, and the curtain opens when the party stands there. */
export function tickVeil(g, was, rest = '', k = 1) {
  if (!v || !v.gone) return;
  const there = g.map && g.map.label && g.map.label !== was; if (there && !v.named) { v.named = Date.now(); v.b.textContent = g.map.label; v.s.textContent = rest; }
  if (v.named && g.enc && Object.keys(g.pos).some(x => x[0] === 'c') && Date.now() - v.named >= HOLD_MS * k) openVeil();
}
export const underVeil = () => { if (v) v.gone = true; };
