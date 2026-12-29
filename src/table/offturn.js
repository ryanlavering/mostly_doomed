/* MD-181, MD-182: what a creature does when it is not its turn, besides an opportunity attack: Parry (its reaction makes a hit a miss) and legendary actions (an attack at the end of somebody else's turn). Which creature has what is with the rule set: threat.offturn(name).
   g.enc.leg = {monsterKey: {used, since, tid}}: legendary actions spent since its own last turn, and the turn after which it took the last one. Only what everybody saw is in it. Ops: g/parry {key, by} from whoever attacks or the DM; g/legend {key, cost} from the DM. */
import { activeKey, isMonsterKey, isOut, reactionSpent, roundOf, tidOf } from './encounter.js';
import { helpless, condsIn, stanceOf } from './stance.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { gap, clear, distOf } from './range.js';
import { unaware } from './quiet.js';

const baseName = k => k.slice(2).replace(/\s+\d+$/, '');
const has = (g, k) => (isMonsterKey(k) && rulesetOfTable(g).threat.offturn(baseName(k))) || null;
const fighting = g => !!g.enc && g.enc.phase === 'combat';
const able = (g, k) => fighting(g) && !!g.pos[k] && !isOut(g, k) && !helpless(g, k) && !unaware(g, k);
/** What Parry would add to the armour of `key` against a melee attack by `by`; 0 = it cannot parry this one: its reaction is spent, or it does not see who strikes. */
export function parryOf(g, key, by) {
  const n = (has(g, key) || {}).parry || 0;
  return n && able(g, key) && !reactionSpent(g, key) && !condsIn(g, key).includes('blinded') && !condsIn(g, by).includes('invisible') && stanceOf(g, by).hide === undefined ? n : 0;
}
/** Its count starts again with its own turn: the round in which that was. */
const since = (g, k) => g.enc.round - (g.enc.turn > g.enc.order.indexOf(k) ? 0 : 1);
export function legendLeft(g, k) {
  const L = (has(g, k) || {}).legend; if (!L || !able(g, k) || !g.enc.order.includes(k)) return 0;
  const s = (g.enc.leg || {})[k]; return !s || s.since !== since(g, k) ? L.n : s.tid === tidOf(g) ? 0 : L.n - s.used;
}
/** The legendary attack that comes now that the turn of `ended` is over: {key, target, at, cost} or null. `attacksOf(key)` = its attacks. Whoever just had their turn is struck first, then the nearest. */
export function legendDue(g, ended, attacksOf, foesOf) {
  if (!fighting(g) || g.enc.defeat) return null;
  for (const key of g.enc.order) {
    const left = key !== ended && legendLeft(g, key); if (!left) continue;
    const me = g.pos[key], foes = foesOf(g, key).map(k => ({ k, d: gap(me, g.pos[k], distOf(g)) })).sort((a, b) => (b.k === ended) - (a.k === ended) || a.d - b.d);
    for (const [name, cost] of rulesetOfTable(g).threat.offturn(baseName(key)).legend.at) {
      const at = cost <= left && attacksOf(key).find(a => String(a.label).startsWith(name)); if (!at) continue;
      const f = foes.find(x => x.d <= (at.reach || 5) && clear(g.map, me, g.pos[x.k], distOf(g))); if (f) return { key, target: f.k, at, cost };
    }
  }
  return null;
}
export function reduceOffturn(g, op, ctx, h) {   // h: {dm, owns}
  if (op.k !== 'g/parry' && op.k !== 'g/legend') return undefined;
  const d = op.d && typeof op.d === 'object' ? op.d : {}; if (typeof d.key !== 'string' || !fighting(g)) return g;
  switch (op.k) {
    case 'g/parry': return typeof d.by === 'string' && g.pos[d.by] && !isMonsterKey(d.by) && (op.a === h.dm || h.owns(g, op.a, d.by)) && parryOf(g, d.key, d.by) ? { ...g, reacted: { ...g.reacted, [d.key]: roundOf(g) } } : g;
    case 'g/legend': {
      const left = op.a === h.dm ? legendLeft(g, d.key) : 0; if (!Number.isInteger(d.cost) || d.cost < 1 || d.cost > left) return g;
      const n = has(g, d.key).legend.n; return { ...g, enc: { ...g.enc, leg: { ...g.enc.leg, [d.key]: { used: n - left + d.cost, since: since(g, d.key), tid: tidOf(g) } } } };
    }
  }
}
