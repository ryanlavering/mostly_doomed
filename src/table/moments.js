/* MD-208 (owner, 2026-12-30): what somebody says stands in a bubble over them, and a coin is tossed over whoever buys, sells or finds money. On every device, from the public events alone:
   `say` = {x, y, t?} on an event (events.js): who stands there speaks; without `t`, nothing worth hearing: three dots. The coin is read from the words of the line. */
import { newsIn } from '../map/motion.js';

const MONEY = /\b\d[\d,]* ?(cp|sp|ep|gp|pp)\b/i;
/** The metal of the coin this event is worth: 'gp', 'sp', ... or ''. A gem "worth 50 gp" is no coin. */
export function coinOf(e) {
  if (!e || !e.a || e.a[0] !== 'c' || !['loot', 'check'].includes(e.k)) return ''; const w = String(e.w || '').replace(/“[^”]*”/g, ''), m = MONEY.exec(w);   // what somebody only talks about does not count
  return m && (/^(buys|sells|pays) /.test(w) || !/\bworth\b/i.test(w)) ? m[1].toLowerCase() : '';
}
/** What is new since the event `last` (null: this device has only just looked): {says: [{x, y, t}], coins: [{key, metal}]}. Two from one place or one purse: the latest. */
export function newMoments(events, last) {
  const at = events.findIndex(e => e.id === last), fresh = last === null || (at < 0 && last !== '') ? [] : events.slice(at + 1);
  return { says: [...new Map(fresh.filter(e => e.say).map(e => [e.say.x + ',' + e.say.y, { ...e.say, ...(e.a ? { to: e.a } : {}) }])).values()], coins: [...new Map(fresh.map(e => [e.a, { key: e.a, metal: coinOf(e) }]).filter(([, c]) => c.metal)).values()] };
}
/** How long a bubble stays: long enough to read. */
export const sayMs = s => Math.min(11000, 2600 + 55 * (s || '').length);

