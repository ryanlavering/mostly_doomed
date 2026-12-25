/* PD-360: XP for a finished fight. Pure (no DOM) like encounter.js.
   g.award = null | {id, foes: [name], cids: [cid], rounds}   the open offer for one fight; the DM's device works out the default total from the monster records
   g.fights = n                                               counts fights that produced an offer, so an offer id is never reused (a second g/award for a spent id changes nothing)
   The XP reaches each character as a g.fx entry (kind 'xp'), so it shows in "For your character" and needs no token on the map. Ops are untrusted: sender and fields are re-checked. */
import { deadTag, isGone } from './dead.js';
import { houseRule } from './allow.js';
import { tell } from './events.js';
import { rulesetOfTable } from '../rulesets/table.js';
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const say = (g, text, ev) => tell(g, text, ev);   // PD-459
const entryOfCid = (g, cid) => Object.entries(g.cards || {}).find(([, c]) => !c.away && c.card && c.card.cid === cid);
export const FX_MAX = 30;
export const XP_MAX = rulesetOfTable(null).reward.MAX;   // 5e's, for the screens; who checks an award asks the table's rules (MD-15)

/** The offer a finished fight leaves behind: {fights, award} to spread into the new state, or {} when there were no foes or no party. */
export function awardOf(g, e, foeKeys) {
  const cids = e.order.filter(k => k[0] === 'c').map(k => k.slice(2));
  if (!rulesetOfTable(g).known || !foeKeys.length || !cids.length) return {};
  const n = (g.fights | 0) + 1;
  return {fights: n, award: {id: 'x' + n, foes: foeKeys.map(k => k.slice(2)).slice(0, 30), cids: cids.slice(0, 30), rounds: e.round | 0}};
}
/** Who shares the XP of an open offer: the living, unless the house rule says everyone (or nobody is left alive). */
export const sharers = (g, w = g.award) => rulesetOfTable(g).reward.sharers(w.cids, c => isGone(g, 'c:' + c), houseRule(g, 'xp') === 'all');
/** Each one's part. */
export const share = (total, n, g = null) => rulesetOfTable(g).reward.share(total, n);

export function reduceXp(g, op, ctx, h) {   // h: {dm}
  const d = isObj(op.d) ? op.d : {}, a = op.a, isDM = a === h.dm;
  switch (op.k) {
    case 'g/award': {   // the DM awards the fight's XP once; the id is spent whether or not anyone is left to receive it
      const w = g.award;
      if (!isDM || !w || d.id !== w.id) return g;
      if (d.dismiss === true) return {...g, award: null};
      const total = d.total;
      if (!rulesetOfTable(g).reward.valid(total) || !w.cids.length) return g;
      const cids = sharers(g, w), each = share(total, cids.length, g), fx = [];
      if (each > 0) for (const cid of cids) { const en = entryOfCid(g, cid); if (en) fx.push({id: a + ':' + op.s + ':' + cid, key: 'c:' + cid, kind: 'xp', n: each, label: `${en[1].card.name || 'Character'}${deadTag(g, 'c:' + cid)}: +${each} XP`}); }
      return say({...g, award: null, fx: [...(g.fx || []), ...fx].slice(-FX_MAX)}, `The party earns ${total} XP (${each} each).`, {k: 'xp', n: total, x: `${each} each`});
    }
    default: return undefined;
  }
}
