/* MD-169 (owner, 2026-12-29): in Full auto whoever watches is asked at a major moment: stand or flee, when the party is tied (flightpane.js, MD-211), a dead hero and a point left (decide.js). Ten seconds, as on the card of "Get doomed already!" (game/doom.js), then the game moves on by itself.
   Pause stops the clock until Go on or an answer. It stands still too while the game is paused or nobody can see the page. On by default; switched off, Full auto asks nothing. All of it is this device's business. */
export const WAIT = 10;
const KEY = 'md.table.tiebreak';
export const tieOn = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
export const setTie = on => { try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, '0'); } catch {} };

let mem = { id: '', left: WAIT, at: 0, held: false };
const mine = id => mem.id === id ? mem : { left: WAIT, held: false }, words = id => { const m = mine(id); return m.held ? 'Paused. ' : `Moving on in ${Math.ceil(m.left)}: `; }, width = id => { const m = mine(id); return `${m.held ? 0 : 100 * (1 - m.left / WAIT)}%`; };
/** The text and the bar alone: a card drawn anew every second would lose a slow tap. */
function show(id) {
  if (typeof document === 'undefined') return;
  for (const n of document.querySelectorAll('#tabledrawer [data-tie]')) if (n.dataset.tie === id) n.textContent = words(id); for (const n of document.querySelectorAll('#tabledrawer [data-tiebar]')) if (n.dataset.tiebar === id) n.style.width = width(id);
}
/** Every tick while the question `id` is open; `still`: the game is paused. True once the time is up. */
export function tieClock(id, still = false, now = Date.now()) {
  if (mem.id !== id) mem = { id, left: WAIT, at: now, held: false };
  const gone = Math.max(0, Math.min(1, (now - mem.at) / 1000)); mem.at = now;
  if (!still && !mem.held && !(typeof document !== 'undefined' && document.hidden)) mem.left = Math.max(0, mem.left - gone);
  show(id); return mem.left <= 0;
}
/** "Moving on in 7: they stand." `what` = what happens by itself. */
export const tieLine = ($, id, what) => $('div', { class: 'st' }, $('span', { 'data-tie': id }, words(id)), what);
/** The answers, [[label, run, by itself]], and Pause. The one that comes by itself carries the clock. */
export const tieRow = ($, t, id, answers) => $('div', { class: 'row tierow' }, ...answers.map(([label, run, auto]) => $('button', { type: 'button', class: auto ? 'primary' : '', onclick: run }, auto ? $('i', { class: 'tiebar', 'data-tiebar': id, 'aria-hidden': 'true', style: `width:${width(id)}` }) : null, $('b', {}, label))),
  $('button', { type: 'button', 'data-tiepause': '', onclick: () => { if (mem.id !== id) mem = { id, left: WAIT, at: Date.now(), held: false }; mem.held = !mem.held; mem.at = Date.now(); t.emit('state'); } }, mine(id).held ? 'Go on' : 'Pause'));
/** Settings, beside DM decisions, in Full auto. */
export const tieBox = ({ t, $ }) => $('label', { class: 'row', 'data-tiebox': '' }, $('input', Object.assign({ type: 'checkbox', onchange: ev => { setTie(ev.target.checked); t.emit('state'); } }, tieOn() ? { checked: '' } : {})), $('span', {}, `Ask me at major moments (${WAIT} seconds, then it moves on)`));
export const TIE_CSS = `
#tabledrawer .tierow button{position:relative;overflow:hidden;min-height:44px}#tabledrawer .tierow b{position:relative;font-weight:inherit}
#tabledrawer .tiebar{position:absolute;left:0;top:0;bottom:0;background:#0000002e;transition:width .5s linear}
@media (prefers-reduced-motion:reduce){#tabledrawer .tiebar{transition:none}}`;
