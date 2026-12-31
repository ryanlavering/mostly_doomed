/* MD-16: the Pretty Dice mat over the lower half of the table (docs/design/dice-mat.md). The mat is Pretty Dice's own throw page in a frame of the same web address;
   nothing of it is loaded until a throw is asked for. openMat() always answers, once: {faces} thrown, {code} roll it in code, or {back} taken back before anything was thrown.
   MD-158 (owner, 2026-12-28: "display the total in the roll area and give a few seconds ease-out"): the faces are answered as they land; the caller works the roll out and says the total with showTotal(), and the mat stays LINGER_MS to read it, or until a tap, before it fades or takes the next throw. */
import { diceWords } from './owndice.js';

export const READY_MS = 12000, LAND_MS = 15000, LINGER_MS = 3000, FADE_MS = 600, AGAIN_MOST = 4;
/** Where Pretty Dice may be: its newest release, else its main build, which had the throw page first. The tests serve a stand-in and say so. */
export const PLACES = ['/pretty_dice/', '/pretty_dice/main/'];
const places = () => typeof window !== 'undefined' && window.__mdDiceAt ? [String(window.__mdDiceAt)] : PLACES;
let there = null;
/** The first of those with a throw page, or null. Asked once a page; a no is asked again the next time. */
export function matAt() {
  const key = places().join(' ');
  if (!there || there.key !== key) {
    const mine = there = { key, p: (async () => { for (const at of places()) if (await fetch(at + 'src/throwpage.js', { method: 'HEAD', cache: 'no-store' }).then(r => r.ok, () => false)) return at; if (there === mine) there = null; return null; })() };
  }
  return there.p;
}
export const matThere = () => matAt().then(at => !!at);

const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) if (k === 'class') n.className = v; else n.setAttribute(k, v); n.append(...kids); return n; };
let ui = null, cur = null, chain = Promise.resolve(), seq = 0, hideT = 0, held = null, waiting = 0;

