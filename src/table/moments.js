/* MD-208 (owner, 2026-12-30): what somebody says stands in a bubble over them, and a coin is tossed over whoever gets the money (MD-223): the hero who finds it or sells, the trader when a hero buys. On every device, from the public events alone:
   `say` = {x, y, t?, by?} on an event (events.js): who stands there speaks, `by` name; without `t`, nothing worth hearing: three dots. The coin is read from the words of the line. */
import { newsIn, after, lingers, setSpeaking } from '../map/motion.js';
import { picFor, drawPic } from '../map/tokenpic.js';
import { showSpot } from '../map/mappane.js';
import { waitK } from '../map/walk.js';
import { moneyOf } from './events.js';
import { quipOf } from './quips.js';

/** The metal of the coin this event is worth: 'gp', 'sp', ... or ''. */
export const coinOf = e => (moneyOf(e) || {}).coin || '';
/** What is new since the event `last` (null: this device has only just looked): {says: [{x, y, t}], coins: [{key, metal, at?: the trader's square, when they are paid}]}. Two for one purse: the latest. MD-222: money that comes with words to read waits for them, as `coin` of the words; a trader's does not. */
export function newMoments(events, last) {
  const at = events.findIndex(e => e.id === last), fresh = last === null || (at < 0 && last !== '') ? [] : events.slice(at + 1);
  const deal = e => /^(buys|sells|pays) /.test(e.w || ''), after = e => e.say && !deal(e) && coinOf(e);
  return { says: fresh.filter(e => e.say).map(e => ({ ...e.say, ...(e.a ? { to: e.a } : {}), ...(deal(e) ? { deal: true } : {}), ...(after(e) ? { coin: after(e) } : {}) })), coins: [...new Map(fresh.filter(e => !after(e)).map(e => { const at = e.say && /^(buys|pays) /.test(e.w || '') ? { x: e.say.x, y: e.say.y } : null; return [at ? `${at.x},${at.y}` : e.a, { key: e.a, metal: coinOf(e), ...(at ? { at } : {}) }]; }).filter(([, c]) => c.metal)).values()] };
}
/** What heroes say with the spells they have just cast (owner, 2027-01-01), for those on the map: soft, so the fight goes on meanwhile. `nameOf(key)` is who speaks. */
export function newQuips(events, last, pos, nameOf) {
  const at = events.findIndex(e => e.id === last), fresh = last === null || (at < 0 && last !== '') ? [] : events.slice(at + 1);
  return fresh.filter(e => e.k === 'spell' && String(e.a)[0] === 'c' && pos[e.a]).map(e => ({ x: pos[e.a].x, y: pos[e.a].y, by: nameOf(e.a), t: quipOf(e.w, e.id), to: e.a, soft: true, quip: true })).filter(s => s.t);
}
/** How long a bubble stays: a while to notice it, and so much for each letter (owner, 2026-12-30). MD-218: `k` = the game's speed (waitK): a quick game does not stand still for words. */
export const sayMs = (s, k = 1) => Math.max(600, Math.round((s ? 2600 + 55 * s.length : 1800) * k));

