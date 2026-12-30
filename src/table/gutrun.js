/* MD-186: what goes on inside a monster that swallowed somebody (gullet.js), on the DM's device: the acid as its turn begins, the damage done to it from within, and its save at the end of that turn or up they come.
   On the tracker row, `gut`: {acid: the turn it was last dealt, at: a turn, n: the damage from inside on that turn}. */
import { activeKey, isOut, tidOf } from './encounter.js';
import { soakOf } from './powers.js';
import { rollDice } from './botrun.js';
import { changeHp } from './hppane.js';
import { nameOf } from './now.js';
import { insideOf } from './gullet.js';
import { swallowsOf } from './conds.js';
import { castAt } from './castrun.js';

const rowOf = (k, pd) => (((pd && pd.bag && pd.bag.init) || {}).rows || []).find(r => 'm:' + r.name === k);
const now = g => `${g.combats | 0}|${tidOf(g)}`;
/** `n` damage by `by` landed on `target`: it counts when it came from inside. */
export function gutHurt(g, by, target, n, pd) {
  const row = n > 0 && by && ((g.pos || {})[by] || {}).in === target && rowOf(target, pd); if (!row) return;
  const w = row.gut || {}; row.gut = { ...w, at: now(g), n: (w.at === now(g) ? w.n || 0 : 0) + n }; pd.save();
}
/** Every tick on the DM's device, before the bots move. */
export function tickGut(t, g, pd, rng = Math.random) {
  if (!pd || g.halt || !g.enc || g.enc.phase !== 'combat' || g.enc.defeat) return;
  for (const by of new Set(Object.values(g.pos).map(p => p.in).filter(Boolean))) {
    const S = swallowsOf(g, by), row = rowOf(by, pd); if (!S || !row || isOut(g, by)) continue; const w = row.gut || {};
    if (w.n && w.at !== now(g)) {   // that turn is over
      row.gut = { ...(w.acid ? { acid: w.acid } : {}) }; pd.save();
      if (S.out && w.n >= S.out.n && pd.rollSave) { const o = { dc: S.out.dc, why: 'to keep it down' }; let r = pd.rollSave(by.slice(2), 'con', o); if (!(r && r.ok)) r = pd.rollSave(by.slice(2).replace(/\s+\d+$/, ''), 'con', o); if (r && r.ok && !r.pass) { t.submit('g/spit', { key: by }); continue; } }
    }
    if (activeKey(g) !== by || (row.gut || {}).acid === now(g)) continue;
    row.gut = { ...row.gut, acid: now(g) }; pd.save();
    for (const k of insideOf(g, by)) {
      if (g.pos[k].at === tidOf(g) || ((g.dying || {})[k] || {}).st === 'dead') continue;
      if (S.start) { castAt(t, { by, spell: 'Engulf', save: S.start.save, dc: S.start.dc, dmg: S.dmg, type: S.type, half: false }, [k], rollDice(S.dmg, rng)); continue; }   // MD-187
      let n = rollDice(S.dmg, rng); const r = pd.damageFor && k[0] === 'c' ? pd.damageFor(soakOf(g, k), n, S.type, {}) : null; if (r) n = r.applied;
      const x = `${nameOf(g, k)} takes ${n} ${S.type}${r && r.why ? ` (${r.why})` : ''} inside ${by.slice(2)}`;
      t.submit('g/elog', { text: `${x}.`, ev: { k: 'hurt', a: by, t: k, n, x } }); if (n > 0) changeHp(t, t.view().game, k, 'damage', n, pd, true, null, true);
    }
  }
}
