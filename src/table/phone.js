/* MD-19: two players on one phone (docs/design/one-phone-two-players.md): when it is passed on, and what goes with the view. Device glue; whose is whose: owners.js, who holds it: hand.js.
   The cover is kept in sessionStorage, so a reload comes back covered. */
import { entriesOf, nextHolder, keyOf } from './owners.js';
import { handCid, handPair, setHandCid, asHand } from './hand.js';
import { showPass, hideCover, coverUp } from './passcover.js';
import { waitingFor } from './now.js';
import { voteKey } from './vote.js';
import { voteOpen, voters } from './flight.js';
import { activeKey } from './encounter.js';
import { playsItself } from './decide.js';
import { homeSheets } from './sheets.js';
import { row } from './partyrow.js';
import { forgetNow } from './nowpane.js';
import { forgetLook } from '../map/mappane.js';
import { host } from './host.js';

const PEND = 'md.table.covered', ONE = 'md.table.oneperson';
const roomOf = t => String((t.meta && t.meta.roomId) || '');
const read = () => { try { return JSON.parse(sessionStorage.getItem(PEND)); } catch { return null; } };
let pend = read(), declined = null, going = false;
const keep = v => { pend = v; try { if (v) sessionStorage.setItem(PEND, JSON.stringify(v)); else sessionStorage.removeItem(PEND); } catch { /* private mode */ } };
export const onePerson = () => { try { return localStorage.getItem(ONE) === '1'; } catch { return false; } };
export const setOnePerson = on => { try { localStorage.setItem(ONE, on ? '1' : '0'); } catch { /* private mode */ } };

/** The member's characters that are here; [] for the DM, whose screen is the table's. */
export const onPhone = (g, me, isDM) => isDM ? [] : entriesOf(g, me).filter(([, e]) => !e.away).map(([, e]) => e);
export const several = (g, me, isDM) => onPhone(g, me, isDM).length > 1;
const fighting = g => !!(g.enc && (g.enc.phase === 'combat' || g.enc.phase === 'rolling') && !g.enc.defeat);
const nameOf = (g, me, cid) => (entriesOf(g, me).map(([, e]) => e).find(e => e.card.cid === cid) || { card: {} }).card.name || 'the next player';

/** What the screen would ask of this one: {asks, turn}. */
function waits(g, me, ctx, cid) {
  const key = 'c:' + cid;
  let asks = asHand(cid, () => waitingFor(g, me).you.reduce((n, w) => n + (w.kind === 'request' ? 0 : w.n), 0));
  if (g.vote && g.vote.open) { const k = voteKey(g, ctx, me, cid); if (k && !g.vote.votes[k]) asks++; }
  if (voteOpen(g) && g.flight.at && voters(g).includes(key) && !g.flight.votes[key]) asks++;
  asks += (g.conc || []).filter(c => c.ok === undefined && c.key === key).length;
  const turn = !!(g.enc && g.enc.phase === 'combat' && !g.enc.defeat && !voteOpen(g) && activeKey(g) === key);
  return { cid, asks, turn };
}

/** Nothing of the last view stays behind: its sheets, what was half typed, notes and pop-ups. */
function forget() {
  const doc = document;
  if (doc.activeElement && doc.activeElement.blur) doc.activeElement.blur();
  for (const e of doc.querySelectorAll('#tabledrawer textarea, #tabledrawer input[type=text], #tabledrawer input[type=number], #tabledrawer input:not([type])')) e.value = e.defaultValue;
  const panel = doc.getElementById('charpanel'), back = doc.getElementById('charback'); if (panel && !panel.hidden && back) back.click();
  for (const id of ['playroll', 'undotoast']) { const e = doc.getElementById(id); if (e) e.hidden = true; }
  row.sel = ''; forgetNow(); forgetLook(); homeSheets();
}
/** Give the view to `cid`, and uncover once the screen shows it. */
function take(t, cid) {
  forget(); setHandCid(cid); declined = null;
  try { const h = host(); if (h && h.playAs) h.playAs(cid); } catch {}
  t.emit('state');
  if (!coverUp()) { keep(null); return; }
  going = true; const from = Date.now();
  const done = () => { const s = document.querySelector('#tabledrawer [data-whose]'); if (Date.now() - from < 2500 && s && s.dataset.whose !== cid) return setTimeout(done, 40); going = false; keep(null); hideCover(); };
  setTimeout(done, 120);
}
function raise(t) {
  const p = pend; if (!p || going) return;
  showPass({ to: p.toName, from: p.fromName, onGo: () => take(t, p.to), onStay: () => { declined = p.to; keep(null); hideCover(); } });
}
function ask(t, g, me, to, from) {
  if (pend && pend.to === to && coverUp()) return;
  keep({ room: roomOf(t), to, toName: nameOf(g, me, to), fromName: from ? nameOf(g, me, from) : '' }); raise(t); queueMicrotask(forget);   // covered first, at once
}
/** Before the screen is drawn: a page loaded again while covered stays covered, and when the one in hand has gone out of the party the next one's view is covered before it is drawn. */
export function ensureCover(t, g, me, isDM) {
  const held = handCid(), here = onPhone(g, me, isDM);
  if (!pend && !onePerson() && held && here.length && !here.some(e => e.card.cid === held)) return ask(t, g, me, handPair(g, me)[1].card.cid, '');
  if (pend && pend.room === roomOf(t) && !coverUp()) raise(t);
}
/** A tap on one of one's own party tiles, outside a fight: the phone goes to them. True when the tap was that. */
export function takeTile(t, g, me, isDM, key) {
  const c = onPhone(g, me, isDM).find(e => keyOf(e) === key);
  if (!c || c.bot || fighting(g) || !several(g, me, isDM)) return false;
  const now = handPair(g, me)[1]; if (now === c) return false;
  if (onePerson()) take(t, c.card.cid); else { declined = null; ask(t, g, me, c.card.cid, now.card.cid); }
  return true;
}
/** Every tick: does the phone have to go to somebody else? */
export function tickPhone(t, g, me, isDM) {
  if (going) return;
  if (isDM) { if (pend) { keep(null); hideCover(); } return; }
  const here = onPhone(g, me, isDM), now = handPair(g, me);
  if (!now || !here.length) return;
  if (pend && (pend.room !== roomOf(t) || !here.some(e => e.card.cid === pend.to))) { keep(null); hideCover(); }
  ensureCover(t, g, me, isDM);
  const held = handCid(), shown = now[1].card.cid;
  if (held !== shown) {
    // the one who had it is out of the party (or nobody has had it yet): what is left is another's, so it is covered first
    if (!held || onePerson()) { if (held) take(t, shown); else setHandCid(shown); return; }
    if (!here.some(e => e.card.cid === held)) return;   // covered above
  }
  if (pend || here.length < 2 || g.halt || playsItself(t)) return;
  const v = t.view(), ctx = { isActive: u => (v.members || []).some(m => m.uid === u) };
  const list = here.filter(e => !e.bot && ((g.dying || {})[keyOf(e)] || {}).st !== 'dead').map(e => waits(g, me, ctx, e.card.cid));
  const to = nextHolder(list, shown);
  if (!to) { declined = null; return; }
  if (to === declined) return;
  if (onePerson()) take(t, to); else ask(t, g, me, to, shown);
}
