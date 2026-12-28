/* PD-361: the DM's "Offer a rest" control, the table's status card, and the device-side tick for characters held without a person. Design: src/table/rest.js. */
import { undoPoint } from './undo.js';   // PD-464
import { isMine } from './owners.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { hdRng } from './hdrng.js';
import { openCare, careRows, care } from './care.js';
export { hdRng };

const rulesOf = t => rulesetOfTable(t.view && t.view().game).rest;   // MD-15

/** Take a rest on this device's own character, after the reducer accepted the answer (so a second tap or a stale prompt applies nothing). */
export function takeRest(t, pd, rid, cid, kind, bot = false) {
  if (!t.submit('g/restans', { id: rid, cid, ok: true })) return false;
  try { pd.charOps.rest(cid, kind); pd.save(); } catch {}
  if (rulesOf(t).spendsDice(kind)) { try { bot ? botHitDice(t, pd, cid) : openHitDice(t, pd, cid); } catch {} }   // PD-373
  if (rulesOf(t).treats(kind)) { try { openCare(t, pd, cid, kind, bot); } catch {} }   // MD-153
  return true;
}

/* PD-373: Hit Dice on a short rest. The offer is local to the device that holds the sheet: hd = Map cid -> {n, hp} (dice spent and HP regained so far).
   Nothing is spent without a tap, except for a bot, which spends one at a time while below half its maximum HP. */
export const hd = new Map();
const hdInfo = (pd, cid) => { const o = pd && pd.charOps; try { return o && o.hitDice ? o.hitDice(cid) : null; } catch { return null; } };
/** Roll one Hit Die for the character, apply it through the sheet and count it. Returns the HP regained, or null. */
function spendOne(t, pd, cid) {
  const i = hdInfo(pd, cid); if (!rulesOf(t).diceOpen(i) || !(i.die > 0)) return null;
  const r = pd.charOps.spendHitDie(cid, 1 + Math.floor(hdRng.fn() * i.die)); if (!r || !r.ok) return null;
  try { pd.save(); } catch {}
  const o = hd.get(cid) || { n: 0, hp: 0 }; o.n++; o.hp += r.healed; hd.set(cid, o); return r.healed;
}
function openHitDice(t, pd, cid) { if (rulesOf(t).diceOpen(hdInfo(pd, cid))) hd.set(cid, { n: 0, hp: 0 }); }
function botHitDice(t, pd, cid) {
  for (let i = hdInfo(pd, cid); rulesOf(t).botSpends(i); i = hdInfo(pd, cid)) if (spendOne(t, pd, cid) === null) break;
  flushHd(t, cid);
}
/** Tell the table what was spent, once, and forget the offer. */
function flushHd(t, cid) { const o = hd.get(cid); hd.delete(cid); if (o && o.n > 0) t.submit('g/resthd', { cid, n: o.n, hp: o.hp }); }

/** The Hit Dice card: one row per character on this device that is hurt, has dice left and took a short rest. */
export function renderHitDice({ table: t, pd, $ }) {
  const rows = [...hd.keys()].map(cid => [cid, hdInfo(pd, cid)]).filter(([, i]) => rulesOf(t).diceOpen(i)), cares = care.size ? careRows(t, pd, $) : []; if (!rows.length && !cares.length) return null;
  return $('div', { class: 'card', 'data-key': 'hd', 'data-split': '' }, $('h2', {}, 'For your character'), ...cares, ...rows.map(([cid, i]) => $('div', { class: 'prow', 'data-hd': cid, 'data-qk': 'hd:' + cid, 'data-nonstop': '' },
    $('div', { class: 'nm' }, `${i.name}: ${i.cur}/${i.max} HP`),
    $('button', { class: 'small primary', onclick: () => { spendOne(t, pd, cid); t.emit('state'); } }, `Spend a Hit Die (${i.left} left)`),
    $('button', { class: 'small', onclick: () => { flushHd(t, cid); t.emit('state'); } }, 'Done'))));
}
/** 'long rest', or with a capital for the start of a line; other rules have other words (rest.WORDS). */
export const restName = (g, kind, cap = false) => { const w = rulesetOfTable(g).rest.WORDS[kind][1].replace(/^an? /, ''); return cap ? w[0].toUpperCase() + w.slice(1) : w; };
const inFight = g => !!(g.enc && g.enc.phase !== 'free');

/** DM only: the Long / Short buttons. Not available in a fight. */
export function renderRestOffer({ table: t, g, isDM, $ }) {
  if (!isDM || !Object.values(g.cards || {}).some(c => !c.away && c.card && c.card.cid)) return null;
  const off = inFight(g), btn = (kind, label) => $('button', Object.assign({ class: 'small', onclick: () => { undoPoint(t, 'rest', `${kind} rest`); t.submit('g/rest', { kind }); } }, off ? { disabled: '' } : {}), label);
  return $('div', { class: 'card', 'data-key': 'restoffer' }, $('h2', {}, 'Offer a rest'),
    $('div', { class: 'row' }, btn('long', rulesetOfTable(g).rest.WORDS.long[0]), btn('short', rulesetOfTable(g).rest.WORDS.short[0])), off ? $('p', { class: 'muted' }, 'Not during a fight.') : null);
}

/** Everyone: who has rested, who said not now, who has not answered. The DM closes it. */
export function renderRest({ table: t, g, isDM, $ }) {
  const r = g.rest; if (!r) return null;
  const word = { ask: 'waiting', taken: 'rested', declined: 'not now', dead: 'dead', dying: 'dying: no rest' };
  return $('div', { class: 'card', 'data-key': 'rest', 'data-qk': 'rest:' + r.id, 'data-nonstop': '', 'data-after': '' }, $('div', { class: 'between' }, $('h2', {}, `${restName(g, r.kind, true)} offered`), $('span', { class: 'badge' }, `${r.rows.filter(x => x.st === 'taken').length} of ${r.rows.filter(x => !['dead', 'dying'].includes(x.st)).length} rested`)),
    ...r.rows.map(x => $('div', { class: 'prow', 'data-rest-row': x.cid }, $('div', { class: 'nm' }, x.name), $('span', { class: 'st' }, word[x.st] || x.st))),
    isDM ? $('div', { class: 'row' }, $('button', { class: 'small', onclick: () => t.submit('g/rest', { stop: true }) }, 'Close')) : null);
}

/** Seats on the DM device and bot-played characters on their own device rest at once. */
export function tickRest(t, g, me, isDM, pd) {
  for (const cid of [...hd.keys()]) if (inFight(g) || !rulesOf(t).diceOpen(hdInfo(pd, cid))) flushHd(t, cid);   // full HP, no dice left or a fight: the offer ends by itself
  if (inFight(g)) care.clear();
  const r = g.rest; if (!r || !pd || !pd.charOps || typeof pd.charOps.list !== 'function') return;
  const mine = new Set(pd.charOps.list().map(c => c.id));
  for (const row of r.rows) {
    if (row.st !== 'ask' || !mine.has(row.cid)) continue;
    const en = Object.values(g.cards).find(c => !c.away && c.card.cid === row.cid);
    if (en && ((en.seat && isDM) || (en.bot && isMine(g, me, en)))) takeRest(t, pd, r.id, row.cid, r.kind, !!en.bot);
  }
}