const kept = { room: null, last: null };
const layerNow = () => { const cv = document.querySelector('#tabledrawer canvas[data-map]'), l = cv && cv.offsetParent && cv.parentElement.querySelector('.hpops'); return l ? { l, w: +cv.dataset.w, h: +cv.dataset.h, view: cv.parentElement } : null; };
/** Every tick, on every device. */
export function showMoments(t, g) {
  const r = String((t.meta && t.meta.roomId) || ''), ev = g.events || []; if (kept.room !== r) { kept.room = r; kept.last = null; kept.map = ''; }
  kept.k = waitK(g); const place = (g.map || {}).label || ''; if (kept.map !== place) { kept.map = place; hush(); }   // elsewhere now
  const { says, coins } = newMoments(ev, kept.last); says.push(...newQuips(ev, kept.last, g.pos || {}, k => ((Object.values(g.cards || {}).find(c => 'c:' + c.card.cid === k) || { card: {} }).card.name || '').split(' ')[0])); kept.last = ev.length ? ev[ev.length - 1].id : ''; if (!says.length && !coins.length) return;
  says.forEach(s => { if (!s.quip) coming.push(s.to); }); const map = g.map, arrived = s => { if (s.quip) return; const i = coming.indexOf(s.to); if (i >= 0) coming.splice(i, 1); }, later = (key, f, first = () => {}) => after(key ? newsIn(t, g, key) : 0, () => { first(); if (t.view().game.map === map || (t.view().game.map || {}).label === (map || {}).label) f(); });
  requestAnimationFrame(() => requestAnimationFrame(() => { says.forEach(s => { const n = s.soft ? 0 : 1; due += n; later(s.to, () => (s.deal ? inTurn : now => now())(() => speak({ ...s, there: seenAt(t.view().game, s), ...(s.coin ? { toss: () => toss({ key: s.to, metal: s.coin }, t.view().game.pos[s.to]) } : {}) })), () => { due -= n; if (!s.deal) arrived(s); else setTimeout(() => arrived(s), Math.max(500, 1200 * (kept.k || 1))); }); }); coins.forEach(c => later(c.key, () => toss(c, c.at || t.view().game.pos[c.key]))); }));   // after the board has been redrawn
}
/** A deal: the coin first, then the trader's word, so that the one does not cover the other. */
const inTurn = f => { const place = kept.map; due++; setTimeout(() => { due--; if (kept.map === place) f(); }, Math.max(500, 1200 * (kept.k || 1))); };
/** The words stand above the speaker, or below when there is more room there, and stay inside what is seen of the map; the tail runs from them to the speaker (MD-212). In pixels from the middle of the speaker's square. */
function settle(d, L) {
  const b = d.querySelector('.npcword'), tail = d.querySelector('.npctail path'), v = L.view.getBoundingClientRect(), m = L.l.getBoundingClientRect(), o = d.getBoundingClientRect(), C = m.width / L.w; if (!C) return;
  const x0 = Math.max(v.left, m.left) + 4 - o.left, x1 = Math.min(v.right, m.right) - 4 - o.left, y0 = Math.max(v.top, m.top) + 4 - o.top, y1 = Math.min(v.bottom, m.bottom) - 4 - o.top, w = b.offsetWidth, h = b.offsetHeight, hold = (n, a, z) => Math.max(a, Math.min(n, z)), gap = C / 2 + 16;
  const under = -gap - h < y0 && y1 - gap > -gap - y0, x = hold(-w / 2, x0, x1 - w), y = hold(under ? gap : -gap - h, y0, y1 - h);
  b.style.left = x + 'px'; b.style.top = y + 'px'; d.style.setProperty('--sq', C + 'px');
  const tx = hold(0, x0, x1), ty = hold(under ? C * .42 : -C * .42, y0, y1), bx = hold(tx, x + 24, x + w - 24), by = under ? y + 3 : y + h - 3; d.classList.toggle('below', under);
  if (tail) tail.setAttribute('d', `M${bx - 10} ${by}L${tx} ${ty}L${bx + 10} ${by}`);
}
/** Is somebody to be seen at that square? Whoever was just freed has left the map already. */
const seenAt = (g, s) => Object.values(g.pos || {}).some(p => s.x >= p.x && s.x < p.x + (p.sz || 1) && s.y >= p.y && s.y < p.y + (p.sz || 1)) || [...(g.feats || []), ...(g.loot || [])].some(f => f.x === s.x && f.y === s.y) || lingers(s);
/* MD-210 (owner, 2026-12-30): one bubble at a time, and nothing goes on by itself until it has been read or tapped away: `talking` is asked by the one gate (decide.js waits).
   A deal's word takes the place of the last one from the same trader; everything else is heard in turn. */
const line = []; let now = null;
const MOST = 6;
const coming = [];   // whose words are on their way, held up or not
let due = 0;   // on its way: the walker is not there yet
/* MD-218, MD-219: a `soft` one (only what anybody sees there) holds nobody up while it is alone; with another behind it, both get their time, and play waits until the line is empty.
   What a hero says with a spell (`quip`) never holds anybody, whoever else is waiting to speak. */