function build() {
  const back = el('button', { type: 'button', class: 'dm-back' }, '‹ Map'), title = el('b'), sub = el('span');
  const head = el('div', { class: 'dm-head' }, back, el('div', { class: 'dm-title' }, title, sub));
  const hold = el('div', { class: 'dm-hold' }), line = el('p', { class: 'dm-line', role: 'status' });
  const code = el('button', { type: 'button', class: 'dm-code' }, 'Roll for me'), go = el('button', { type: 'button', class: 'dm-throw primary' }, 'Throw');
  const panel = el('div', { class: 'dm-panel' }, hold, line, el('div', { class: 'dm-btns' }, code, go));
  const root = el('div', { id: 'dicemat', role: 'dialog', 'aria-label': 'Your dice' }, head, el('div', { class: 'dm-veil' }), panel);
  root.hidden = true; document.head.append(el('style', {}, CSS)); document.body.append(root);
  back.onclick = () => done({ back: true }); code.onclick = () => done({ code: true });
  root.addEventListener('click', () => { if (held && Date.now() - held.at > 400) held.end(); });   // read: a tap goes on
  go.onclick = () => { if (!cur || cur.phase !== 'laid') return; go.disabled = true; post({ pd: 'throw', id: cur.id }); rolling(); };
  return { root, back, title, sub, hold, line, code, go, frame: null, ready: false };
}
const post = m => { const f = ui && ui.frame; if (f && f.contentWindow) f.contentWindow.postMessage(m, location.origin); };
async function frame() {
  if (ui.frame) return; const c = cur, at = await matAt(); if (cur !== c || !ui || ui.frame) return;
  if (!at) { done({ code: true }); return; }
  ui.ready = false; ui.frame = el('iframe', { src: at + '?throw=1', title: 'Pretty Dice: your throw' }); ui.hold.append(ui.frame);
}
/* MD-249: out of sight the frame keeps its size, and would go on drawing: its next pictures wait until it is shown. Same address, so its window is ours to reach. */
const still = [];
function restful(w) { const real = w.requestAnimationFrame.bind(w); w.requestAnimationFrame = f => ui && ui.root.hidden ? (still.push([real, f]), -1) : real(f); }
const wake = () => { for (const [real, f] of still.splice(0)) real(f); };
function onMessage(e) {
  if (!ui || !ui.frame || e.source !== ui.frame.contentWindow || e.origin !== location.origin) return;
  const m = e.data; if (!m || typeof m !== 'object') return;
  if (m.pd === 'ready') { ui.ready = true; still.length = 0; restful(ui.frame.contentWindow); if (cur && cur.phase === 'wait') lay(); return; }
  if (!cur) return;
  if (m.pd === 'no' && (m.id === cur.id || m.id === null)) { done({ code: true }); return; }
  if (m.id !== cur.id) return;
  if (m.pd === 'thrown') rolling();
  else if (m.pd === 'again') {   // a die leans on another and is thrown once more: the wait begins anew, a few times at most
    if (cur.phase !== 'rolling' || (cur.again = (cur.again || 0) + 1) > AGAIN_MOST) return;
    landBy(); ui.line.textContent = 'A die was leaning: it is thrown again.';
  }
  else if (m.pd === 'landed') {
    const v = m.values, ok = Array.isArray(v) && v.length === cur.dice.length && v.every((f, i) => Number.isInteger(f) && f >= 1 && f <= cur.dice[i]);
    if (!ok) { done({ code: true }); return; }
    ui.line.textContent = `You threw ${v.join(', ')}.`; linger(cur.id); done({ faces: v });
  }
}
function lay() {
  cur.phase = 'laid'; clearTimeout(cur.timer); post({ pd: 'dice', id: cur.id, dice: cur.dice });
  ui.go.disabled = false; ui.line.textContent = cur.line || `Throw ${diceWords(cur.dice)}, or flick them.`;
}
function rolling() {
  if (!cur || cur.phase !== 'laid') return;
  cur.phase = 'rolling'; ui.go.disabled = true; ui.code.disabled = true; ui.back.hidden = true; ui.line.textContent = 'Rolling…';
  landBy();
}
function landBy() { const c = cur; clearTimeout(c.timer); c.timer = setTimeout(() => { if (cur === c) done({ code: true }); }, LAND_MS); }
/** The dice lie there to be read. The next throw waits for the end of it. */
function linger(id) {
  const h = held = { id, at: Date.now() }; h.over = new Promise(r => { h.end = () => { if (held !== h) return; held = null; clearTimeout(h.timer); fade(); r(); }; });
  h.timer = setTimeout(h.end, LINGER_MS); ui.go.disabled = false; ui.go.textContent = 'Go on';
}
/** What the dice of throw `id` came to, by the game's rules: Pretty Dice shows it large on the mat, and only there (owner, 2026-12-28). `sub`: how, as "12 + 5".
    `words`: what it meant, as a line of the log, under the mat: "Vex's greatsword hits Orc 1, rolled 17 to hit" (owner, 2026-12-28). May be said again when more is known. Nothing when it is no longer shown. */
