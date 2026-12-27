/* MD-129 (docs/design/guests.md, section 2): the door. "Let guests in", on the table's device of its own game alone: an invite stays open, is made anew when it runs out, and whoever scans it is let in without a question.
   Not shared state. The switch is kept on this device; the code, the link and the secret are kept nowhere and never go into an op or the log. */

export const WARNING = 'Anyone with this code can walk in.';
const KEY = t => 'md.table.door.' + ((t.meta && t.meta.roomId) || 'x');
export const doorOn = t => { try { return localStorage.getItem(KEY(t)) === '1'; } catch { return false; } };

const fresh = room => ({ room, inv: null, at: 0, making: false, stale: false, session: 0, error: '', own: false });
let mem = fresh('');
const use = t => { const room = (t.meta && t.meta.roomId) || 'x'; if (mem.room !== room) { shut(); mem = fresh(room); } return mem; };
/** The code stops working: no new one is let in by it, and the lobby closes. */
function shut() { mem.session++; if (mem.inv) mem.inv.close(); mem.inv = null; mem.error = ''; }
export function setDoor(t, on) {
  use(t); try { on ? localStorage.setItem(KEY(t), '1') : localStorage.removeItem(KEY(t)); } catch {}
  shut(); if (on) open(t); t.emit('state');
}
async function open(t) {
  const m = use(t); if (m.making) return; m.making = true; m.stale = false;
  const session = m.session, old = m.inv;
  try {
    const inv = await t.createInvite({ onRequest: req => { if (mem === m && session === m.session && doorOn(t) && m.own) req.approve(); else req.deny(); } });
    if (mem !== m || session !== m.session) inv.close();
    else { if (old) old.close(); m.inv = inv; m.at = Date.now(); m.error = ''; }
  } catch (e) { console.warn('door', e); m.error = 'The code could not be made. It is tried again.'; m.at = Date.now(); }
  m.making = false; t.emit('state');
}
/** The network was away: the lobby may be gone with it, so a new code is made. */
if (typeof window !== 'undefined') window.addEventListener('online', () => { mem.stale = true; });
/** Every tick. `own`: this is the table's device of a game it runs itself. */
export function tickDoor(t, own) {
  const m = use(t); m.own = own;
  if (!own || !doorOn(t)) { if (m.inv) shut(); return; }
  const ttl = t.lobbyTtlMs, age = Date.now() - m.at;
  if (m.stale || (m.inv ? age >= ttl - Math.min(30000, ttl / 5) : age >= 3000)) open(t);
}

/* ---- on screen ---- */
const canvases = {};
let lib = null, loading = false;   // the library's QR needs a page as it loads: fetched when first wanted
/** The QR of the open invite; one canvas for each place, drawn again only when the code changes. */
function qr(t, place) {
  const inv = mem.inv; if (!inv) return null;
  if (!lib) { if (!loading) { loading = true; import('../../lib/game_table/src/qr.js').then(m => { lib = m; t.emit('state'); }, e => { loading = false; console.warn('qr', e); }); } return null; }
  const url = t.base ? `${t.base}#${inv.code}` : inv.code;   // the address may have been typed since the code was made
  let c = canvases[place];
  if (!c || c.dataset.url !== url) { c = canvases[place] = document.createElement('canvas'); lib.drawQR(c, url, 360); c.dataset.url = url; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'QR code to join this game'); c.style.cssText = 'display:block;width:100%;max-width:260px;height:auto;margin:6px auto;border-radius:8px'; }
  return c;
}
/** People sheet. `lan`: this page is on localhost and no address has been given, so other devices cannot reach the link. */
export function doorCard({ t, $, lan }) {
  use(t); const on = doorOn(t), code = on && qr(t, 'people');
  const box = $('input', Object.assign({ type: 'checkbox', 'aria-label': 'Let guests in', onchange: () => setDoor(t, box.checked) }, on ? { checked: '' } : {}));
  return $('div', { class: 'card', 'data-door': on ? 'on' : 'off' },
    $('label', { class: 'row', style: 'min-height:44px;font-size:16px' }, box, $('span', {}, 'Let guests in')),
    on ? $('p', { 'data-doorwarn': '', style: 'font-size:15px' }, WARNING) : null,
    on && lan ? $('p', { 'data-doorlan': '', role: 'status', style: 'font-size:14px' }, 'This page is on localhost, so other devices cannot open the link. Type your PC’s address under “Invite link address”.') : null,
    on ? code || $('p', { class: 'muted', role: 'status' }, mem.error || 'Making a code…') : null,
    on && code ? $('p', { style: 'text-align:center;font-size:15px' }, 'Scan to join, or send the link.') : null,
    on && code ? $('div', { class: 'row' }, copyButton($, code)) : null);
}
/** For a guest without a camera. Where the browser does not let a page copy, the link stands there to be copied by hand. */
function copyButton($, code) {
  const b = $('button', { type: 'button', class: 'small', 'data-doorcopy': '', onclick: async () => {
    try { await navigator.clipboard.writeText(code.dataset.url); b.textContent = 'Copied'; }
    catch { const box = $('input', { type: 'text', readonly: '', 'aria-label': 'Link to join this game', style: 'flex:1 1 100%;min-height:44px;font-size:16px' }); box.value = code.dataset.url; b.replaceWith(box); box.select(); }
  } }, 'Copy link'); return b;
}
let side = null;
/** Beside the map on a wide screen while the door is open; null when it is shut. */
export function doorSide(t) {
  const code = mem.room === ((t.meta && t.meta.roomId) || 'x') && mem.own && doorOn(t) && qr(t, 'side'); if (!code) return null;
  if (!side) { side = document.createElement('div'); side.className = 'hdoor'; side.dataset.doorside = ''; const b = document.createElement('b'); b.textContent = 'Scan to join'; const p = document.createElement('p'); p.textContent = WARNING; side.append(b, p); }
  if (side.children[1] !== code) { if (side.children.length > 2) side.children[1].replaceWith(code); else side.children[0].after(code); }
  return side;
}