export const talking = () => (!!now && !now.s.soft) || line.some(s => !s.quip) || due > 0;
setSpeaking(() => (!!now && !now.s.quip) || line.some(s => !s.quip) || due > 0);
/** MD-224 (owner, 2026-12-30): who has to stay where they are: whoever looks at something and has not heard yet what it is, and whoever the words on the map (now, or still to come) belong to, until they are gone. The others may walk. A Set of keys. */
export function readers(t) {
  const g = t.view().game, ev = g.events || [], here = kept.room === String((t.meta && t.meta.roomId) || '') && kept.last !== null, at = here ? ev.findIndex(e => e.id === kept.last) : -1;
  return new Set([...(g.feats || []).map(f => f.ask && f.ask.key), now && !now.s.quip && now.s.to, ...line.filter(s => !s.quip).map(s => s.to), ...coming, ...(at < 0 && !(here && kept.last === '') ? [] : ev.slice(at + 1).filter(e => e.say).map(e => e.a))].filter(Boolean));
}
const hush = () => { line.length = 0; if (now) now.end(true); };
function speak(s) {
  if (s.deal) { for (let i = line.length; i--;) if (line[i].x === s.x && line[i].y === s.y) line.splice(i, 1); if (now && now.s.x === s.x && now.s.y === s.y) { line.unshift(s); now.end(); return; } }
  if (s.quip) for (let i = line.length; i--;) if (line[i].quip) line.splice(i, 1);   // the latest one only: by then the fight is further on
  line.push(s); if (!s.quip && now && now.s.quip) { now.end(); return; }   // news goes before a phrase
  if (line.length > MOST) line.shift(); if (!now) next();
}
/** MD-222 (owner, 2026-12-30): the words are gone, a beat, then the coin is tossed; play and the next words wait until it is down. */
function pay(s) {
  const k = kept.k || 1, me = now = { s: { ...s, soft: false }, end: () => { if (now !== me) return; now = null; clearTimeout(a); clearTimeout(b); next(); } }, beat = Math.max(250, 450 * k);
  const a = setTimeout(s.toss, beat), b = setTimeout(me.end, beat + Math.max(500, 1200 * k));
}
function next() { while (!now && line.length) bubble(line.shift()); }
/** MD-230: who speaks and is not to be seen any more: a face in the ring, a letter while there is none to draw. */
function drawnFace(ring, by) {
  const em = picFor('n:', by, '', '', () => { if (ring.isConnected) drawnFace(ring, by); }); if (!em) { ring.textContent = (by || '?')[0]; return; }
  const c = document.createElement('canvas'); c.width = c.height = 96; drawPic(c.getContext('2d'), em, 48, 48, 104); ring.replaceChildren(c); ring.dataset.face = em;
}
function bubble(s) {
  const L = layerNow(); if (!L) { if (s.toss) s.toss(); return; }   // the map is not to be seen: no bubble, and nothing waits for it
  const d = document.createElement('div'), b = document.createElement('div'), ring = document.createElement('i'), me = now = { s, end: null }; let left = 0, again = 0;
  d.className = 'npcsay' + (s.t ? '' : ' dots') + (s.on ? ' written ' + s.on : ''); d.dataset.spot = s.x + ',' + s.y; b.className = 'npcword'; b.lang = 'en'; ring.className = 'npcring'; if (!s.there && !s.on) { ring.classList.add('who'); drawnFace(ring, s.by || ''); }
  if (s.by) { const n = document.createElement('b'); n.textContent = s.by; b.append(n); } { const w = document.createElement('span'); w.textContent = s.t || '…'; b.append(w); }
  if (s.on) b.append(document.createElement('i'), document.createElement('i')); else d.innerHTML = '<svg class="npctail" width="1" height="1"><path/></svg>';   // MD-214: nobody speaks, so no tail: the ring shows what it stands on. The two <i>: the rods of a scroll
  d.prepend(ring, b);
  me.end = gone => { if (now !== me) return; now = null; clearTimeout(left); clearInterval(again); d.remove(); if (s.toss && !gone) pay(s); else next(); };
  b.addEventListener('click', e => { e.stopPropagation(); me.end(); });
  d.style.left = (s.x + .5) / L.w * 100 + '%'; d.style.top = (s.y + .5) / L.h * 100 + '%'; L.l.append(d); if (!s.quip) showSpot(s.x, s.y);
  settle(d, L); d.classList.add('on'); again = setInterval(() => { if (d.isConnected) settle(d, L); }, 450);   // the map may move or be zoomed under it
  left = setTimeout(() => me.end(), sayMs(s.t, kept.k) * (s.quip ? .6 : 1));
}
const FACE = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="19" class="rim"/><circle cx="20" cy="20" r="15" class="in"/>', SKULL = FACE + '<path class="cut" d="M20 9c-6 0-9.500 4-9.500 9 0 3.500 1.700 5.500 3.500 6.700V29h12v-4.300c1.800-1.200 3.500-3.200 3.500-6.700 0-5-3.500-9-9.500-9z"/><circle cx="16" cy="19" r="2.400" class="in"/><circle cx="24" cy="19" r="2.400" class="in"/></svg>', STAR = FACE + '<path class="cut" d="M20 9l3.200 7.200 7.800.8-5.900 5.200 1.700 7.700L20 25.900l-6.800 4 1.700-7.700L9 17l7.800-.8z"/></svg>';
/** Over the purse, or the trader's name when they are paid, if the shop is open (it covers the map on a phone); else over whoever gets it on the map. */
function toss(c, p) {
  const purse = [...document.querySelectorAll(`#tabledrawer [data-${c.at ? 'till' : 'purse'}]`)].find(x => x.offsetParent && (c.at ? x.dataset.till === `${c.at.x},${c.at.y}` : x.dataset.purse === c.key)), d = document.createElement('div'), L = purse ? null : p && layerNow(); if (!purse && !L) return;
  d.className = 'cointoss ' + c.metal; d.setAttribute('aria-hidden', 'true'); d.innerHTML = `<div class="coin3d"><i>${SKULL}</i><i>${STAR}</i></div>`;
  if (purse) { const r = purse.getBoundingClientRect(); d.classList.add('onpurse'); d.style.left = r.left + r.width / 2 + 'px'; d.style.top = Math.max(70, r.top) + 'px'; document.body.append(d); }
  else { const sz = p.sz || 1; d.style.left = (p.x + sz / 2) / L.w * 100 + '%'; d.style.top = (p.y + .35) / L.h * 100 + '%'; if (p.y < 2) d.classList.add('low'); d.style.setProperty('--tok', sz / L.w * 100 + 'cqw'); L.l.append(d); }
  setTimeout(() => d.remove(), 1700);
}
export const MOMENTS_CSS = `.npcsay{position:absolute;width:0;height:0;z-index:3;pointer-events:none}.npcsay.on .npcword,.npcsay.on .npctail{animation:npcsay .28s ease-out}.npcword::after{content:' ×';opacity:.55}.dots .npcword::after{content:none}.npcword{pointer-events:auto;cursor:pointer;position:absolute;box-sizing:border-box;width:max-content;max-width:min(240px,calc(100cqw - 12px));padding:11px 12px;border-radius:14px;background:#fffdf5;color:#1c1a17;border:2px solid #1c1a17;font:600 14px/1.3 system-ui,sans-serif;text-align:center;overflow-wrap:anywhere;box-shadow:0 2px 8px #0008}
.npcword b{display:block;font-weight:800;color:#8a4b08}.npctail{position:absolute;left:0;top:0;overflow:visible}.npctail path{fill:#fffdf5;stroke:#1c1a17;stroke-width:2;stroke-linejoin:round}.npcring{position:absolute;box-sizing:border-box;width:var(--sq,40px);height:var(--sq,40px);left:calc(var(--sq,40px)/-2);top:calc(var(--sq,40px)/-2);border:3px solid #fffdf5;border-radius:50%;box-shadow:0 0 0 2px #1c1a17}.npcring canvas{width:100%;height:100%}.npcring.who{display:flex;align-items:center;justify-content:center;background:#9ad1ff;color:#10202e;font:800 calc(var(--sq,40px)*.5)/1 system-ui,sans-serif}.dots .npcword span{display:block;font-size:22px;line-height:.8;padding:0 8px 6px;letter-spacing:2px}
.written .npcword{font-family:Georgia,'Times New Roman',serif;font-weight:500;padding:16px 22px}.written .npcword b{font-weight:700}.written .npcword i{display:none}.written .npcword::after{content:'×';position:absolute;right:7px;top:1px;font:700 16px/1.2 system-ui,sans-serif}
.plaque .npcword{color:#fbeecb;border:2px solid #2a1a0a;border-radius:4px;background:radial-gradient(circle at 9px 9px,#e9c987 2.5px,#0000 3px),radial-gradient(circle at 9px calc(100% - 9px),#e9c987 2.5px,#0000 3px),radial-gradient(circle at calc(100% - 9px) calc(100% - 9px),#e9c987 2.5px,#0000 3px),linear-gradient(160deg,#6d4c24,#4a3115 55%,#5d3f1c);box-shadow:inset 0 0 0 2px #b98d4a,0 3px 9px #000a}.plaque .npcword b{color:#ffd98a}
.book .npcword{width:min(340px,calc(100cqw - 12px),calc(100vw - 24px));max-width:none;min-height:96px;padding:18px 12px 14px;columns:2;column-gap:32px;text-align:left;hyphens:auto;-webkit-hyphens:auto;color:#2b2013;border:4px solid #6b2a1f;border-radius:6px;background:linear-gradient(90deg,#f7edd2 0 43%,#cdb88b 50%,#f7edd2 57%)}.book .npcword b{color:#6b2a1f;font-style:italic;text-align:center;margin-bottom:4px;break-inside:avoid}
.scroll .npcword{color:#2b2013;border:0;border-radius:0;padding:22px 20px;background:linear-gradient(90deg,#dcc48e,#f3e4bd 12% 88%,#dcc48e)}.scroll .npcword b{color:#7a3b12}.scroll .npcword i{display:block;position:absolute;left:-3px;right:-3px;height:11px;border-radius:6px;background:linear-gradient(#a9793f,#e0b878 40%,#7d5426);box-shadow:0 1px 3px #0008}.scroll .npcword i{top:0}.scroll .npcword i+i{top:auto;bottom:0}.scroll .npcword::after{top:11px}
.npcsay.on.plaque .npcword{animation:plaquein .3s ease-out}.npcsay.on.book .npcword{animation:bookin .35s ease-out}.npcsay.on.scroll .npcword{animation:scrollin .4s ease-out}@keyframes plaquein{0%{opacity:0;transform:translateY(-14px)}70%{opacity:1;transform:translateY(2px)}100%{transform:none}}@keyframes bookin{0%{opacity:0;transform:scaleX(.1)}100%{opacity:1;transform:none}}@keyframes scrollin{0%{opacity:0;clip-path:inset(46% -4px)}30%{opacity:1}100%{clip-path:inset(0 -4px)}}
@keyframes npcsay{0%{opacity:0;transform:scale(.5)}60%{opacity:1;transform:scale(1.06)}100%{opacity:1;transform:none}}
.cointoss{--c:#f2c14e;--d:#9a6a12;position:absolute;z-index:4;pointer-events:none;width:clamp(24px,calc(var(--tok,40px)*.7),56px);aspect-ratio:1;margin-left:calc(clamp(24px,calc(var(--tok,40px)*.7),56px)/-2);perspective:300px;animation:cointoss 1.6s linear forwards}.cointoss.sp,.cointoss.pp{--c:#dfe4ea;--d:#6d7682}.cointoss.cp{--c:#d98a55;--d:#7a3f1b}.cointoss.onpurse{position:fixed;z-index:2147483000;--tok:60px}
.coin3d{position:absolute;inset:0;transform-style:preserve-3d;animation:coinspin 1.150s cubic-bezier(.3,.1,.6,1) forwards}.coin3d i{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}.coin3d i+i{transform:rotateX(180deg)}.coin3d svg{display:block;width:100%;height:100%}.coin3d .rim{fill:var(--c);stroke:var(--d);stroke-width:2}.coin3d .in{fill:var(--c);stroke:var(--d);stroke-width:1}.coin3d .cut{fill:var(--d)}
@keyframes cointoss{0%{opacity:0;transform:translateY(0) scale(.7);animation-timing-function:cubic-bezier(.2,.7,.5,1)}6%{opacity:1}36%{transform:translateY(-190%) scale(1.15);animation-timing-function:cubic-bezier(.5,0,.8,.4)}72%{opacity:1;transform:translateY(0) scale(1)}88%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(0)}}@keyframes coinspin{to{transform:rotateX(1440deg)}}
.cointoss.low{animation-name:cointosslow}@keyframes cointosslow{0%{opacity:0;transform:translateY(0) scale(.7);animation-timing-function:cubic-bezier(.2,.7,.5,1)}6%{opacity:1}36%{transform:translateY(-50%) scale(1.3);animation-timing-function:cubic-bezier(.5,0,.8,.4)}72%,88%{opacity:1;transform:translateY(0)}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.npcsay.on .npcword,.npcsay.on.written .npcword,.npcsay.on .npctail{animation:none}.cointoss,.cointoss.low{animation-name:momentstill}.coin3d{animation:none}}@keyframes momentstill{0%,80%{opacity:1}100%{opacity:0}}`;
