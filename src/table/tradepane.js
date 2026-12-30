/* MD-32: the sheet of a trader: whose purse, what there is to buy, what they would take, rooms for the night. The op goes first; only when the table took it do coins and things change hands on the sheet kept here. */
import { rulesetOfTable } from '../rulesets/table.js';
import { host } from './host.js';
import { tradeWhy, priceAt, bedsAt } from './trade.js';
import { openFeats, capFirst } from './feats.js';
import { coinWords } from '../map/traders.js';
import { nameOf } from './now.js';
import { undoPoint } from './undo.js';
import { noteTrade } from './loot.js';
import { backSheet } from './sheets.js';
import { handEntry } from './hand.js';

const mem = { key: '', tab: 'buy', note: '' };
const cidOf = k => k.slice(2);
/** Characters whose sheet is on this device and who stand next to `f`. */
export function dealers(g, f, me, isDM) {
  const pd = host(), ops = pd && pd.charOps; if (!ops || !f || !f.trade) return [];
  return Object.values(g.cards || {}).filter(c => !c.away && (handEntry(g, me) === c || (isDM && c.seat)) && ops.find(c.card.cid)).map(c => 'c:' + c.card.cid).filter(k => tradeWhy(g, f, k) === '');
}
/** `key` deals: {act: 'buy', name, cp} | {act: 'sell', item, name, cp} | {act: 'bed', cp}. Returns '' or why not. */
export function deal(t, f, key, d, bot = false) {   // bot: nobody tapped, so there is nothing to undo by itself
  const pd = host(), cid = cidOf(key), v = t.view(), isDM = v.me === (v.game.dm || v.host), pays = d.act !== 'sell';
  if (pays && pd.purseOf(cid).cp < d.cp) return `Short by ${coinWords(d.cp - pd.purseOf(cid).cp)}.`;
  if (isDM && !bot) undoPoint(t, 'trade', d.act === 'bed' ? 'a night at the inn' : d.name, key);   // a player's own device cannot give the thing back with the rest (loot.js), so it offers no Undo
  if (!t.submit('g/trade', { id: f.id, key, act: d.act, name: d.name || '', cp: d.cp })) return 'Not now.';
  const r = pd.trade(cid, d); if (!r.ok) { console.warn('trade', r); return 'The sheet did not take it.'; }
  noteTrade(t, { cid, cp: pays ? -d.cp : d.cp, ...(r.item ? { item: r.item } : {}) });
  try { pd.save(); } catch {} if (pd.refreshSheet) pd.refreshSheet(); return '';
}
/** The sheet's content for the trader `id`. */
export function tradeSheet({ t, g, me, isDM, $, id }) {
  const f = openFeats(g).find(x => x.id === id), pd = host(), p = (s, a = {}) => $('p', a, s); if (!f || !f.trade) return [p('Nobody is trading here.')];
  const who = dealers(g, f, me, isDM), lead = p(`${capFirst(f.name)}. ${f.text}`, { class: 'muted', 'data-till': f.x + ',' + f.y }); if (!who.length) return [lead, p('Nobody of yours stands next to them.')];
  const key = who.includes(mem.key) ? mem.key : (mem.key = who[0]), cid = cidOf(key), purse = pd.purseOf(cid), sells = f.trade === 'inn' ? [] : pd.sellable(cid), tab = f.trade !== 'inn' && mem.tab === 'sell' ? 'sell' : 'buy', beds = bedsAt(g, f);
  const act = d => () => { mem.note = deal(t, f, key, d) || ({ buy: `Bought: ${d.name}.`, sell: `Sold: ${d.name}.`, bed: '' })[d.act]; if (d.act === 'bed' && !mem.note) { backSheet(); return; } t.emit('state'); };
  const row = (name, sub, label, d, why = '') => $('div', { class: 'trow', 'data-ware': name }, $('div', { class: 'tnm' }, name, $('small', {}, sub)), $('button', Object.assign({ type: 'button', 'aria-label': `${label} ${name}`, onclick: act(d) }, why ? { disabled: '', title: why } : { class: 'primary' }), label));
  const short = cp => purse.cp < cp ? `short by ${coinWords(cp - purse.cp)}` : '';
  const buy = f.wares.map(w => { const cp = priceAt(f, w.cp), no = w.q < 1 ? 'sold out' : short(cp); return row(w.name, [coinWords(cp), w.q > 0 ? `${w.q} left` : '', no].filter(Boolean).join(' · '), 'Buy', { act: 'buy', name: w.name, type: w.type, cp }, no); });
  const sell = sells.map(s => row(s.name, coinWords(s.cp), 'Sell', { act: 'sell', item: s.id, name: s.name, cp: s.cp }));
  const pick = who.length > 1 ? $('select', { 'aria-label': 'Whose purse', 'data-keep': 'trader:' + id, onchange: ev => { mem.key = ev.target.value; mem.note = ''; t.emit('state'); } }, ...who.map(k => $('option', Object.assign({ value: k }, k === key ? { selected: '' } : {}), nameOf(g, k)))) : $('strong', {}, nameOf(g, key));
  const tabs = f.trade === 'inn' ? null : $('div', { class: 'ttabs', role: 'group', 'aria-label': 'Buy or sell' }, ...[['buy', 'Buy'], ['sell', 'Sell']].map(([k, w]) => $('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: () => { mem.tab = k; mem.note = ''; t.emit('state'); } }, w)));
  return [lead, $('div', { class: 'tpurse' }, pick, $('span', { 'data-purse': key }, purse.text)), f.off ? p(`${f.off}% off for friends.`) : null, $('p', { class: 'tnote', 'aria-live': 'polite' }, mem.note || '\u00a0'),
    beds ? row('Rooms for the night', [`${coinWords(beds)} for everybody · ${rulesetOfTable(g).rest.WORDS.long[1]}`, short(beds)].filter(Boolean).join(' · '), 'Stay', { act: 'bed', cp: beds }, short(beds)) : null, tabs,
    ...(tab === 'buy' ? buy : sell.length ? sell : [p('Nothing to sell. What is in use is not listed.')])].filter(Boolean);
}
export const TRADE_CSS = `
#tabledrawer .trow{display:flex;align-items:center;gap:10px;min-height:52px;border-bottom:1px solid var(--gt-line,#333)}#tabledrawer .trow .tnm{flex:1;min-width:0;overflow-wrap:anywhere}#tabledrawer .trow small{display:block;font-size:14px;color:var(--gt-mut)}
#tabledrawer .trow button,#tabledrawer .ttabs button{min-width:64px;min-height:44px}#tabledrawer .tpurse{display:flex;align-items:center;justify-content:space-between;gap:10px}#tabledrawer .tpurse select{min-height:44px;min-width:0;max-width:60%}
#tabledrawer .tnote{min-height:1.4em;margin:6px 0}#tabledrawer .ttabs{display:flex;gap:8px;margin:8px 0}#tabledrawer .ttabs button{flex:1}#tabledrawer .ttabs button[aria-pressed="true"]{outline:2px solid var(--gt-acc,#6ea8ff)}
`;
