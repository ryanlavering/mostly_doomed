/* PD-461: watching and taking over (docs/design/table-panel-mobile.md, sections 1 and 3): the one-tap button in the top line, and the log folded to one line. No game logic: takeOverOf and g/autoplay do it. */
import { activeKey, isOut } from './encounter.js';
import { takeOverOf } from './partyrow.js';
import { nameOf } from './now.js';
import { handEntry } from './hand.js';
import { guestEntry } from './owners.js';
import { standUp } from './guestpane.js';

/** Whom the top-line button is about, or null. A player: their own character. The DM: the friend held on this device while a foe is up, else the friend up now, else the next one in the order. */
export function takerOf(g, me, isDM) {
  const e = g.enc; if (!e || e.defeat) return null;
  if (!isDM) { const c = handEntry(g, me); return c && !c.away && c.card.cid ? { key: 'c:' + c.card.cid, cid: c.card.cid, bot: !!c.bot } : null; }
  const order = e.phase === 'combat' ? [...e.order.slice(e.turn), ...e.order.slice(0, e.turn)] : Object.values(g.cards).map(c => 'c:' + c.card.cid);
  const can = [...new Set(order)].filter(k => takeOverOf(g, isDM, k) && !isOut(g, k));
  const held = can.filter(k => takeOverOf(g, isDM, k).on), up = e.phase === 'combat' ? activeKey(g) : '';
  const key = can.includes(up) ? up : held.length === 1 ? held[0] : can[0];
  return key ? { key, cid: key.slice(2), bot: !takeOverOf(g, isDM, key).on } : null;
}
export function takeButton({ t, g, me, isDM, $ }) {
  const k = takerOf(g, me, isDM); if (!k) return null;
  const label = k.bot ? 'Take over' : 'Give back', name = nameOf(g, k.key);
  return $('button', { type: 'button', class: 'take', 'data-take': k.key, 'aria-label': `${label} ${name}`, title: k.bot ? 'You play this character from their next step' : 'A bot plays this character again', onclick: () => (guestEntry(g, me) ? standUp(t) : t.submit('g/autoplay', { cid: k.cid, on: !k.bot })) },   // MD-129: a guest's hero goes back to the table
    label, $('small', { 'aria-hidden': 'true' }, name.split(' ')[0]));
}

const KEY = 'md.table.logfold';
export const folded = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
export const setFolded = on => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {} };
/** A folded log gives its room to the map for the whole fight. MD-177 (owner, 2026-12-29: the map jumped down a tile and slid back at every change of turn): it used to come back for each turn of one's own and each question, and the map changed size with it. The buttons lie over the foot of the map instead. */
export const foldable = ({ now }) => folded() && now.stage === 'combat';
/** A swipe down on the log folds it, a swipe up brings it back. A swipe is not a tap on the line under the finger. */
export function foldBox(box, redraw) {
  let from = null, swiped = 0;
  box.addEventListener('pointerdown', e => { from = e.clientY; });
  box.addEventListener('pointercancel', () => { from = null; });
  window.addEventListener('pointerup', e => { if (from === null) return; const d = e.clientY - from; from = null; if (Math.abs(d) < 30) return; swiped = Date.now(); if (folded() === d > 0) return; setFolded(d > 0); redraw(); });
  box.addEventListener('click', e => { if (Date.now() - swiped < 400) { e.preventDefault(); e.stopPropagation(); } }, true);
}