export function showTotal(id, total, sub = '', words = '') {
  if (!held || held.id !== id || !ui) return; ui.line.textContent = `${words || `Rolled ${total}`}.`;
  if (held.said === total + '|' + sub) return; held.said = total + '|' + sub; post({ pd: 'total', id, total: String(total).slice(0, 16), sub: String(sub).slice(0, 60) });
}
function fade() {
  if (cur || waiting) return; const r = ui.root; r.classList.add('dm-out');
  clearTimeout(hideT); hideT = setTimeout(() => { if (!cur && ui) { r.hidden = true; r.classList.remove('dm-out'); } }, FADE_MS);
}
/** A page put away. */
function away() { if (document.visibilityState === 'hidden') { if (held) held.end(); done({ code: true }); } }
function done(result) {
  const c = cur; if (!c) return; cur = null;
  clearTimeout(c.timer); clearInterval(c.poll); if (!held) document.removeEventListener('visibilitychange', away);
  if (result.code && ui.frame && !ui.ready) { ui.frame.remove(); ui.frame = null; }   // never got ready: the next throw asks for it again
  if (!held) hideT = setTimeout(() => { if (!cur && ui) ui.root.hidden = true; }, 0);   // the next throw of the same action comes at once
  c.resolve(result.faces ? { ...result, id: c.id } : result);
}
function show(ask) {
  return new Promise(resolve => {
    if (ask.alive && !ask.alive()) { resolve({ code: true }); return; }
    if (document.visibilityState === 'hidden') { resolve({ code: true }); return; }
    if (!ui) { ui = build(); addEventListener('message', onMessage); }
    clearTimeout(hideT); ui.root.classList.remove('dm-out'); ui.go.textContent = 'Throw';
    cur = { id: 'md' + (++seq), dice: ask.dice, line: ask.line, phase: 'wait', resolve };
    ui.title.textContent = ask.title; ui.sub.textContent = ask.sub || ''; ui.line.textContent = 'Fetching your dice…';
    ui.back.hidden = !ask.back; ui.back.textContent = ask.backWord || '‹ Map'; ui.go.disabled = true; ui.code.disabled = false; ui.root.hidden = false; wake(); frame();
    document.addEventListener('visibilitychange', away);
    const c = cur; if (ask.alive) c.poll = setInterval(() => { if (cur === c && !ask.alive()) done({ code: true }); }, 250);
    if (ui.ready) lay(); else c.timer = setTimeout(() => { if (cur === c) done({ code: true }); }, READY_MS);
    ui.go.focus({ preventScroll: true });
  });
}
/** ask: {title, sub, line, dice: [sides], back: may it be taken back, alive(): is it still wanted}. One at a time. */
export function openMat(ask) {
  waiting++; const p = chain.then(() => { waiting--; return show(ask); }); chain = p.then(() => held && held.over, () => {}); return p;
}
/** The choice changed, or the table was left: what waits is rolled in code and the frame goes. */
export function dropMat() {
  if (!ui) return; if (held) held.end(); done({ code: true });
  if (ui.frame) { ui.frame.remove(); ui.frame = null; ui.ready = false; still.length = 0; } ui.root.hidden = true;
}

const CSS = `#dicemat{position:fixed;inset:0;z-index:78;display:flex;flex-direction:column;justify-content:space-between;pointer-events:none;color:#e8ecf4;font-size:15px}
/* MD-249: put away, the frame keeps its size: at no size at all (display:none) the camera of Pretty Dice came to no number, and every later throw was an empty mat. */
#dicemat[hidden]{display:flex!important;visibility:hidden}
#dicemat>*{pointer-events:auto}
#dicemat .dm-head{display:flex;gap:10px;align-items:center;padding:8px;background:#14171f;border-bottom:1px solid #2b303d}
#dicemat .dm-title{display:flex;flex-direction:column;min-width:0}#dicemat .dm-title b{font-size:17px}#dicemat .dm-title span{color:#9aa1b2;font-size:14px}
#dicemat .dm-veil{flex:1 1 auto;min-height:60px}
#dicemat .dm-panel{display:flex;flex-direction:column;background:#14171f;border-top:2px solid #e6b85c}
#dicemat .dm-hold{height:min(330px,46vh);background:#0e1015}#dicemat iframe{display:block;width:100%;height:100%;border:0}
#dicemat{transition:opacity .6s ease-out}#dicemat.dm-out{opacity:0;pointer-events:none}#dicemat.dm-out>*{pointer-events:none}@media (prefers-reduced-motion:reduce){#dicemat{transition:none}}
#dicemat .dm-line{margin:8px 12px;min-height:20px}
#dicemat .dm-btns button{white-space:nowrap}#dicemat .dm-btns{display:flex;gap:8px;padding:0 8px max(8px,env(safe-area-inset-bottom))}
#dicemat button{min-height:48px;font-size:16px;font-weight:600;padding:8px 14px;border-radius:10px}
#dicemat .dm-back{flex:none}#dicemat .dm-code{flex:1 1 0}#dicemat .dm-throw{flex:2 1 0}
#dicemat button:disabled{opacity:.45}
@media (min-width:760px){#dicemat{left:auto;right:12px;bottom:12px;top:12px;width:440px}#dicemat .dm-head,#dicemat .dm-panel{border:1px solid #3a4052;border-radius:12px;overflow:hidden}#dicemat .dm-veil{pointer-events:none}#dicemat .dm-hold{height:min(360px,56vh)}}`;
