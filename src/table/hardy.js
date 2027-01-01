/* MD-155: what a creature does when it is hurt, by its rules (threat.hardy): the dead that will not lie down, the boar that fights on, wounds that close, a body that burns whoever strikes it.
   The DM's device does it, since monsters' hit points are the DM's. What it needs of a blow comes with the blow: `bane` = this one gets past the trait (fire on a troll, a critical hit on a zombie), `sear` = struck from close by with a melee attack.
   On the tracker row, `grit`: {spent: Relentless is used up, quelled: no healing at the next turn, at: the turn it last healed (or burned those near it)};
   for a hydra (MD-192) {heads: left, lost: since its last turn, cut: {at, n}: the damage of this turn, burnt: no regrowth, mine: its turn is on}. */
import { kindName } from './kinds.js';   // MD-285
import { rulesetOfTable } from '../rulesets/table.js';
import { isMonsterKey, isLost, isOut, activeKey, tidOf } from './encounter.js';
import { soakOf } from './powers.js';
import { rollDice } from './botrun.js';
import { changeHp } from './hppane.js';
import { nameOf } from './now.js';
import { healRule } from './allow.js';
import { gap, distOf } from './range.js';

const base = k => k.slice(2).replace(/\s+\d+$/, ''), rowOf = (k, pd) => (((pd && pd.bag && pd.bag.init) || {}).rows || []).find(r => 'm:' + r.name === k);
const hardy = (g, k) => (isMonsterKey(k) && rulesetOfTable(g).threat.hardy(kindName(g, k))) || null;
/** The flags a blow carries: {bane?, sear?}. `types`: of its damage; `close`: a melee attack from within 5 ft. */
export function marks(g, k, types, { crit = false, close = false } = {}) {
  const H = hardy(g, k); if (!H) return {}; const stops = [...((H.holds || {}).not || []), ...((H.heals || {}).not || []), ...((H.heads || {}).not || [])];
  return { ...((crit && H.holds) || types.some(x => stops.includes(x)) ? { bane: true } : {}), ...(close && H.sears ? { sear: true } : {}) };
}
/** Before `dmg` comes off: true when it would fall and does not (it stays at 1 hit point). `bane` undefined: set by hand, and then the DM's word stands. */
export function stands(g, k, dmg, row, bane, pd) {
  const H = hardy(g, k); if (!H || bane === undefined || !(dmg > 0) || !row.hp) return false;
  if (bane && H.heals && H.heals.not) row.grit = { ...row.grit, quelled: true };
  if (row.hp.cur <= 0 || row.hp.cur > dmg) return false;
  if (H.once && dmg <= H.once && !(row.grit || {}).spent) { row.grit = { ...row.grit, spent: true }; return true; }
  if (!H.holds || bane || !pd.rollSave) return false;
  const o = { dc: H.holds.dc + dmg, why: 'to stay up' }; let r = pd.rollSave(k.slice(2), H.holds.save, o); if (!(r && r.ok)) r = pd.rollSave(base(k), H.holds.save, o); return !!(r && r.ok && r.pass);
}
const turnTag = g => `${g.combats | 0}|${tidOf(g)}`, seen = (g, k) => !!g.pos[k] && !isLost(g.enc, k);
const lopped = new Map();   // heads lost by the blow being dealt: told after it
/** Told after the blow. */
export function tellLops(t, k) { const n = lopped.get(k); if (!n) return; lopped.delete(k); const w = `loses a head: ${n} left`; t.submit('g/elog', { text: `${k.slice(2)} ${w}.`, ev: { k: 'cond', t: k, w } }); }
/** The heads a hydra has now, 0 for whoever has just the one. */
export const headsOf = (g, k, row) => { const H = (hardy(g, k) || {}).heads; return H ? ((row && row.grit) || {}).heads || H.n : 0; };
/** After `dmg` came off: a head dies with enough of it in one turn. True when that was the last one. */
export function lops(g, k, dmg, row, bane) {
  const H = (hardy(g, k) || {}).heads; if (!H || !(dmg > 0)) return false;
  const at = g.enc && g.enc.phase === 'combat' ? turnTag(g) : '0|0', was = row.grit || {}, had = was.cut && was.cut.at === at ? was.cut.n : 0, n = had + dmg, off = had < H.cut && n >= H.cut, left = headsOf(g, k, row) - (off ? 1 : 0);
  row.grit = { ...was, cut: { at, n }, ...(bane ? { burnt: true } : {}), ...(off ? { heads: Math.max(1, left), lost: (was.lost || 0) + 1 } : {}) };
  if (off && left > 0 && row.hp.cur > 0 && seen(g, k)) lopped.set(k, left);
  return left <= 0;
}
/** Its turn is over: two heads for each that died, unless it burned. */
function regrow(t, g, pd) {
  for (const row of ((pd && pd.bag && pd.bag.init) || {}).rows || []) {
    const k = 'm:' + row.name, G = row.grit; if (!G || !G.mine || activeKey(g) === k) continue; const H = (hardy(g, k) || {}).heads, { mine: _m, lost, burnt, ...rest } = G; row.grit = rest;
    if (H && lost && !burnt && row.hp && row.hp.cur > 0 && !isOut(g, k)) {
      const n = lost * H.back, heads = headsOf(g, k, row) + n, w = `grows ${n} new heads: ${heads} now`; row.grit = { ...rest, heads }; if (seen(g, k)) t.submit('g/elog', { text: `${k.slice(2)} ${w}.`, ev: { k: 'cond', t: k, w } });
      const line = row.hp.cur < row.hp.max ? changeHp(t, t.view().game, k, 'heal', Math.min(n * H.heal, row.hp.max - row.hp.cur), pd, true, null, true) : ''; if (line && seen(g, k)) t.submit('g/elog', { text: line, ev: { k: 'heal', t: k, x: line } });
    }
    pd.save();
  }
}
/** The start of its turn: whoever stands close by burns. */
function scorch(t, g, k, S, row, pd, rng) {
  const at = turnTag(g); if ((row.grit || {}).at === at || !g.pos[k]) return; row.grit = { ...row.grit, at }; pd.save();
  for (const o of Object.keys(g.pos)) {
    if (o === k || isOut(g, o) || gap(g.pos[k], g.pos[o], distOf(g)) > S.r) continue;
    let n = rollDice(S.dmg, rng); const r = pd.damageFor && o[0] !== 'n' ? pd.damageFor(isMonsterKey(o) ? { monster: base(o) } : soakOf(g, o), n, S.type, {}) : null; if (r) n = r.applied; if (!(n > 0)) continue;
    const w = `${nameOf(g, o)} takes ${n} ${S.type}${r && r.why ? ` (${r.why})` : ''} from the ${S.name} of ${k.slice(2)}`; if (seen(g, o)) t.submit('g/elog', { text: `${w}.`, ev: { k: 'hurt', a: k, t: o, n, x: w } }); changeHp(t, t.view().game, o, 'damage', n, pd, true, null, true, !!marks(g, o, [S.type]).bane);
  }
}
/** Told after the blow. Nobody is told of one they cannot see. */
export function tellStands(t, k) { const g = t.view().game; if (g.enc && g.pos[k] && !isLost(g.enc, k)) t.submit('g/elog', { text: `${k.slice(2)} should be down, and is not.`, ev: { k: 'cond', t: k, w: 'should be down, and is not' } }); }
/** Whoever struck it from close by burns. `x`: {key, target}. */
export function sear(t, x, pd, rng = Math.random) {
  const g = t.view().game, S = (hardy(g, x.target) || {}).sears; if (!S || isOut(g, x.key)) return;
  let n = rollDice(S.dmg, rng); const r = pd.damageFor && x.key[0] !== 'n' ? pd.damageFor(isMonsterKey(x.key) ? { monster: base(x.key) } : soakOf(g, x.key), n, S.type, {}) : null; if (r) n = r.applied;
  const w = `${nameOf(g, x.key)} takes ${n} ${S.type}${r && r.why ? ` (${r.why})` : ''} from touching ${x.target.slice(2)}`;
  t.submit('g/elog', { text: `${w}.`, ev: { k: 'hurt', a: x.target, t: x.key, n, x: w } }); if (n > 0) changeHp(t, t.view().game, x.key, 'damage', n, pd, true, null, true);
}
/** Every tick on the DM's device: wounds close at the start of the creature's turn, once a turn. */
export function tickHardy(t, g, pd, rng = Math.random) {
  if (!g.halt && g.enc && g.enc.phase === 'combat' && !g.enc.defeat) regrow(t, g, pd);
  const k = activeKey(g); if (!k || g.halt || g.enc.defeat || !isMonsterKey(k) || isOut(g, k)) return; const H = hardy(g, k), own = H && rowOf(k, pd); if (own && H.heads && !(own.grit || {}).mine) { own.grit = { ...own.grit, mine: true }; pd.save(); }
  if (own && H.scorch && own.hp && own.hp.cur > 0) scorch(t, g, k, H.scorch, own, pd, rng);
  const row = H && H.heals && own; if (!row || !row.hp || !(row.hp.cur > 0)) return;
  const at = `${g.combats | 0}|${tidOf(g)}`, was = row.grit || {}; if (was.at === at || (!was.quelled && row.hp.cur >= row.hp.max)) return;
  const n = was.quelled ? 0 : Math.min(H.heals.n, row.hp.max - row.hp.cur); row.grit = { ...(was.spent ? { spent: true } : {}), at }; pd.save(); if (!n) return;
  const line = changeHp(t, g, k, 'heal', n, pd, true, null, true); if (line && g.pos[k] && !isLost(g.enc, k)) t.submit('g/elog', { text: line, ev: { k: 'heal', t: k, ...(healRule(g) === 'number' ? { n } : {}), x: line } });
}
