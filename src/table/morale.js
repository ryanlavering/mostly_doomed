/* MD-132 (owner, 2026-12-26): "monster groups often have a leader who is stronger. When the leader is defeated, the rest have a chance to flee." The numbers are the rule set's (threat.MORALE, threat.heads).
   The DM's device does it, for monsters the game plays: once a fight, as the leader falls, everyone of its side still up makes a save; who fails runs (`run` = the fight's number, on its row of the tracker; bots.js reads it as `routed`).
   Undead, constructs, oozes and the like fight on, and so does whoever cannot be frightened. */
import { warded } from './wards.js';
import { rulesetOfTable } from '../rulesets/table.js';
import { houseRule } from './allow.js';
import { isMonsterKey, isLost } from './encounter.js';
import { crNum } from '../map/scene.js';

const MINDLESS = /undead|construct|ooze|plant|elemental|swarm/, base = k => k.slice(2).replace(/\s+\d+$/, ''), KEY = t => 'md.table.morale.' + ((t.meta && t.meta.roomId) || 'x');
const done = new Map();   // room -> the fall already answered; in storage too, for a reload
const rowsOf = pd => (((pd && pd.bag && pd.bag.init) || {}).rows || []), rowOf = (k, pd) => rowsOf(pd).find(r => 'm:' + r.name === k);
/** The monsters of this fight, the fallen too: [key]. */
const band = g => [...new Set([...(g.enc.order || []), ...Object.keys(g.enc.down || {})])].filter(isMonsterKey);
/** Who leads a fight's monsters: the one clearly stronger than all the rest; '' when nobody is. `cr(key)`. */
export function headOf(g, cr) {
  const l = band(g).map(k => [k, cr(k)]).filter(x => Number.isFinite(x[1])).sort((a, b) => b[1] - a[1]); return l.length > 1 && rulesetOfTable(g).threat.heads(l[0][1], l[1][1]) ? l[0][0] : '';
}
/** Would it ever run? `info` = pd.monsterInfo. */
export const canLoseHeart = info => !!info && !MINDLESS.test(info.kind || '') && !(info.ignores || []).some(x => /frightened/i.test(x));
/** The number to meet: harder with half of them down. */
export const dcNow = g => { const M = rulesetOfTable(g).threat.MORALE, l = band(g); return M ? M.dc + (l.filter(k => (g.enc.down || {})[k]).length * 2 >= l.length ? M.half : 0) : 0; };
export const routed = (g, k, pd) => { const r = isMonsterKey(k) && rowOf(k, pd); return !!r && r.run === (g.combats | 0); };

/** Every tick on the DM's device. `auto`: the game plays the monsters. */
export function tickMorale(t, g, pd, auto) {
  if (!auto || g.halt || !g.enc || g.enc.phase !== 'combat' || !pd || !pd.monsterInfo || !pd.rollSave || houseRule(g, 'heart') === 'off') return;
  const M = rulesetOfTable(g).threat.MORALE, n = g.combats | 0, info = k => pd.monsterInfo(base(k)); if (!M || !Object.keys(g.enc.down || {}).some(isMonsterKey)) return;
  const head = headOf(g, k => { const i = info(k); return i ? crNum(i.cr) : NaN; }), row = head && rowOf(head, pd), fell = !!row && !!g.enc.down[head] && !!row.hp && row.hp.cur <= 0;   // one that ran away is no fallen leader
  let had = done.get(KEY(t)); if (had === undefined) try { had = localStorage.getItem(KEY(t)); } catch {}
  if (head && !g.enc.down[head] && had === `${n}|${head}`) { done.set(KEY(t), ''); had = ''; }   // the fall was taken back
  if (!fell || had === `${n}|${head}`) return;
  done.set(KEY(t), `${n}|${head}`); try { localStorage.setItem(KEY(t), `${n}|${head}`); } catch {}
  const dc = dcNow(g), ran = band(g).filter(k => k !== head && !g.enc.down[k] && rowOf(k, pd) && canLoseHeart(info(k)) && (r => r && r.ok && r.pass === false)(pd.rollSave(k.slice(2), M.save, { dc, why: 'their leader fell', ...(warded(g, k, { by: k, save: M.save, cond: 'frightened' }) ? { adv: true } : {}) })));
  if (!ran.length) return; for (const k of ran) rowOf(k, pd).run = n; pd.save();
  const seen = ran.filter(k => g.pos[k] && !isLost(g.enc, k)); if (!seen.length) return;   // nobody is told of one they cannot see
  const names = seen.map(k => k.slice(2)), who = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0], w = `${names.length > 1 ? 'lose' : 'loses'} heart and ${names.length > 1 ? 'run' : 'runs'}`;
  t.submit('g/elog', { text: `Their leader is down: ${who} ${w}.`, ev: seen.map(k => ({ k: 'cond', t: k, w: 'loses heart and runs' })) });
}
