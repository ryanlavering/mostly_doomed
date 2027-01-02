/* MD-129 (docs/design/guests.md): guests at a running game, the shared state. Pure. A guest holds a hero from g/sit to g/stand; at every other moment the bots have it, so somebody always plays it.
   g.own = true while the table's device says it runs itself (a Just me game): only then can a guest take a hero. Absent otherwise. The sheet is never here: it goes by whisper (guestpane.js). */
import { holdsNone, uidOf, guestly } from './owners.js';
import { isGone } from './dead.js';
import { tell } from './events.js';

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
/** `cards` with the entry `id` replaced, in the same place. */
const swap = (cards, id, to, entry) => Object.fromEntries(Object.entries(cards).map(([k, v]) => k === id ? [to, entry] : [k, v]));
/** The guest's entry `id` as the seat again, played by a bot; token, place, turn order and HP are under the character's key and stay. */
export function standDown(cards, id) {
  const { guest: _g, bot: _b, ...e } = cards[id];
  return swap(cards, id, 'bot:' + String(e.card.cid).slice(0, 30), { ...e, away: false, seat: true, bot: true });
}
export function reduceGuests(g, op, ctx) {   // ctx: {dm}
  const d = isObj(op.d) ? op.d : {}, a = op.a, dm = ctx.dm, cid = String(d.cid || '').slice(0, 40);
  switch (op.k) {
    case 'g/own': {
      if (a !== dm || !!g.own === (d.on === true)) return g;
      const { own: _o, ...rest } = g; return d.on === true ? { ...g, own: true } : rest;
    }
    case 'g/sit': {   // by a member, for a hero a bot plays; the first in fold order has it
      const seat = Object.entries(g.cards).find(([, c]) => !c.away && c.seat && c.bot && c.card.cid === cid);
      if (!g.own || !cid || !seat || a === dm || !holdsNone(g, a) || isGone(g, 'c:' + cid)) return g;
      const { seat: _s, bot: _b, ...e } = seat[1], { [a]: _was, ...others } = g.cards;   // an entry of theirs that is away (an earlier character of their own) makes room
      return tell({ ...g, cards: swap({ ...others, [seat[0]]: seat[1] }, seat[0], a, { ...e, guest: true }) }, `${String(d.who || '').slice(0, 24) || 'A guest'} takes over ${e.card.name}.`);
    }
    case 'g/stand': {   // the guest, or the DM for them. A borrowed hero goes back to the bots; one they brought goes away with them
      const hit = Object.entries(g.cards).find(([id, c]) => !c.away && c.card.cid === cid && guestly(g, c) && (a === dm || a === uidOf(id, c))); if (!hit) return g;
      const [id, c] = hit;
      return c.guest ? tell({ ...g, cards: standDown(g.cards, id) }, `The bots play ${c.card.name} again.`) : tell({ ...g, cards: { ...g.cards, [id]: { ...c, away: true } } }, `${c.card.name} has left.`);
    }
    case 'g/lodge': {   // MD-258: the DM's device, once it has the sheet: a guest's own hero stays with the party, and the bots play them
      const hit = a === dm && g.own && Object.entries(g.cards).find(([, c]) => !c.away && !c.guest && c.card.cid === cid && guestly(g, c)), id = 'bot:' + cid.slice(0, 30); if (!hit || isGone(g, 'c:' + cid)) return g;
      const { of: _o, bot: _b, ...e } = hit[1]; if (g.cards[id] && id !== hit[0]) return g;
      return tell({ ...g, cards: swap(g.cards, hit[0], id, { ...e, seat: true, bot: true }) }, `${e.card.name} stays with the party.`);
    }
    default: return undefined;
  }
}
