/* MD-59: giving the party an order: the ⚑ chip on the map, and what a tap on a foe, a square or a way out offers. Only on the device that runs the bots; the rules are orders.js's. */
import { gi } from '../art/icons.js';
import { listeners, mayTarget, orderWords, whoIsDeaf, guestMay } from './orders.js';
import { nearestWay } from './fleebot.js';
import { ranFrom } from './journey.js';
import { waysFrom, depthNow } from './journey.js';
import { isSolo } from './party.js';
import { nameOf } from './flight.js';
import { host } from './host.js';
import { loadLocal } from '../map/mappane.js';
import { kindAt } from '../map/grid.js';
import { usable } from './windows.js';
import { wayDir, DIR_WORDS } from '../map/entries.js';

const outside = g => !!(g.map.mood && g.map.mood.out), entries = t => usable(t.view().game, (loadLocal(t) || {}).entries), fight = g => g.enc.phase === 'combat';
/** Is there anybody to give an order to, and something to order? */
export const mayOrder = (g, isDM, me = '') => !!((isDM || guestMay(g, me)) && g.map && g.enc && !g.enc.defeat && !g.halt && ['combat', 'free'].includes(g.enc.phase) && !(g.flight && g.flight.st === 'gone') && listeners(g).length);
/** MD-129: is this a guest's device? Theirs is a call, which the table's device weighs. */
const visitor = (t, g) => { const v = t.view(); return guestMay(g, v.me) && v.me !== (g.dm || v.host); };
const heeding = (g, pd) => whoIsDeaf(g, k => pd && pd.heed ? pd.heed(k.slice(2)) : 1);
export function order(t, g, d) {
  const pd = host(), v = t.view();
  if (visitor(t, g)) return t.submit('g/order', { ...d, who: (v.members.find(x => x.me) || {}).name });
  return t.submit('g/order', { ...d, ...(['off', 'way', 'head', 'place'].includes(d.k) ? {} : { deaf: heeding(g, pd) }) });
}
/** Every tick on the table's device: a guest's call is weighed here. */
export function tickCalls(t, g) {
  for (const what of (g.orders && g.orders.weigh) || []) {
    const now = t.view().game, at = what === 'will' && now.orders && now.orders.will === 'flee' ? nearestWay(now, entries(t), outside(now), ranFrom(t)) : null;
    t.submit('g/order', { k: 'heard', what, deaf: heeding(now, host()), ...(at || {}) });
  }
}
const cap = s => s[0].toUpperCase() + s.slice(1), leave = d => d.length > 1 ? `Take the way ${DIR_WORDS[d]}` : `Leave to the ${DIR_WORDS[d]}`;
const spotOf = (t, g, dir) => { const e = entries(t).find(x => wayDir(g.map, x) === dir && kindAt(g.map, x.x, x.y) !== 'u'); return e ? { x: e.x, y: e.y } : {}; };
/** The ways out the party knows of; on a map from elsewhere (built or loaded by hand), the ones it has seen. */
const waysOut = (t, g) => { const l = waysFrom(t); return l.length ? l : [...new Set(entries(t).filter(e => kindAt(g.map, e.x, e.y) !== 'u').map(e => wayDir(g.map, e)))].map(dir => ({ dir, to: '' })); };
/** What can be ordered now: [{v, label, d, group}]. */
export function choicesNow(t, g) {
  const o = g.orders || {}, l = [], call = visitor(t, g);
  if (fight(g)) {
    const run = g.flight && g.flight.st === 'flee'; if (o.will !== 'stand' && !(run && g.flight.out.length)) l.push({ v: 'stand', label: 'Stand and fight', d: { k: 'stand' } });
    const at = !run && (call ? o.will !== 'flee' && {} : nearestWay(g, entries(t), outside(g), ranFrom(t))); if (at) l.push({ v: 'flee', label: 'Flee', d: { k: 'flee', ...at } });
    if (!run) for (const k of g.enc.order) if (o.foe !== k && mayTarget(g, k)) l.push({ v: k, label: nameOf(g, k), d: { k: 'foe', key: k }, group: 'Target' });
  } else if (call) l.push({ v: 'explore', label: 'Explore: tap a square on the map', d: null });   // no way out of the scene for a guest
  else if (isSolo(t, t.view())) {
    const at = depthNow(t); if (at && !at.top && o.head !== 'up') l.push({ v: 'head:up', label: 'Go to the surface', d: { k: 'head', to: 'up' } }); if (at && !at.end && o.head !== 'down') l.push({ v: 'head:down', label: g.allow && g.allow.depth === 'off' ? 'Go deep' : 'Go deep: more danger, better loot', d: { k: 'head', to: 'down' } });   // MD-138
    for (const w of waysOut(t, g)) if (!(o.go && o.go.dir === w.dir)) l.push({ v: 'way:' + w.dir, label: leave(w.dir) + (w.to ? ` (${w.to})` : ''), d: { k: 'way', dir: w.dir, ...spotOf(t, g, w.dir) }, group: 'Go on' });
  }
  return l;
}
/** The chip: made once, like the view chip, so that an open list lives through the bots' moves. */
export function orderChip($) {
  let t = null, now = []; const word = $('span', {}), sel = $('select', { 'aria-label': 'Orders for the party', onchange: () => { const v = sel.value, g = t.view().game; sel.value = ''; if (v === 'off') return order(t, g, { k: 'off' }); const c = choicesNow(t, g).find(x => x.v === v); if (c) order(t, g, c.d); } });
  const el = $('label', { class: 'hview hord', 'data-orderchip': '', title: 'What the party should do' }, $('span', { 'aria-hidden': 'true' }, gi('flag', 18)), word, sel);
  el.show = (t1, g) => {
    t = t1; now = choicesNow(t, g); const w = orderWords(g), sig = JSON.stringify([now.map(c => c.label), w, fight(g)]); if (sel.dataset.sig === sig) return; sel.dataset.sig = sig;
    if (word.textContent !== (w || 'Orders')) word.textContent = w || 'Orders'; el.classList.toggle('on', !!w);
    const opt = c => $('option', { value: c.v }, c.label), groups = [...new Set(now.map(c => c.group).filter(Boolean))];
    sel.replaceChildren($('option', { value: '' }, w || 'Orders for the party'), ...(w && !visitor(t, g) ? [$('option', { value: 'off' }, 'Take the order back')] : []), ...now.filter(c => !c.group).map(opt), ...groups.map(n => $('optgroup', { label: n }, ...now.filter(c => c.group === n).map(opt))), ...(fight(g) ? [] : [$('option', { disabled: '', value: '-' }, 'Explore: tap a spot on the map')])); sel.value = '';
  };
  return el;
}
/** MD-269: may the party be sent to a place on the world map from this device? Only where the table runs itself: elsewhere a person moves them. */
export const maySend = (t, g) => { const v = t.view(); return v.me === (g.dm || v.host) && mayOrder(g, true) && isSolo(t, v); };
/** The buttons for a tapped square between fights: [{label, d}]: explore there, and leave when a way out is beside it. */
export function spotOrders(t, g, c) {
  const l = [{ label: 'Explore here', d: { k: 'pin', x: c.x, y: c.y } }]; if (!isSolo(t, t.view())) return l;
  const m = g.map, near = entries(t).find(e => kindAt(m, e.x, e.y) !== 'u' && Math.max(Math.abs(e.x - c.x), Math.abs(e.y - c.y)) <= 1), edge = Math.min(c.x, c.y, m.w - 1 - c.x, m.h - 1 - c.y) <= 1 && outside(g) && kindAt(m, c.x, c.y) === 'o';
  const dir = near ? wayDir(m, near) : edge ? wayDir(m, c) : ''; if (dir && waysOut(t, g).some(w => w.dir === dir)) l.push({ label: cap(leave(dir)), d: { k: 'way', dir, x: near ? near.x : c.x, y: near ? near.y : c.y } }); return l;
}
