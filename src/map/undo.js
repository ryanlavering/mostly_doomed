/* PD-348.16: undo and redo for what the DM paints (terrain, fog, secret doors). Pure, no DOM.
   One entry per stroke, kept as the cells that changed and not as a copy of the map: doors opened and ground discovered in play since then stay as they are.
   The history hangs on the map object itself, so another map (new, sample, restored) starts with an empty one. */
export const KEEP = 60;
const hist = new WeakMap();
export const historyOf = m => { let h = hist.get(m); if (!h) hist.set(m, h = {done: [], undone: [], open: null}); return h; };
const shot = m => ({cells: [...m.cells], fog: new Set(m.unrevealed || []), secret: new Set(m.secret || [])});
const moved = (a, b) => ({add: [...b].filter(x => !a.has(x)), del: [...a].filter(x => !b.has(x))});

/** Call before a stroke or a button that edits the map, and end() after it. */
export function begin(m) { historyOf(m).open = shot(m); }
/** Close the stroke; false when it changed nothing. */
export function end(m) {
  const h = historyOf(m), was = h.open; h.open = null; if (!was) return false;
  const cells = []; m.cells.forEach((k, i) => { if (k !== was.cells[i]) cells.push([i, was.cells[i], k]); });
  const fog = moved(was.fog, new Set(m.unrevealed || [])), secret = moved(was.secret, new Set(m.secret || []));
  if (!cells.length && !fog.add.length && !fog.del.length && !secret.add.length && !secret.del.length) return false;
  h.done.push({cells, fog, secret}); if (h.done.length > KEEP) h.done.shift(); h.undone = [];
  return true;
}
const patch = (list, add, del) => { const out = new Set(list || []); for (const x of del) out.delete(x); for (const x of add) out.add(x); return [...out]; };
/** `held(i, kind)`: true when cell i may not become `kind` (a token stands there); such a cell is left alone. Returns {ok, kept}: kept counts the cells left alone. */
function step(m, back, held) {
  const h = historyOf(m), from = back ? h.done : h.undone, e = from[from.length - 1]; if (!e) return {ok: false, kept: 0};
  let kept = 0; from.pop(); (back ? h.undone : h.done).push(e);
  for (const [i, a, b] of e.cells) { const want = back ? a : b, now = back ? b : a; if (m.cells[i] !== now) continue; if (held(i, want)) { kept++; continue; } m.cells[i] = want; }   // a cell changed since then (a door opened in play) keeps its new state
  m.unrevealed = back ? patch(m.unrevealed, e.fog.del, e.fog.add) : patch(m.unrevealed, e.fog.add, e.fog.del);
  m.secret = back ? patch(m.secret, e.secret.del, e.secret.add) : patch(m.secret, e.secret.add, e.secret.del);
  return {ok: true, kept};
}
export const undo = (m, held = () => false) => step(m, true, held);
export const redo = (m, held = () => false) => step(m, false, held);
/** Throw away a stroke that has just begun: a second finger came down, so it was a pinch. */
export function cancel(m) { if (!historyOf(m).open) return; const h = historyOf(m), later = h.undone; if (end(m)) { undo(m); } h.undone = later; }