const kept = { room: null, last: null };
const layerNow = () => { const cv = document.querySelector('#tabledrawer canvas[data-map]'), l = cv && cv.offsetParent && cv.parentElement.querySelector('.hpops'); return l ? { l, w: +cv.dataset.w, h: +cv.dataset.h, view: cv.parentElement } : null; };
/** Every tick, on every device. */
export function showMoments(t, g) {
  const r = String((t.meta && t.meta.roomId) || ''), ev = g.events || []; if (kept.room !== r) { kept.room = r; kept.last = null; }
  const { says, coins } = newMoments(ev, kept.last); kept.last = ev.length ? ev[ev.length - 1].id : ''; if (!says.length && !coins.length) return;
  const map = g.map, later = (key, f) => setTimeout(() => { if (t.view().game.map === map || (t.view().game.map || {}).label === (map || {}).label) f(); }, key ? newsIn(t, g, key) : 0);
  requestAnimationFrame(() => requestAnimationFrame(() => { says.forEach(s => later(s.to, () => bubble(s))); coins.forEach(c => later(c.key, () => toss(c, t.view().game.pos[c.key]))); }));   // after the board has been redrawn
}
/** Kept inside what is seen of the map: moved sideways, or hung below when there is no room above. Measured while nothing moves: before it pops up at half its size, or after. */
function settle(d, b, s, L) {
  d.classList.remove('below'); b.style.left = b.style.marginTop = ''; d.style.top = s.y / L.h * 100 + '%';
  const v = L.view.getBoundingClientRect(), m = L.l.getBoundingClientRect(), lo = Math.max(v.left, m.left) + 4, hi = Math.min(v.right, m.right) - 4, top = Math.max(v.top, m.top) + 2, end = Math.min(v.bottom, m.bottom); let q = b.getBoundingClientRect();
  if (q.top < top) { d.classList.add('below'); d.style.top = (s.y + 1) / L.h * 100 + '%'; q = b.getBoundingClientRect(); if (q.bottom > end) b.style.marginTop = end - q.bottom - 2 + 'px'; }
  const dx = q.left < lo ? lo - q.left : q.right > hi ? hi - q.right : 0; if (dx) b.style.left = dx + 'px';
}
function bubble(s) {
  const L = layerNow(); if (!L) return; const spot = s.x + ',' + s.y; L.l.querySelectorAll('.npcsay').forEach(o => { if (o.dataset.spot === spot) o.remove(); });
  const d = document.createElement('div'), b = document.createElement('div'); d.className = 'npcsay' + (s.t ? '' : ' dots'); d.dataset.spot = spot; b.className = 'npcword'; b.textContent = s.t || '…'; d.append(b);
  d.style.left = (s.x + .5) / L.w * 100 + '%'; d.style.top = s.y / L.h * 100 + '%'; L.l.append(d);
  settle(d, b, s, L); d.classList.add('on'); for (const ms of [450, 1300]) setTimeout(() => { if (d.isConnected) settle(d, b, s, L); }, ms);   // again when the map has come to rest: a sheet that opens makes it smaller
  const ms = sayMs(s.t); setTimeout(() => d.classList.add('off'), ms - 300); setTimeout(() => d.remove(), ms);
}
const FACE = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="19" class="rim"/><circle cx="20" cy="20" r="15" class="in"/>', SKULL = FACE + '<path class="cut" d="M20 9c-6 0-9.500 4-9.500 9 0 3.500 1.700 5.500 3.500 6.700V29h12v-4.300c1.800-1.200 3.500-3.200 3.500-6.700 0-5-3.500-9-9.500-9z"/><circle cx="16" cy="19" r="2.400" class="in"/><circle cx="24" cy="19" r="2.400" class="in"/></svg>', STAR = FACE + '<path class="cut" d="M20 9l3.200 7.200 7.800.8-5.900 5.200 1.700 7.700L20 25.900l-6.800 4 1.700-7.700L9 17l7.800-.8z"/></svg>';
/** Over the purse when it is on the screen (it covers the map on a phone), else over the hero. */
function toss(c, p) {
  const purse = [...document.querySelectorAll('#tabledrawer [data-purse]')].find(x => x.offsetParent && x.dataset.purse === c.key), d = document.createElement('div'), L = purse ? null : p && layerNow(); if (!purse && !L) return;
  d.className = 'cointoss ' + c.metal; d.setAttribute('aria-hidden', 'true'); d.innerHTML = `<div class="coin3d"><i>${SKULL}</i><i>${STAR}</i></div>`;
  if (purse) { const r = purse.getBoundingClientRect(); d.classList.add('onpurse'); d.style.left = r.left + r.width / 2 + 'px'; d.style.top = Math.max(70, r.top) + 'px'; document.body.append(d); }
  else { const sz = p.sz || 1; d.style.left = (p.x + sz / 2) / L.w * 100 + '%'; d.style.top = (p.y + .35) / L.h * 100 + '%'; if (p.y < 2) d.classList.add('low'); d.style.setProperty('--tok', sz / L.w * 100 + 'cqw'); L.l.append(d); }
  setTimeout(() => d.remove(), 1700);
}
export const MOMENTS_CSS = `.npcsay{position:absolute;width:0;height:0;z-index:3;pointer-events:none}.npcsay.on{animation:npcsay .28s ease-out}.npcsay.off{opacity:0;transition:opacity .28s}.npcword{position:absolute;left:0;bottom:9px;transform:translateX(-50%);box-sizing:border-box;width:max-content;max-width:min(240px,calc(100cqw - 12px));padding:7px 11px;border-radius:14px;background:#fffdf5;color:#1c1a17;border:2px solid #1c1a17;font:600 14px/1.3 system-ui,sans-serif;text-align:center;overflow-wrap:anywhere;box-shadow:0 2px 8px #0008}
.npcsay::after{content:'';position:absolute;left:-7px;bottom:1px;border:7px solid transparent;border-bottom-width:0;border-top:9px solid #fffdf5;z-index:1}.npcsay.below .npcword{bottom:auto;top:9px}.npcsay.below::after{bottom:auto;top:1px;border:7px solid transparent;border-top-width:0;border-bottom:9px solid #fffdf5;}.npcsay.dots .npcword{font-size:22px;line-height:.8;padding:4px 14px 10px;letter-spacing:2px}
@keyframes npcsay{0%{opacity:0;transform:scale(.5)}60%{opacity:1;transform:scale(1.06)}100%{opacity:1;transform:none}}
.cointoss{--c:#f2c14e;--d:#9a6a12;position:absolute;z-index:4;pointer-events:none;width:clamp(24px,calc(var(--tok,40px)*.7),56px);aspect-ratio:1;margin-left:calc(clamp(24px,calc(var(--tok,40px)*.7),56px)/-2);perspective:300px;animation:cointoss 1.6s linear forwards}.cointoss.sp,.cointoss.pp{--c:#dfe4ea;--d:#6d7682}.cointoss.cp{--c:#d98a55;--d:#7a3f1b}.cointoss.onpurse{position:fixed;z-index:2147483000;--tok:60px}
.coin3d{position:absolute;inset:0;transform-style:preserve-3d;animation:coinspin 1.150s cubic-bezier(.3,.1,.6,1) forwards}.coin3d i{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}.coin3d i+i{transform:rotateX(180deg)}.coin3d svg{display:block;width:100%;height:100%}.coin3d .rim{fill:var(--c);stroke:var(--d);stroke-width:2}.coin3d .in{fill:var(--c);stroke:var(--d);stroke-width:1}.coin3d .cut{fill:var(--d)}
@keyframes cointoss{0%{opacity:0;transform:translateY(0) scale(.7);animation-timing-function:cubic-bezier(.2,.7,.5,1)}6%{opacity:1}36%{transform:translateY(-190%) scale(1.15);animation-timing-function:cubic-bezier(.5,0,.8,.4)}72%{opacity:1;transform:translateY(0) scale(1)}88%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(0)}}@keyframes coinspin{to{transform:rotateX(1440deg)}}
.cointoss.low{animation-name:cointosslow}@keyframes cointosslow{0%{opacity:0;transform:translateY(0) scale(.7);animation-timing-function:cubic-bezier(.2,.7,.5,1)}6%{opacity:1}36%{transform:translateY(-50%) scale(1.3);animation-timing-function:cubic-bezier(.5,0,.8,.4)}72%,88%{opacity:1;transform:translateY(0)}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.npcsay.on{animation:none}.cointoss,.cointoss.low{animation-name:momentstill}.coin3d{animation:none}}@keyframes momentstill{0%,80%{opacity:1}100%{opacity:0}}`;
