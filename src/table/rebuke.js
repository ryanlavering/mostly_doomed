/* Hellish Rebuke (owner, 2027-01-01: pact slots were never spent): whoever is hurt by a foe they can see within 60 ft may answer with fire, for their reaction and a slot (SRD 5.1).
   Pure; the device's side is rebukerun.js. The device that has the sheet knows whether they can, so it makes the offer: g/rebuke {key, by, ev: the blow's event}. The offer stands among the reactions (g.oa, with `spell`): whoever struck waits, bots answer by themselves, a person is asked. g/react takes it. */
import { mayReact } from './offturn.js';
import { condsIn, stanceOf } from './stance.js';
import { gap, clear, distOf } from './range.js';
import { tidOf, standing } from './turns.js';

export const REBUKE = 'Hellish Rebuke', FAR = 60;
export const BLOWS = new Set(['hit', 'crit', 'shot']);
/** May `key` answer the blow `ev`? */
export function canRebuke(g, key, by, ev) {
  const e = (g.events || []).find(x => x.id === ev), a = g.pos[key], b = g.pos[by]; if (!e || !BLOWS.has(e.k) || e.a !== by || e.t !== key || !(e.n > 0) || !a || !b || key[0] !== 'c' || by[0] !== 'm') return false;
  return mayReact(g, key) && !(g.enc.down || {})[by] && !condsIn(g, key).includes('blinded') && !condsIn(g, by).includes('invisible') && stanceOf(g, by).hide === undefined && gap(a, b, distOf(g)) <= FAR && (!g.map || clear(g.map, a, b, distOf(g)));
}
export function reduceRebuke(g, op, h) {   // h: {dm, owns}
  switch (op.k) { case 'g/rebuke': return offerOf(g, op, h); default: return undefined; }
}
function offerOf(g, op, h) {
  const d = op.d && typeof op.d === 'object' ? op.d : {}, tid = tidOf(g); if (typeof d.key !== 'string' || typeof d.by !== 'string' || !(op.a === h.dm || h.owns(g, op.a, d.key)) || !canRebuke(g, d.key, d.by, d.ev) || (g.oa || []).some(o => o.spell && o.reactor === d.key && standing(g, o))) return g;
  return { ...g, oa: [...(g.oa || []).filter(o => standing(g, o)), { id: `${op.a}:${op.s}:${d.key}`, reactor: d.key, mover: d.by, tid, spell: REBUKE }].slice(-20) };
}
