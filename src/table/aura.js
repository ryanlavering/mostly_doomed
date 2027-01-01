/* MD-166: what comes from being near a creature, by its rules (threat.auras): a ghast's stench, a medusa's eyes, the dread of a dragon. A save is laid on the table as a turn begins, and resolves itself like the save against a bite (castrun.js).
   Who was asked and who is spared is kept in g.enc.auras (stance.js auraMet), so an undo or a reload asks nobody twice. Only creatures the players can see: anything else would give them away. */
import { kindName } from './kinds.js';   // MD-285
import { rulesetOfTable } from '../rulesets/table.js';
import { isMonsterKey, isLost, isOut, activeKey, tidOf, visibleMonsters } from './encounter.js';
import { gap, clear, distOf } from './range.js';
import { condsIn, helpless } from './stance.js';
import { marksOn } from './conds.js';
import { unaware } from './quiet.js';   // MD-171: no dread and no gaze from one that has not noticed them
import { areaFor } from './burst.js';

const ofThem = (g, m) => rulesetOfTable(g).threat.auras(kindName(g, m));
/** Who has to save now, and against what: [{key, by, aura}]. Pure. */
export function aurasDue(g) {
  const k = activeKey(g), out = []; if (!k || !g.map) return out; const at = `${g.combats | 0}|${tidOf(g)}`, spared = `${g.combats | 0}|spared`, foes = visibleMonsters(g).filter(m => !isOut(g, m) && !isLost(g.enc, m) && g.pos[m]);
  const party = Object.keys(g.pos).filter(o => !isMonsterKey(o) && !isOut(g, o) && g.enc.order.includes(o));
  for (const by of foes) {
    const A = ofThem(g, by); if (!A || ((A.own || A.sight) && unaware(g, by)) || (A.own ? k !== by : isMonsterKey(k)) || (A.awake && helpless(g, by)) || (A.sight && condsIn(g, by).includes('blinded'))) continue;
    for (const key of A.own ? party : party.filter(o => o === k)) {
      const aura = `${A.name}|${by}`, was = ((g.enc.auras || {})[key] || {})[aura], has = condsIn(g, key); if (was === at || was === spared || gap(g.pos[key], g.pos[by], distOf(g)) > A.r) continue;
      if (A.sight && (has.includes('blinded') || !clear(g.map, g.pos[key], g.pos[by], distOf(g)))) continue;
      const mark = marksOn(g, key)[A.cond]; if ((mark && mark.src === A.name && mark.by === by) || (A.then && has.includes(A.then))) continue;   // it has them already
      if (A.again && A.spares && was && was.startsWith(`${g.combats | 0}|`)) continue;   // the fear is over: so is its hold
      out.push({ key, by, aura });
    }
  }
  return out;
}
/** On the DM's device: lay them. True when there were any. */
export function layAuras(t, g) {
  let any = false;
  for (const { key, by, aura } of aurasDue(g)) { const { name, save, dc, cond, again, brief, then, fast, spares } = ofThem(g, by); if (t.submit('g/tpl', { ...areaFor(g.pos[key], { r: 0 }), by, spell: name, save, dc, on: key, cond, again: !!again, brief: !!brief, ...(then ? { then } : {}), ...(fast ? { fast } : {}), aura, spares: !!spares, auto: true })) any = true; }
  return any;
}
