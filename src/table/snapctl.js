/* PD-348.10 S2: the DM device's side of encounter snapshots: where they are stored (this device only, per room), and how to capture and restore all three layers.
   Pure model: snapshot.js. Design: docs/design/encounter-snapshots.md. */
import { capture, addSnap, dropSnap, restoreOp, hpDeltas, sheetOf, sheetPatch } from './snapshot.js';
import { rawLocal, putRawLocal } from '../map/mappane.js';
import { nameOf } from './now.js';
import { host } from './host.js';
import { undoLoot } from './loot.js';
import { makeRoom } from './makeroom.js';

const RULES = ['md.table.los', 'md.table.automon', 'md.table.showmon'];
const room = t => (t.meta && t.meta.roomId) || 'x';
const skey = t => 'md.table.snap.' + room(t);

export function loadStore(t) { try { const j = JSON.parse(localStorage.getItem(skey(t))); if (j && typeof j === 'object') return { initial: j.initial || null, final: j.final || null, snaps: Array.isArray(j.snaps) ? j.snaps : [] }; } catch {} return { initial: null, final: null, snaps: [] }; }
function saveStore(t, s) {
  for (;;) {
    try { localStorage.setItem(skey(t), JSON.stringify(s)); return true; } catch {
      const i = s.snaps.findIndex(x => x.auto);   // MD-21: full: the oldest automatic one goes first, from what is being written too
      if (i >= 0) s = { ...s, snaps: s.snaps.filter((_, k) => k !== i) }; else if (!makeRoom()) return false;
    }
  }
}
export const clearStore = t => { try { localStorage.removeItem(skey(t)); } catch {} };

/** Capture the whole table now (public layer, the party's HP, the DM-local map record, the tracker, the local rules) and keep it. Returns the snapshot. */
export function captureNow(t, g, kind, label, auto = false) {
  const snap = captureSnap(t, g, label, kind, auto); saveStore(t, addSnap(loadStore(t), snap));
  return snap;
}
/** The same, not stored: the Undo's (PD-464). */
export function captureSnap(t, g, label, kind = 'snap', auto = false) {
  const pd = host(), rules = {};
  for (const k of RULES) { try { rules[k] = localStorage.getItem(k); } catch { rules[k] = null; } }
  const snap = capture(g, { kind, label, local: rawLocal(t), tracker: pd && pd.bag ? pd.bag.init || null : null, rules, nameOf: k => nameOf(g, k), auto });
  const seated = new Set(Object.keys(snap.party)); snap.sheets = Object.fromEntries(((pd && pd.bag && pd.bag.characters) || []).filter(c => seated.has(c.id)).map(c => [c.id, sheetOf(c)]));
  return snap;
}
/** Put the table back as the snapshot had it: the DM-local record, tracker and rules here, then the public layer for everyone. */
export function restoreSnap(t, g, snap, undo = null) {   // undo (PD-464): {ids, label, award, owner}: one step back; `owner` restores their own sheet
  const pd = host();
  try { pd && pd.dropUndo && pd.dropUndo(); } catch {}   // a sheet Undo from before the restore would undo the restore's characters
  if (!undo) { const st = loadStore(t); saveStore(t, { ...st, snaps: st.snaps.filter(x => !x.auto || x.at <= snap.at) }); }   // automatic snapshots of the play that is being undone would block the new ones
  putRawLocal(t, snap.local);
  for (const [k, v] of Object.entries(snap.rules || {})) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} }
  if (pd && pd.bag) { pd.bag.init = snap.tracker ? JSON.parse(JSON.stringify(snap.tracker)) : { rows: [], turn: 0, round: 1 }; try { pd.save(); } catch {} try { if (typeof pd.renderLog === 'function') pd.renderLog(); } catch {} }
  const mine = new Map(((pd && pd.charOps && pd.charOps.list && pd.charOps.list()) || []).map(c => [c.id, c])), remote = hpDeltas(g, snap).filter(d => !mine.has(d.cid) && !(undo && undo.owner && ((g.cards[undo.owner] || {}).card || {}).cid === d.cid));
  for (const [cid, want] of Object.entries(snap.party || {})) { const c = mine.get(cid); if (c && want.hp && c.hp && c.hp.cur !== want.hp.cur) { try { pd.charOps.hp(cid, 'set', want.hp.cur); } catch {} } }   // sheets on this device are set exactly (the public card of a seated character can lag); the rest get a one-tap card on their own device
  for (const [cid, was] of Object.entries(snap.sheets || {})) { const c = mine.get(cid) && pd.charOps.find(cid); if (!c) continue; try { const p = sheetPatch(c, was); if (Object.keys(p).length) pd.charOps.edit(cid, p); } catch (e) { console.warn('restore sheet', e); } }   // spell slots, class resources, weapons in hand, used items
  if (pd && pd.charOps) undoLoot(t, snap.at, pd);   // the reward is back on the map
  if (pd) { try { pd.save(); } catch {} try { pd.refreshSheet && pd.refreshSheet(); } catch {} }
  t.submit('g/restore', { ...restoreOp(snap), ...(undo ? { undo: { ids: undo.ids, label: undo.label, award: undo.award } } : {}) });
  for (const d of remote) t.submit('g/fx', { key: 'c:' + d.cid, ...(d.heal ? { heal: d.heal } : { dmg: d.dmg }), label: `${undo ? 'Taken back' : `Back to "${snap.label}"`}: ${d.heal ? 'heal ' + d.heal : 'take ' + d.dmg}` });   // after the restore, so the token is on the board
}
/** Start encounter: remember how it began, then start. */
export function startEncounter(t, g) { captureNow(t, g, 'initial'); t.submit('g/enc', {}); }
/** End encounter: this state is the final one; the editor opens on it. */
export function endEncounter(t, g) { captureNow(t, g, 'final'); t.submit('g/enc', { stop: true }); }
/** Which fight a snapshot belongs to: round 1 of the second fight is not round 1 of the first. */
const fightOf = s => ((s.pub || {}).enc || {}).n | 0;
/** A snapshot at the start of each combat round (the DM's undo); one per round, the newest few kept. */
export function autoSnapshot(t, g) {
  const e = g.enc; if (!e || e.phase !== 'combat' || !(e.round >= 1)) return null;
  if (loadStore(t).snaps.some(x => x.auto && x.round === e.round && fightOf(x) === (e.n | 0))) return null;
  return captureNow(t, g, 'snap', `Start of round ${e.round}`, true);
}
export function deleteSnap(t, at) { saveStore(t, dropSnap(loadStore(t), at)); }
/** The newest automatic round snapshot (the DM's way back from a wipe), else the start of the encounter. */
export function lastRoundSnap(t) { const n = ((t.view().game || {}).enc || {}).n | 0, st = loadStore(t), autos = st.snaps.filter(x => x.auto && fightOf(x) === n); return autos[autos.length - 1] || st.initial || null; }
