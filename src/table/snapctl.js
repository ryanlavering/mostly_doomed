/* PD-348.10 S2: the DM device's side of encounter snapshots: where they are stored (this device only, per room), and how to capture and restore all three layers.
   Pure model: snapshot.js. Design: docs/design/encounter-snapshots.md. */
import { capture, addSnap, dropSnap, restoreOp } from './snapshot.js';
import { rawLocal, putRawLocal } from '../map/mappane.js';
import { nameOf } from './now.js';

const RULES = ['pd.table.los', 'pd.table.automon', 'pd.table.showmon'];
const room = t => (t.meta && t.meta.roomId) || 'x';
const skey = t => 'pd.table.snap.' + room(t);
const pdx = () => window.__pd;

export function loadStore(t) { try { const j = JSON.parse(localStorage.getItem(skey(t))); if (j && typeof j === 'object') return { initial: j.initial || null, final: j.final || null, snaps: Array.isArray(j.snaps) ? j.snaps : [] }; } catch {} return { initial: null, final: null, snaps: [] }; }
function saveStore(t, s) { try { localStorage.setItem(skey(t), JSON.stringify(s)); return true; } catch { return false; } }
export const clearStore = t => { try { localStorage.removeItem(skey(t)); } catch {} };

/** Capture the whole table now (public layer, the party's HP, the DM-local map record, the tracker, the local rules) and keep it. Returns the snapshot. */
export function captureNow(t, g, kind, label, auto = false) {
  const p = pdx(), rules = {};
  for (const k of RULES) { try { rules[k] = localStorage.getItem(k); } catch { rules[k] = null; } }
  const snap = capture(g, { kind, label, local: rawLocal(t), tracker: p && p.bag ? p.bag.init || null : null, rules, nameOf: k => nameOf(g, k), auto });
  saveStore(t, addSnap(loadStore(t), snap));
  return snap;
}
/** Put the table back as the snapshot had it: the DM-local record, tracker and rules here, then the public layer for everyone. */
export function restoreSnap(t, g, snap) {
  const p = pdx();
  putRawLocal(t, snap.local);
  for (const [k, v] of Object.entries(snap.rules || {})) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} }
  if (p && p.bag) { p.bag.init = snap.tracker ? JSON.parse(JSON.stringify(snap.tracker)) : { rows: [], turn: 0, round: 1 }; try { p.save(); } catch {} try { if (typeof p.renderLog === 'function') p.renderLog(); } catch {} }
  t.submit('g/restore', restoreOp(snap));
}
/** Start encounter: remember how it began, then start. */
export function startEncounter(t, g) { captureNow(t, g, 'initial'); t.submit('g/enc', {}); }
/** End encounter: this state is the final one; the editor opens on it. */
export function endEncounter(t, g) { captureNow(t, g, 'final'); t.submit('g/enc', { stop: true }); }
/** A snapshot at the start of each combat round (the DM's undo); one per round, the newest few kept. */
export function autoSnapshot(t, g) {
  const e = g.enc; if (!e || e.phase !== 'combat' || !(e.round >= 1)) return null;
  if (loadStore(t).snaps.some(x => x.auto && x.round === e.round)) return null;
  return captureNow(t, g, 'snap', `Start of round ${e.round}`, true);
}
export function deleteSnap(t, at) { saveStore(t, dropSnap(loadStore(t), at)); }
