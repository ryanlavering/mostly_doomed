/* MD-21: the device's storage is full. Give up what is missed least, one thing at a call, so that the write can be tried again: the oldest automatic snapshot
   (never one made by hand, nor how an encounter began or ended), then the record of the place left longest ago (journey.js lays it out anew). Says whether anything went. */
const SNAP = 'md.table.snap.', WORLD = 'md.table.world.';
const read = (s, k) => { try { return JSON.parse(s.getItem(k)); } catch { return null; } };
export function makeRoom(storage = globalThis.localStorage) {
  try {
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    const oldest = (prefix, list) => keys.filter(k => k.startsWith(prefix)).flatMap(k => { const v = read(storage, k); return list(v).map(x => ({ k, v, ...x })); }).sort((a, b) => a.at - b.at)[0];
    const snap = oldest(SNAP, v => ((v && v.snaps) || []).filter(x => x.auto).map(x => ({ at: x.at, x })));
    if (snap) { storage.setItem(snap.k, JSON.stringify({ ...snap.v, snaps: snap.v.snaps.filter(x => x !== snap.x) })); return true; }
    const rec = oldest(WORLD, v => Object.entries((v && v.recs) || {}).map(([id, r]) => ({ at: r.left || 0, id })));
    if (rec) { delete rec.v.recs[rec.id]; storage.setItem(rec.k, JSON.stringify(rec.v)); return true; }
  } catch {}
  return false;
}
