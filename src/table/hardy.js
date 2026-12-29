/* MD-155: what a creature does when it is hurt, by its rules (threat.hardy): the dead that will not lie down, the boar that fights on, wounds that close, a body that burns whoever strikes it.
   The DM's device does it, since monsters' hit points are the DM's. What it needs of a blow comes with the blow: `bane` = this one gets past the trait (fire on a troll, a critical hit on a zombie), `sear` = struck from close by with a melee attack.
   On the tracker row, `grit`: {spent: Relentless is used up, quelled: no healing at the next turn, at: the turn it last healed}. */
import { rulesetOfTable } from '../rulesets/table.js';
import { isMonsterKey, isLost, isOut, activeKey, tidOf } from './encounter.js';
import { soakOf } from './powers.js';
import { rollDice } from './botrun.js';
import { changeHp } from './hppane.js';
import { nameOf } from './now.js';
import { healRule } from './allow.js';

const base = k => k.slice(2).replace(/\s+\d+$/, ''), rowOf = (k, pd) => (((pd && pd.bag && pd.bag.init) || {}).rows || []).find(r => 'm:' + r.name === k);
const hardy = (g, k) => (isMonsterKey(k) && rulesetOfTable(g).threat.hardy(base(k))) || null;
/** The flags a blow carries: {bane?, sear?}. `types`: of its damage; `close`: a melee attack from within 5 ft. */
export function marks(g, k, types, { crit = false, close = false } = {}) {
  const H = hardy(g, k); if (!H) return {}; const stops = [...((H.holds || {}).not || []), ...((H.heals || {}).not || [])];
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
export function tickHardy(t, g, pd) {
  const k = activeKey(g); if (!k || g.halt || g.enc.defeat || !isMonsterKey(k) || isOut(g, k)) return; const H = hardy(g, k), row = H && H.heals && rowOf(k, pd); if (!row || !row.hp || !(row.hp.cur > 0)) return;
  const at = `${g.combats | 0}|${tidOf(g)}`, was = row.grit || {}; if (was.at === at || (!was.quelled && row.hp.cur >= row.hp.max)) return;
  const n = was.quelled ? 0 : Math.min(H.heals.n, row.hp.max - row.hp.cur); row.grit = { ...(was.spent ? { spent: true } : {}), at }; pd.save(); if (!n) return;
  const line = changeHp(t, g, k, 'heal', n, pd, true, null, true); if (line && g.pos[k] && !isLost(g.enc, k)) t.submit('g/elog', { text: line, ev: { k: 'heal', t: k, ...(healRule(g) === 'number' ? { n } : {}), x: line } });
}
