/* MD-32: buying, selling and a bed for the night (docs/design/shops.md). Pure (no DOM), the same on every device.
   g/trade {id, key, act: 'buy' | 'sell' | 'bed', name, cp}: `key` deals with the trader `id` (g.feats, map/traders.js) next to them, outside a fight. The table keeps the wares and says what was done; coins and things
   are on the sheet, which its own device changes after the op was accepted (tradepane.js). A bed is for the whole party: a long rest follows. */
import { tell } from './events.js';
import { featsOn } from './feats.js';
import { atBody } from './bodies.js';
import { isOut } from './encounter.js';
import { reduceRest } from './rest.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { coinWords, traderLine } from '../map/traders.js';

/** What a thing costs there now, friendlier once the trader likes the party. */
export const priceAt = (f, cp) => Math.max(1, cp - Math.floor(cp * (f.off || 0) / 100));
const guests = g => Object.values(g.cards || {}).filter(c => !c.away && ((g.dying || {})['c:' + c.card.cid] || {}).st !== 'dead').length;
/** A night for everybody, in copper; 0 where there are no rooms. */
export const bedsAt = (g, f) => f.bed ? priceAt(f, f.bed * guests(g)) : 0;
/** Why `key` cannot deal with `f` now: '' when they can, null when there is no offer to make. */
export function tradeWhy(g, f, key) {
  if (!featsOn(g) || !f || !f.trade || !key || key[0] !== 'c' || !(g.pos || {})[key] || (g.dying && g.dying[key]) || isOut(g, key)) return null;
  if (g.enc && (g.enc.phase !== 'free' || g.enc.defeat)) return null;
  return g.halt ? 'The game is paused.' : atBody(g.pos[key], f) ? '' : 'Too far away.';
}
export function reduceTrade(g, op, ctx, h) {   // h: {dm, owns}
  switch (op.k) {
    case 'g/trade': {
      const d = op.d && typeof op.d === 'object' ? op.d : {}, a = op.a, key = typeof d.key === 'string' ? d.key : '', f = (g.feats || []).find(x => x.id === d.id), name = typeof d.name === 'string' ? d.name.trim().slice(0, 60) : '';
      if (!f || !(a === h.dm || h.owns(g, a, key)) || tradeWhy(g, f, key) !== '' || !Number.isInteger(d.cp) || d.cp < 1 || d.cp > 1e7) return g;
      const who = f.name.split(',')[0], say = (o, w) => tell(o, null, { k: 'loot', a: key, w, say: { x: f.x, y: f.y, by: who, t: traderLine(d.act, op.s) } });
      if (d.act === 'buy') {
        const w = f.wares.find(x => x.name === name); if (!w || w.q < 1 || d.cp !== priceAt(f, w.cp)) return g;
        return say({ ...g, feats: g.feats.map(x => x === f ? { ...f, wares: f.wares.map(y => y === w ? { ...w, q: w.q - 1 } : y) } : x) }, `buys ${w.name} from ${who} for ${coinWords(d.cp)}`);
      }
      if (d.act === 'sell') return name && f.trade !== 'inn' ? say(g, `sells ${name} to ${who} for ${coinWords(d.cp)}`) : g;
      if (d.act === 'bed') return f.bed && rulesetOfTable(g).rest.KINDS.includes('long') && d.cp === bedsAt(g, f) ? reduceRest(say(g, `pays ${who} ${coinWords(d.cp)} for a night's rest`), { ...op, k: 'g/rest', d: { kind: 'long' } }, ctx, { dm: a }) : g;
      return g;
    }
    default: return undefined;
  }
}
