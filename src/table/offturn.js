/* MD-181, MD-182: what a creature does when it is not its turn, besides an opportunity attack: Parry (its reaction makes a hit a miss) and legendary actions (an attack, or an area that makes others save (MD-184), at the end of somebody else's turn). Which creature has what is with the rule set: threat.offturn(name).
   g.enc.leg = {monsterKey: {used, since, tid}}: legendary actions spent since its own last turn, and the turn after which it took the last one. Only what everybody saw is in it. Ops: g/parry {key, by} from whoever attacks or the DM; g/legend {key, cost, name?} from the DM; with the name of an area it is told. */
import { kindName } from './kinds.js';   // MD-285
import { activeKey, isMonsterKey, isOut, reactionSpent, roundOf, tidOf } from './turns.js';
import { helpless, condsIn, stanceOf } from './stance.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { gap, clear, distOf } from './range.js';
import { unaware } from './quiet.js';
import { marksOn } from './conds.js';
import { tell } from './events.js';

const baseName = k => k.slice(2).replace(/\s+\d+$/, '');
const has = (g, k) => (isMonsterKey(k) && rulesetOfTable(g).threat.offturn(kindName(g, k))) || null;
const fighting = g => !!g.enc && g.enc.phase === 'combat';
const able = (g, k) => fighting(g) && !!g.pos[k] && !isOut(g, k) && !helpless(g, k) && !unaware(g, k);
/** Has it a reaction left, and its wits to use it (MD-217)? */
export const mayReact = (g, k) => able(g, k) && !reactionSpent(g, k);
/** What Parry would add to the armour of `key` against a melee attack by `by`; 0 = it cannot parry this one: its reaction is spent, or it does not see who strikes. */
export function parryOf(g, key, by) {
  const n = (has(g, key) || {}).parry || 0;
  return n && mayReact(g, key) && !condsIn(g, key).includes('blinded') && !condsIn(g, by).includes('invisible') && stanceOf(g, by).hide === undefined ? n : 0;
}
/** Its count starts again with its own turn: the round in which that was. */
const since = (g, k) => g.enc.round - (g.enc.turn > g.enc.order.indexOf(k) ? 0 : 1);
export function legendLeft(g, k) {
  const L = (has(g, k) || {}).legend; if (!L || !able(g, k) || !g.enc.order.includes(k)) return 0;
  const s = (g.enc.leg || {})[k]; return !s || s.since !== since(g, k) ? L.n : s.tid === tidOf(g) ? 0 : L.n - s.used;
}
/** Whom the legendary area `A` of `key` reaches now, nearest first; [] when it is not worth it, or would catch somebody it should not: a friend, or one who is down (as with breath, castplan.js). */
function caught(g, key, A, foes, kindOf) {
  const me = g.pos[key], D = distOf(g), blind = condsIn(g, key).includes('blinded'), near = k => gap(me, g.pos[k], D) <= A.r && clear(g.map, me, g.pos[k], D);
  if (A.sight && blind) return [];
  if (!A.picks && Object.keys(g.pos).some(k => k !== key && !foes.some(f => f.k === k) && !(isMonsterKey(k) && (g.enc.down || {})[k]) && ((g.dying || {})[k] || {}).st !== 'dead' && !(A.living && isMonsterKey(k) && kindOf(k) === 'undead') && near(k))) return [];
  const on = foes.map(f => f.k).filter(k => near(k) && !(A.cond && marksOn(g, k)[A.cond]) && !(A.sight && (condsIn(g, k).includes('blinded') || condsIn(g, k).includes('invisible') || stanceOf(g, k).hide !== undefined)) && !(A.once && String(((g.enc.auras || {})[k] || {})[`${A.name}|${key}`] || '').startsWith(`${g.combats | 0}|`)));
  return on.length < (A.min || 1) ? [] : on.slice(0, A.picks || on.length);
}
/** The legendary action that comes now that the turn of `ended` is over: {key, target, at, cost}, or {key, area, on, cost} (MD-184), or null. An area first where it catches enough of them, then an attack. `attacksOf(key)` = its attacks, `kindOf(key)` = 'undead', … Whoever just had their turn is struck first, then the nearest. */
export function legendDue(g, ended, attacksOf, foesOf, kindOf = () => '') {
  if (!fighting(g) || g.enc.defeat) return null;
  for (const key of g.enc.order) {
    const left = key !== ended && legendLeft(g, key); if (!left) continue;
    const me = g.pos[key], foes = foesOf(g, key).map(k => ({ k, d: gap(me, g.pos[k], distOf(g)) })).sort((a, b) => (b.k === ended) - (a.k === ended) || a.d - b.d);
    const L = has(g, key).legend, area = last => { for (const A of L.areas || []) if (!!A.last === last && A.cost <= left) { const on = caught(g, key, A, foes, kindOf); if (on.length) return { key, area: A, on, cost: A.cost }; } return null; };
    const first = area(false); if (first) return first;
    for (const [name, cost] of L.at) {
      const at = cost <= left && attacksOf(key).find(a => String(a.label).startsWith(name)); if (!at) continue;
      const f = foes.find(x => x.d <= (at.reach || 5) && clear(g.map, me, g.pos[x.k], distOf(g))); if (f) return { key, target: f.k, at, cost };
    }
    const then = area(true); if (then) return then;
  }
  return null;
}
/** MD-185: all that can be done now, for a DM who chooses: [{key, left, list: [{at, on, cost} | {area, on, cost}]}], `on` = whom it reaches. An area that strikes everybody names friends and the fallen too. */
export function legendChoices(g, ended, attacksOf, foesOf, kindOf = () => '') {
  if (!fighting(g) || g.enc.defeat) return [];
  return g.enc.order.map(key => {
    const left = key !== ended && legendLeft(g, key); if (!left) return null;
    const me = g.pos[key], D = distOf(g), dist = k => gap(me, g.pos[k], D), sort = l => l.sort((a, b) => (b === ended) - (a === ended) || dist(a) - dist(b)), foes = sort(foesOf(g, key)), L = has(g, key).legend;
    const all = sort(Object.keys(g.pos).filter(k => k !== key && !(isMonsterKey(k) && (g.enc.down || {})[k]) && ((g.dying || {})[k] || {}).st !== 'dead'));
    const list = [...L.at.map(([name, cost]) => { const at = attacksOf(key).find(a => String(a.label).startsWith(name)); return at && { at, cost, on: foes.filter(k => dist(k) <= (at.reach || 5) && clear(g.map, me, g.pos[k], D)) }; }),
      ...(L.areas || []).map(A => { const on = caught(g, key, { ...A, min: 1, picks: 99 }, (A.picks ? foes : all.filter(k => !(A.living && isMonsterKey(k) && kindOf(k) === 'undead'))).map(k => ({ k })), kindOf); return { area: A, cost: A.cost, on: A.picks > 1 ? on.slice(0, A.picks) : on }; })].filter(c => c && c.cost <= left && c.on.length);
    return list.length ? { key, left, list } : null;
  }).filter(Boolean);
}
export function reduceOffturn(g, op, ctx, h) {   // h: {dm, owns}
  if (op.k !== 'g/parry' && op.k !== 'g/legend') return undefined;
  const d = op.d && typeof op.d === 'object' ? op.d : {}; if (typeof d.key !== 'string' || !fighting(g)) return g;
  switch (op.k) {
    case 'g/parry': return typeof d.by === 'string' && g.pos[d.by] && !isMonsterKey(d.by) && (op.a === h.dm || h.owns(g, op.a, d.by)) && parryOf(g, d.key, d.by) ? { ...g, reacted: { ...g.reacted, [d.key]: roundOf(g) } } : g;
    case 'g/legend': {
      const left = op.a === h.dm ? legendLeft(g, d.key) : 0; if (!Number.isInteger(d.cost) || d.cost < 1 || d.cost > left) return g;
      const { n, areas = [] } = has(g, d.key).legend; if (d.name !== undefined) { if (!areas.some(A => A.name === d.name && A.cost === d.cost)) return g; g = tell(g, `${d.key.slice(2)} uses ${d.name} (legendary action).`, { k: 'power', a: d.key, w: `uses ${d.name}`, x: 'legendary action' }); }
      return { ...g, enc: { ...g.enc, leg: { ...g.enc.leg, [d.key]: { used: n - left + d.cost, since: since(g, d.key), tid: tidOf(g) } } } };
    }
  }
}
