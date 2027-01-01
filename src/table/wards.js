/* MD-162: what helps a monster with its saves, by its rules (threat.wards): Magic Resistance, being Brave and the like (advantage), and Legendary Resistance (a failed save is a passed one, a few times a day).
   Only the DM's device asks: it rolls the monsters' saves. On the tracker row, `sure`: how many it has used; that is never shared, players read only that it shrugged one off. */
import { kindName } from './kinds.js';   // MD-285
import { rulesetOfTable } from '../rulesets/table.js';
import { isMonsterKey, isOut } from './encounter.js';
import { gap, distOf } from './range.js';

const wards = (g, k) => (isMonsterKey(k) && rulesetOfTable(g).threat.wards(kindName(g, k))) || null;
/** MD-192: what a friend close by helps it against: a ghast its ghouls. */
const lent = (g, k) => !isMonsterKey(k) || !(g.pos || {})[k] ? [] : Object.keys(g.pos).filter(o => o !== k && isMonsterKey(o) && !isOut(g, o)).flatMap(o => { const W = wards(g, o), L = W && W.lends; return L && L.to.includes(k.slice(2).replace(/\s+\d+$/, '')) && gap(g.pos[o], g.pos[k], distOf(g)) <= L.r ? W.against : []; });
/** Is the area `x` (g.tpl) a spell or the like? What a hero, an ally or the DM's own hand lays is; a monster's breath, hit or death burst is not. */
const magical = x => !x.burst && !(x.by && isMonsterKey(x.by));
/** Does `k` save with advantage against `x`: {by, burst, save, type, cond, leaves, boon}? */
export function warded(g, k, x) {
  const what = [x.cond, x.leaves, x.boon, (x.type === 'poison' || x.cond === 'poisoned' || x.leaves === 'poisoned') && 'poison'];
  if (lent(g, k).some(w => what.includes(w))) return true;
  const W = wards(g, k); if (!W) return false;
  if (W.magic && magical(x) && (W.magic === true || W.magic.includes(x.save))) return true;
  return (W.against || []).some(w => what.includes(w));
}
/** A failed save `r` turned into a passed one, if it has that left and it is worth it: against a condition always, against damage alone when that spares it an eighth of its hit points or its life. `avg(dice)`: what a roll not made yet comes to on average. */
export function sureSave(g, k, x, r, pd, avg) {
  const W = r && r.ok && r.pass === false && wards(g, k), row = W && W.sure && (((pd && pd.bag && pd.bag.init) || {}).rows || []).find(y => 'm:' + y.name === k);
  if (!row || (row.sure | 0) >= W.sure) return r;
  const skip = r.ignores || [], bad = [x.cond, x.leaves, x.boon, x.prone && 'prone', x.destroy && 'destroyed'].some(c => c && !skip.includes(c)), n = x.dmg ? x.n ?? avg(x.dmg) : 0, spared = x.half ? n - Math.floor(n / 2) : n, hp = row.hp;
  if (!bad && !(hp && spared > 0 && (spared >= hp.max / 8 || (n >= hp.cur && n - spared < hp.cur)))) return r;
  row.sure = (row.sure | 0) + 1; pd.save(); return { ...r, pass: true, sure: true };
}
