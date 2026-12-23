/* PD-362: a yes/no question any member can put to the table. Pure (no DOM).
   g.vote = null | {id, q, by, open, votes: {uid: 'yes'|'no'}}   one at a time; a vote never changes anything else. Bots (characters flagged bot-played) neither ask nor vote. */
import { tell } from './events.js';
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
export const Q_MAX = 140;
const plain = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';
const isBotUid = (g, u) => !!(g.cards && g.cards[u] && g.cards[u].bot);
/** Who may ask or vote: an active member whose character is not played by a bot. */
export const mayVote = (g, ctx, u) => !!ctx.isActive(u) && !isBotUid(g, u);
/** Live tally: only votes from people who may still vote count. */
export function tally(g, ctx, v = g.vote) {
  const yes = [], no = [];
  if (v) for (const [u, x] of Object.entries(v.votes || {})) if (mayVote(g, ctx, u)) (x === 'yes' ? yes : no).push(u);
  return {yes: yes.length, no: no.length, voters: [...yes, ...no]};
}

export function reduceVote(g, op, ctx, h) {   // h: {dm}
  const d = isObj(op.d) ? op.d : {}, a = op.a, isDM = a === h.dm;
  switch (op.k) {
    case 'g/ask': {   // anyone at the table asks a yes/no question; one open question at a time
      const q = plain(d.q, Q_MAX);
      if (!q || !mayVote(g, ctx, a) || (g.vote && g.vote.open)) return g;
      return {...g, vote: {id: a + ':' + op.s, q, by: a, open: true, votes: {}}};
    }
    case 'g/vote': {   // one vote per member, changeable until the question is closed
      const v = g.vote;
      if (!v || !v.open || d.id !== v.id || !['yes', 'no'].includes(d.v) || !mayVote(g, ctx, a) || v.votes[a] === d.v) return g;
      return {...g, vote: {...v, votes: {...v.votes, [a]: d.v}}};
    }
    case 'g/vclose': {   // the asker or the DM closes it; later the same people dismiss the result. A vote changes nothing else.
      const v = g.vote;
      if (!v || d.id !== v.id || !(isDM || a === v.by)) return g;
      if (v.open) { const c = tally(g, ctx, v); const line = `Vote: “${v.q.slice(0, 90)}” Yes ${c.yes}, No ${c.no}.`; return tell({...g, vote: {...v, open: false}}, line, {k: 'vote', w: line}); }   // the result outlives the card (run 8)
      return d.dismiss === true ? {...g, vote: null} : g;
    }
    default: return undefined;
  }
}
