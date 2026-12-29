/* MD-150: breath weapons and other area actions of monsters (monsterInfo().areas, from the pack). Used once, they come back on a d6 at the start of one of the creature's turns.
   Which are spent is the DM's to know: it is kept on the creature's row of the tracker (`used`: {what: fight|turn}), never in the table's state. */
import { tidOf } from './encounter.js';
import { payActs } from './powers.js';

const loose = new Map();   // for a creature without a row
export const rowOf = (key, pd) => (((pd && pd.bag && pd.bag.init) || {}).rows || []).find(r => 'm:' + r.name === key);
const poolOf = a => a.pool || a.name, now = g => `${g.combats | 0}|${tidOf(g)}`;
const usedBy = (key, pd) => { const r = rowOf(key, pd); return (r ? r.used : loose.get(key)) || {}; };
function put(key, pd, used) { const r = rowOf(key, pd), any = Object.keys(used).length > 0; if (!r) return any ? loose.set(key, used) : loose.delete(key); if (any) r.used = used; else delete r.used; try { pd.save(); } catch {} }
const listOf = (key, pd) => key[0] === 'm' && pd && pd.monsterInfo ? ((pd.monsterInfo(key.slice(2).replace(/\s+\d+$/, '')) || {}).areas || []) : [];

/** The die at the start of the creature's turn: once a turn, however often it is asked. A new fight finds them all ready. */
export function regain(g, key, pd, rng = Math.random) {
  const used = usedBy(key, pd), at = now(g), next = {}; let changed = false; if (!Object.keys(used).length) return;
  for (const [what, when] of Object.entries(used)) {
    const a = listOf(key, pd).find(x => poolOf(x) === what); if (when === at) { next[what] = when; continue; }
    changed = true; if (a && when.split('|')[0] === at.split('|')[0] && 1 + Math.floor(rng() * 6) < a.back) next[what] = at;
  }
  if (changed) put(key, pd, next);
}
/** What it can use now: the shape of a spell with an area from one's own square (castplan.js, mappane.js). */
export const areasOf = (key, pd) => { const used = usedBy(key, pd); return listOf(key, pd).filter(a => used[poolOf(a)] === undefined).map(a => ({ name: a.name, kind: 'area', range: 0, level: 0, slots: [], shape: a.shape, size: a.size, ...(a.w ? { w: a.w } : {}), save: a.save, dc: a.dc, ...(a.damage ? { dmg: a.damage, type: a.type, half: !!a.half } : {}), ...(a.cond ? { cond: a.cond, again: !!a.again } : {}), what: poolOf(a) })); };
/** The action is spent, the table is told, and it is used up until the die brings it back. False when it cannot be. */
export function useArea(t, key, s, pd) {
  const g = t.view().game; if (!g.enc || g.enc.phase !== 'combat' || !payActs(g, key, 1) || !areasOf(key, pd).some(a => a.name === s.name) || !t.submit('g/cast', { key, name: s.name, time: 'action', level: 0, breath: true })) return false;
  put(key, pd, { ...usedBy(key, pd), [s.what]: now(g) }); return true;
}
/** What the template carries besides where it lies. */
export const areaSpell = (key, s) => ({ by: key, spell: s.name, save: s.save, dc: s.dc, ...(s.dmg ? { dmg: s.dmg, type: s.type, half: !!s.half } : {}), ...(s.cond ? { cond: s.cond, again: !!s.again } : {}) });
