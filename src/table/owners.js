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
/** Who should have the phone next: `list` = [{cid, asks: answers waiting on them, turn: it is their turn}], `hand` = who has it. null = nobody else.
 *  Whoever holds it answers first; then another who is asked something; then, once the holder has nothing and it is not their turn, whose turn it is. */
export function nextHolder(list, hand) {
  const mine = list.find(x => x.cid === hand) || {};
  if (mine.asks) return null;
  const asked = list.find(x => x.cid !== hand && x.asks);
  if (asked) return asked.cid;
  return mine.turn ? null : (list.find(x => x.cid !== hand && x.turn) || {}).cid || null;
}
