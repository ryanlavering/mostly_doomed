/* MD-32: the people of a stop (docs/design/shops.md): a scene where nobody wants a fight. Pure (no DOM): the caller gives the dice, the names and what each trade keeps (the rule set's stockOf).
   A trader is a feature with `who` and two more public fields: `trade` and `wares` ([{name, type, cp, q}]); `off` = percent off for the party; `bed` = a night per head in copper, at an inn. */
import { spotsFor } from './features.js';
import { person } from './people.js';

export const TRADES = { inn: 'the innkeeper', arms: 'the armorer', goods: 'the merchant', healer: 'the healer' };
export const WARES_MAX = 10;
/** An amount of copper in words: "2 gp 5 sp". */
export const coinWords = cp => [[100, 'gp'], [10, 'sp'], [1, 'cp']].map(([n, w], i, l) => [Math.floor((i ? cp % l[i - 1][0] : cp) / n), w]).filter(([n]) => n).map(([n, w]) => `${n.toLocaleString('en-US')} ${w}`).join(' ') || '0 cp';
/** MD-208: what a trader says to it, the same on every device (`n` = the number of the op). */
const LINES = { buy: ['A fine choice!', 'No refunds.', 'It has hardly been used.', 'Mind the sharp end.', 'You will want two of those.', 'The last owner loved it.'], sell: ['I know somebody who wants that.', 'I will not ask where you got it.', 'There is a stain. Never mind.', 'Pleasure doing business.'], bed: ['Sleep well!', 'Breakfast is at dawn.', 'Boots off the blankets, please.'] };
export const traderLine = (act, n) => { const l = LINES[act] || LINES.sell; return l[Math.abs(n | 0) % l.length]; };
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '', whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
/** The public trading part of a feature, checked; nothing when it is no trader. */
export function tradePart(f) {
  if (!f || f.who !== true || !Object.hasOwn(TRADES, f.trade)) return {};
  const seen = new Set(), wares = (Array.isArray(f.wares) ? f.wares : []).map(w => w && typeof w === 'object' && str(w.name, 40) && whole(w.cp, 1, 1e7) && whole(w.q, 0, 99) ? { name: str(w.name, 40), type: str(w.type, 12) || 'generic', cp: w.cp, q: w.q } : null).filter(w => w && !seen.has(w.name) && seen.add(w.name)).slice(0, WARES_MAX);
  return { trade: f.trade, wares, ...(whole(f.off, 1, 50) ? { off: f.off } : {}), ...(f.trade === 'inn' && whole(f.bed, 1, 1e5) ? { bed: f.bed } : {}) };
}
/** Who trades there. */
export function tradesAt(place, rng) {
  if (place === 'tavern') return ['inn', ...(rng() < .5 ? ['goods'] : [])];
  if (place === 'upper-floor') return [];   // MD-227: the rooms over the inn: guests, nobody trades
  if (place !== 'street-market') return [rng() < .5 ? 'goods' : 'healer'];   // a pedlar on the way
  const l = ['arms', 'goods', 'healer']; if (rng() < .4) l.splice(Math.floor(rng() * 3), 1); return l;
}
const apart = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
/** The people of the stop as features for the DM's record: traders first, then a guest or two. `near`: the way in, they keep to that part of the map; `stock(kind)` = the wares; `newName()` = a name. */
export function folkFor({ map: m, place, rng = Math.random, taken = [], near = null, bed = 0, stock = () => [], newName = () => 'A stranger', trades = tradesAt(place, rng), guests = 1 + Math.floor(rng() * 2) }) {
  if (!m.entries || !m.entries[0]) return [];
  const at = near || m.entries[0], used = [...taken], spots = spotsFor(m).filter(s => apart(s, at) >= 3).sort((a, b) => apart(a, at) - apart(b, at)), out = [];
  const bar = s => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => m.cells[(s.y + dy) * m.w + s.x + dx] === 'h');
  const stand = trade => { const all = spots.filter(s => used.every(u => apart(u, s) >= 2)), by = trade === 'inn' ? all.slice(0, 60).filter(bar) : [], free = by.length ? by : all, s = free[Math.floor(rng() * Math.min(12, free.length))]; if (s) used.push(s); return s; };
  for (const trade of [...trades, ...Array(guests).fill('')]) {
    const s = stand(trade); if (!s) break; const p = person(rng, { place, name: str(newName(), 20) || 'A stranger' }), look = p.about.slice(p.about.indexOf(': ') + 2);
    out.push({ id: 'p' + (out.length + 1), x: s.x, y: s.y, who: true, name: trade ? `${p.name}, ${TRADES[trade]}` : `${p.name}, ${p.role}`.slice(0, 40), text: look.charAt(0).toUpperCase() + look.slice(1), dc: 10 + Math.floor(rng() * 4), wants: p.wants, hides: { text: p.talk }, ...(trade ? { trade, wares: stock(trade), ...(trade === 'inn' && bed ? { bed } : {}) } : {}) });
  }
  return out;
}
/** MD-227: a tavern always has its innkeeper, whoever else is there: alone, with an id of their own. */
export const innFor = o => folkFor({ ...o, place: 'tavern', trades: ['inn'], guests: 0 }).map(f => ({ ...f, id: 'inn' }));
