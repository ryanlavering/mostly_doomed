/* MD-19: which of this member's characters holds the phone. The device's own business (sessionStorage), never an op.
   Screens ask here; with one character a phone it is simply that one. */
import { handOf, owns, entriesOf } from './owners.js';

const KEY = 'md.table.hand';
let wanted = null;
export function handCid() { if (wanted === null) { try { wanted = sessionStorage.getItem(KEY) || ''; } catch { wanted = ''; } } return wanted; }
export function setHandCid(cid) { wanted = cid || ''; try { sessionStorage.setItem(KEY, wanted); } catch { /* private mode */ } }
/** [id, entry] of the character in hand, or null. */
export const handPair = (g, me) => handOf(g, me, handCid());
export const handEntry = (g, me) => (handPair(g, me) || [])[1] || null;
export const handKey = (g, me) => { const e = handEntry(g, me); return e && e.card.cid ? 'c:' + e.card.cid : null; };
export const inHand = (g, me, key) => !!key && handKey(g, me) === key;
/** One of this member's characters that is not the one in hand: what is private to it is not shown now. */
export const putAway = (g, me, key) => !!key && entriesOf(g, me).length > 1 && owns(g, me, key) && !inHand(g, me, key);
