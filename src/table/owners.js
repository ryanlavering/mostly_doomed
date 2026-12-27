/* MD-19: whose character is whose (docs/design/one-phone-two-players.md). Pure.
   A member's first character is g.cards[uid]; each further one of the same phone is g.cards['also:' + cid] with `of: uid`. A DM's seat ('bot:' + cid) has no member.
   Every "is it mine" goes through here (tests/table-owners.spec.mjs greps for comparisons made by hand). */
export const ALSO_MAX = 3;   // characters a member may have besides the first
export const alsoId = cid => 'also:' + cid;
/** The member an entry belongs to. */
export const uidOf = (id, e) => (e && e.of) || id;
export const keyOf = e => e && e.card && e.card.cid ? 'c:' + e.card.cid : null;
/** An entry whose character has since gone to somebody else (the DM's release): it is nobody's any more. */
const lost = (g, uid, e) => !!(e.away && e.card && e.card.cid && (((g.released || {})[e.card.cid] || uid) !== uid || Object.values(g.cards).some(x => x !== e && !x.away && x.card.cid === e.card.cid)));
/** A member's entries as [id, entry], the first card first. */
export function entriesOf(g, uid) {
  const cards = (g && g.cards) || {}, first = firstOf(g, uid) ? [[uid, cards[uid]]] : [];
  return [...first, ...Object.entries(cards).filter(([, e]) => e.of === uid)].filter(([, e]) => !lost(g, uid, e));
}
export const firstOf = (g, uid) => { const e = ((g && g.cards) || {})[uid]; return e && !e.of ? e : null; };
/** All character keys of a member, the first card first. */
export const minesOf = (g, uid) => entriesOf(g, uid).map(([, e]) => keyOf(e)).filter(Boolean);
export const owns = (g, uid, key) => !!key && entriesOf(g, uid).some(([, e]) => keyOf(e) === key);
/** Is this very entry one of the member's (the panes that decide by entry, not by character)? */
export const isMine = (g, uid, entry) => !!entry && entriesOf(g, uid).some(([, e]) => e === entry);
export const ownersOf = (g, key) => [...new Set(Object.entries((g && g.cards) || {}).filter(([, e]) => keyOf(e) === key).map(([id, e]) => uidOf(id, e)))];
/** The entry a phone shows: the one asked for if it is still this member's and here, else the first that is here and played by a person, else the first. */
export function handOf(g, uid, cid = '') {
  const all = entriesOf(g, uid), here = all.filter(([, e]) => !e.away);
  return here.find(([, e]) => e.card.cid === cid) || here.find(([, e]) => !e.bot) || here[0] || all[0] || null;
}
/* MD-129 (docs/design/guests.md): a guest plays one of the table's heroes for a while. Their entry carries `guest: true`; it is their first card, and no seat. */
export const guestEntry = (g, uid) => { const e = firstOf(g, uid); return e && e.guest && !e.away ? e : null; };
/** [member, entry] of every hero a guest holds. */
export const guestsOf = g => Object.entries((g && g.cards) || {}).filter(([, e]) => e.guest && !e.away);
/** Is this a guest's character: a borrowed hero, or, at a table that runs itself, one that somebody other than the DM brought? Nothing the table does by itself waits for these. */
export const guestly = (g, e) => !!e.guest || (!!g.own && !e.seat && !!g.dm && e !== g.cards[g.dm] && e.of !== g.dm);
export const isGuests = (g, key) => Object.values((g && g.cards) || {}).some(e => !e.away && guestly(g, e) && keyOf(e) === key);
/** Nothing here is this member's: they are watching. */
export const holdsNone = (g, uid) => !entriesOf(g, uid).some(([, e]) => !e.away);
/** Who should have the phone next: `list` = [{cid, asks: answers waiting on them, turn: it is their turn}], `hand` = who has it. null = nobody else.
 *  Whoever holds it answers first; then another who is asked something; then, once the holder has nothing and it is not their turn, whose turn it is. */
export function nextHolder(list, hand) {
  const mine = list.find(x => x.cid === hand) || {};
  if (mine.asks) return null;
  const asked = list.find(x => x.cid !== hand && x.asks);
  if (asked) return asked.cid;
  return mine.turn ? null : (list.find(x => x.cid !== hand && x.turn) || {}).cid || null;
}
