/* MD-171: monsters that have not noticed the party (flight.js, `quiet`). Pure, and without imports: the turn order, the map and the bots all ask.
   While the party makes up its mind or creeps by, none of them acts. When it attacks instead they are caught off guard: each loses its first turn, and has no reaction before it is over (surprise, SRD 5.1). */
export const creeping = g => !!(g.flight && g.flight.quiet && g.flight.st === 'flee');
export function unaware(g, k) {
  const f = g.flight, e = g.enc; if (!f || !f.quiet || k[0] !== 'm' || !e || e.phase !== 'combat') return false;
  if (f.st === 'ask' || f.st === 'flee') return true;
  const i = e.order.indexOf(k); return f.st === 'stand' && e.round === 1 && (i < 0 || i >= e.turn);
}
