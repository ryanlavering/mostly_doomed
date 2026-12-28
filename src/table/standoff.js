/* MD-73: a fight in which neither side can get at the other (a foe in a corner behind the fallen, a gap too narrow for it) would go on for ever in Full auto. Pure.
   The DM's device keeps {n: which fight, at: the round now, any, act: the last event of each sort, r: the round it was seen in, ra} between ticks. After STILL rounds in which nobody did a thing, or PACING rounds of walking about, the foes give up and go.
   MD-146: 8 rounds of walking, not 15, and somebody who joins or takes a breath does not start the count again (a playtest stood still for 28 rounds). */
import { isMonsterKey } from './encounter.js';
export const STILL = 4, PACING = 8;
const IDLE = new Set(['talk', 'turn', 'vote', 'sight']), PACE = new Set(['move', 'guard', 'door', 'join', 'power', 'check']);
const last = (g, ok) => { const e = (g.events || []).findLast(x => ok(x.k)); return e ? e.id : ''; };
/** The next memory; `due` when it is time. */
export function standoff(was, g) {
  const e = g.enc; if (!e || e.phase !== 'combat' || e.defeat) return null;
  const any = last(g, k => !IDLE.has(k)), act = last(g, k => !IDLE.has(k) && !PACE.has(k)), same = was && was.n === e.n && e.round >= was.at;   // a round taken back starts the count again
  const r = same && was.any === any ? was.r : e.round, ra = same && was.act === act ? was.ra : e.round;
  return { n: e.n, at: e.round, any, act, r, ra, due: e.round - r >= STILL || e.round - ra >= PACING };
}
/** The foes on the board that are still up: they are the ones to go. */
export const quitters = g => Object.keys(g.pos).filter(k => isMonsterKey(k) && !g.enc.down[k]);
