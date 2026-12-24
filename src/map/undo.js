/* PD-348.16, PD-458: undo and redo for everything the DM does in map edit mode: terrain, fog, secret doors, entries, tokens, picture, locks, and a new or loaded map. Pure, no DOM.
   One entry per stroke, kept as what changed and not as a copy of the map: doors opened and ground discovered in play since then stay as they are.
   The history hangs on the map object itself; a new or loaded map replaces its contents in place (swap), so that too can be taken back. */
export const KEEP = 60;
const hist = new WeakMap();
export const historyOf = m => { let h = hist.get(m); if (!h) hist.set(m, h = {done: [], undone: [], open: null}); return h; };
const WHOLE = ['entries', 'feats', 'bg', 'lockDc', 'lockDcs', 'label', 'mood', 'hiddenRows', 'autoPlaced', 'losSeen', 'wantSight'], KEYED = ['draft', 'staged'];   // compared as one value; key by key
const str = v => v === undefined ? '' : JSON.stringify(v), val = s => s === '' ? undefined : JSON.parse(s);
const flat = m => { const out = {}; for (const f of WHOLE) out[f] = str(m[f]); for (const f of KEYED) for (const [k, v] of Object.entries(m[f] || {})) out[f + ' ' + k] = str(v); return out; };
const shot = m => ({cells: [...m.cells], fog: new Set(m.unrevealed || []), secret: new Set(m.secret || []), rest: flat(m)});
const moved = (a, b) => ({add: [...b].filter(x => !a.has(x)), del: [...a].filter(x => !b.has(x))});

/** Call before a stroke or a button that edits the map, and end() after it. */
export function begin(m) { historyOf(m).open = shot(m); }
/** Close the stroke; false when it changed nothing. */
export function end(m) {
  const h = historyOf(m), was = h.open; h.open = null; if (!was) return false;
  const cells = []; m.cells.forEach((k, i) => { if (k !== was.cells[i]) cells.push([i, was.cells[i], k]); });
  const fog = moved(was.fog, new Set(m.unrevealed || [])), secret = moved(was.secret, new Set(m.secret || []));
  const now = flat(m), rest = [...new Set([...Object.keys(was.rest), ...Object.keys(now)])].map(k => [k, was.rest[k] ?? '', now[k] ?? '']).filter(([, a, b]) => a !== b);
  if (!cells.length && !fog.add.length && !fog.del.length && !secret.add.length && !secret.del.length && !rest.length) return false;
  keep(h, {cells, fog, secret, rest});
  return true;
}
const keep = (h, e) => { h.done.push(e); if (h.done.length > KEEP) h.done.shift(); h.undone = []; };
const replace = (m, rec) => { for (const k of Object.keys(m)) delete m[k]; Object.assign(m, structuredClone(rec)); };
/** Another map takes this one's place (new, loaded, sample, rolled): one step, taken back whole. */
export function swap(m, next) { const a = structuredClone({...m}); replace(m, next); keep(historyOf(m), {swap: [a, structuredClone({...m})]}); }
export const reset = m => { hist.delete(m); };
/** Put back one of the other fields, unless something else has changed it since. */
function put(m, k, from, to) {
  const [f, key] = [k.split(' ')[0], k.includes(' ') ? k.slice(k.indexOf(' ') + 1) : null];
  if (str(key === null ? m[f] : (m[f] || {})[key]) !== from) return;
  if (key === null) { if (to === '') delete m[f]; else m[f] = val(to); return; }
  const o = {...(m[f] || {})}; if (to === '') delete o[key]; else o[key] = val(to); m[f] = o;
}
const patch = (list, add, del) => { const out = new Set(list || []); for (const x of del) out.delete(x); for (const x of add) out.add(x); return [...out]; };
/** `held(i, kind)`: true when cell i may not become `kind` (a token stands there); such a cell is left alone. Returns {ok, kept}: kept counts the cells left alone. */
function step(m, back, held) {
  const h = historyOf(m), from = back ? h.done : h.undone, e = from[from.length - 1]; if (!e) return {ok: false, kept: 0};
  let kept = 0; from.pop(); (back ? h.undone : h.done).push(e);
  if (e.swap) { replace(m, e.swap[back ? 0 : 1]); return {ok: true, kept}; }
  for (const [k, a, b] of e.rest) put(m, k, back ? b : a, back ? a : b);
  for (const [i, a, b] of e.cells) { const want = back ? a : b, now = back ? b : a; if (m.cells[i] !== now) continue; if (held(i, want)) { kept++; continue; } m.cells[i] = want; }   // a cell changed since then (a door opened in play) keeps its new state
  m.unrevealed = back ? patch(m.unrevealed, e.fog.del, e.fog.add) : patch(m.unrevealed, e.fog.add, e.fog.del);
  m.secret = back ? patch(m.secret, e.secret.del, e.secret.add) : patch(m.secret, e.secret.add, e.secret.del);
  return {ok: true, kept};
}
export const undo = (m, held = () => false) => step(m, true, held);
export const redo = (m, held = () => false) => step(m, false, held);
/** Throw away a stroke that has just begun: a second finger came down, so it was a pinch. */
export function cancel(m) { if (!historyOf(m).open) return; const h = historyOf(m), later = h.undone; if (end(m)) { undo(m); } h.undone = later; }
