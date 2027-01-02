/* Whose turn it is, which round, and who is out: small questions about the state that most of the table asks. A leaf (MD-266): it imports only the rule set, so that anything may import it.
   encounter.js, which changes this state, exports them too. */
import { rulesetOfTable } from '../rulesets/table.js';

export const isMonsterKey = k => typeof k === 'string' && k[0] === 'm';
/** Down, dying, stable or dead: such a creature neither blocks the way (its space is difficult ground, SRD: moving through an incapacitated creature) nor takes opportunity attacks. */
export const isOut = (g, k) => !!((g.enc && g.enc.down && g.enc.down[k]) || (g.dying && g.dying[k]));
/** PD-348.23: a foe the table has met and no longer sees. Its token is on the DM's device only; it keeps its place in the order and still counts as in the fight. */
export const isLost = (e, k) => !!(e && e.lost && e.lost[k]);
/** The id of the current turn, for per-turn bookkeeping (movement used, reactions): the encounter's round and turn in combat, else the legacy tracker's round and active row. */
export const tidOf = g => g.enc && g.enc.phase === 'combat' ? g.enc.round * 100 + g.enc.turn : g.proj ? g.proj.round * 100 + Math.max(0, g.proj.rows.findIndex(r => r.active)) : 0;
/** Does an offered reaction still wait for its answer? An opportunity attack for the turn it came up in; an answer to a blow (`spell`) for a round: the blow may have been the last thing in that turn (MD-293). */
export const standing = (g, o) => { const now = tidOf(g); return o.tid === now || (!!o.spell && o.tid < now && o.tid > now - 100); };
/** The round for once-per-round bookkeeping (reactions): the encounter's own round in combat, else the legacy tracker's. */
export const roundOf = g => g.enc && g.enc.phase === 'combat' ? g.enc.round : g.proj ? g.proj.round : 0;
/** Has this creature used its reaction? In a fight a reaction comes back at the start of the creature's own turn (passTurn clears the mark), not when the round changes (run 10 friction 012); with only the legacy tracker, once a round. */
export const reactionSpent = (g, k) => rulesetOfTable(g).turn.reactionSpent((g.reacted || {})[k], !!(g.enc && g.enc.phase === 'combat'), roundOf(g));
/** The key whose turn it is in combat, else null. */
export const activeKey = g => g.enc && g.enc.phase === 'combat' ? g.enc.order[g.enc.turn] || null : null;
