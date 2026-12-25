/* MD-19: which of this member's characters holds the phone. The device's own business (sessionStorage), never an op.
   Screens ask here; with one character a phone it is simply that one. */
import { handOf, owns, entriesOf } from './owners.js';

const KEY = 'md.table.hand';
let wanted = null;
export function handCid() { if (wanted === null) { try { wanted = sessionStorage.getItem(KEY) || ''; } catch { wanted = ''; } } return wanted; }
export function setHandCid(cid) { wanted = cid || ''; try { sessionStorage.setItem(KEY, wanted); } catch { /* private mode */ } }
/** What `run()` says with `cid` in hand: what would wait on that one. */
export function asHand(cid, run) { const was = handCid(); wanted = cid; try { return run(); } finally { wanted = was; } }
/** [id, entry] of the character in hand, or null. */
export const handPair = (g, me) => handOf(g, me, handCid());
export const handEntry = (g, me) => (handPair(g, me) || [])[1] || null;
export const handKey = (g, me) => { const e = handEntry(g, me); return e && e.card.cid ? 'c:' + e.card.cid : null; };
export const inHand = (g, me, key) => !!key && handKey(g, me) === key;
/** One of this member's characters that is not the one in hand: what is private to it is not shown now. */
export const putAway = (g, me, key) => !!key && entriesOf(g, me).length > 1 && owns(g, me, key) && !inHand(g, me, key);
/** The sheets this screen does not open: those of the others on this phone. Set as the screen is drawn, for the names that open a sheet. */
let shut = new Set();
export function setShut(g, me, isDM) { shut = new Set(isDM ? [] : entriesOf(g, me).map(([, e]) => e.card.cid).filter(cid => putAway(g, me, 'c:' + cid))); }
export const isShut = cid => shut.has(cid);
