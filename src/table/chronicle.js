/* MD-263: the lasting record of a game (docs/design/chronicle.md): what this device saw happen, in order. The running log, the timeline and the world map read it.
   Written from the public state alone, on each device by itself: never an op, never sent. What was hidden at the time is not in it.
   A row: {i: running number, k, c?: the game's clock in seconds, p?: place id in g.world, f?: number of the fight, r?: round, ...} with k one of
     place  {name}                     the party is somewhere else now
     event  {e}                        a line of the log (events.js), as it is there; e.gone once it was taken back
     story  {how: 'note'|'fact'|'end', id, t, from?, at?}
     walk   {w: {key, path, spd, dash?}}
     frame  {why: 'came'|'left'|'fight'|'round'|'over', map: text, pos: {key: [x, y, side]}, out?: [keys], who: {cid: [name, class, level]}}
   Between two frames of a place the walks and events say how everybody moved. */
import { encode } from '../map/grid.js';
import { factsOf } from './saga.js';

export const EVERY = 4;                     // rounds between two frames of a fight
export const MOST = 24000, WALKS_MOST = 6000;   // rows of one game; the oldest walks go first
const isOut = (g, k) => !!((g.enc && g.enc.down && g.enc.down[k]) || (g.dying && g.dying[k]));
const fighting = g => !!(g.enc && g.enc.phase === 'combat');
const placeOf = g => (g.world && g.world.here) || '';
const nameOf = g => (g.map && g.map.label) || '';

export function frameOf(g, why) {
  const m = g.map, out = Object.keys(g.pos || {}).filter(k => isOut(g, k));
  return { k: 'frame', why, map: encode({ w: m.w, h: m.h, cells: m.cells }), pos: Object.fromEntries(Object.entries(g.pos || {}).map(([k, p]) => [k, [p.x, p.y, p.sz || 1]])), ...(out.length ? { out } : {}),
    who: Object.fromEntries(Object.values(g.cards || {}).filter(c => c && c.card && !c.away).map(c => [c.card.cid, [c.card.name || '', c.card.cls || '', c.card.level || 1]])) };
}
const stampOf = g => ({ ...(g.clock ? { c: g.clock.t } : {}), ...(placeOf(g) ? { p: placeOf(g) } : {}), ...(fighting(g) ? { f: g.combats | 0, r: g.enc.round | 0 } : {}) });

/** What a record has already: fill it from the rows that were stored (oldest first). */
export function knownFrom(rows = []) {
  const k = { ev: new Map(), story: new Set(), walk: 0, name: null, place: '', framed: '', next: 0 };
  for (const r of rows) { k.next = r.i + 1; if (r.k === 'event') k.ev.set(r.e.id, r); else if (r.k === 'story') k.story.add(`${r.how}:${r.id}`); else if (r.k === 'walk') k.walk = Math.max(k.walk, r.w.n || 0); else if (r.k === 'place') { k.name = r.name; k.place = r.p || ''; } }
  return k;
}
/** What is new in `g` since `was` (null: this device just came): {add: rows, change: rows whose event was taken back or grew}. `known` is kept up to date. */
export function news(was, g, known) {
  const add = [], change = [], at = stampOf(g), push = (row, stamp = at) => { const r = { i: known.next++, ...stamp, ...row }; add.push(r); return r; };
  if (!g || g === was) return { add, change };
  const moved = !!g.map && Object.keys(g.pos || {}).some(k => k[0] === 'c') && (nameOf(g) !== known.name || (!!placeOf(g) && !!known.place && placeOf(g) !== known.place));
  if (moved && was && was.map && known.name !== null && nameOf(was) === known.name) push(frameOf(was, 'left'), stampOf(was));
  if (moved) { push({ k: 'place', name: nameOf(g) }); known.name = nameOf(g); known.place = placeOf(g); push(frameOf(g, 'came')); } else if (placeOf(g)) known.place = placeOf(g);
  if (!was || g.events !== was.events) {
    const here = new Set((g.events || []).map(e => e.id)); let last = null;
    for (const e of g.events || []) {
      if (!e.id) continue; const had = known.ev.get(e.id);
      if (had) { if (!!had.e.gone !== !!e.gone) { had.e = e; change.push(had); } last = had; continue; }
      if (e.k === 'move') {   // steps one after another make one line with a new id (events.js): the row grows with it
        const old = [...known.ev.values()].at(-1); if (old && old.e.k === 'move' && old.e.a === e.a && old.e.r === e.r && old.e.tn === e.tn && !here.has(old.e.id)) { known.ev.delete(old.e.id); old.e = e; known.ev.set(e.id, old); change.push(old); last = old; continue; }
      }
      last = push({ k: 'event', e }); known.ev.set(e.id, last);
    }
    while (known.ev.size > 400) known.ev.delete(known.ev.keys().next().value);
  }
  if (!was || g.story !== was.story || g.saga !== was.saga) {
    const tell = (how, id, row) => { if (known.story.has(`${how}:${id}`)) return; known.story.add(`${how}:${id}`); push({ k: 'story', how, id, ...row }); };
    for (const s of (g.story || {}).list || []) { s.notes.forEach((n, i) => tell('note', `${s.id}.${i}`, { t: n.text, from: n.from || '', at: n.at || '' })); if (s.end) tell('end', s.id, { t: s.end }); }
    for (const f of factsOf(g)) tell('fact', f.id, { t: f.t, from: f.from || '', at: f.at || '' });
  }
  if (!was || g.walks !== was.walks) for (const w of g.walks || []) if (w.n > known.walk) { known.walk = w.n; if (was) push({ k: 'walk', w }); }
  if (g.map && !moved) {
    const n = `${g.combats | 0}.${fighting(g) ? g.enc.round : 0}`;
    if (fighting(g) && !(was && fighting(was))) { push(frameOf(g, 'fight')); known.framed = n; }
    else if (!fighting(g) && was && fighting(was)) push(frameOf(g, 'over'));
    else if (fighting(g) && g.enc.round % EVERY === 0 && known.framed !== n) { known.framed = n; push(frameOf(g, 'round')); }
  }
  return { add, change };
}
/** The numbers of the rows to let go of when there are too many: walks first, oldest first; then frames within a fight; chapters, story and the rest of the log last. */
export function spare(rows, most = MOST, walks = WALKS_MOST) {
  const w = rows.filter(r => r.k === 'walk'), gone = new Set(w.slice(0, Math.max(0, w.length - walks)).map(r => r.i));
  for (const ok of [r => r.k === 'walk', r => r.k === 'frame' && r.why === 'round', r => r.k === 'event' && r.e.k === 'move', r => r.k === 'event', r => r.k === 'frame']) for (const r of rows) { if (rows.length - gone.size <= most) return gone; if (ok(r)) gone.add(r.i); }
  return gone;
}

/* ---- the store: one database, a row under [room, number] ---- */
const DB = 'mostlydoomed.chronicle', ROWS = 'rows';
const open = () => new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ROWS); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function run(mode, fn) { const db = await open(); try { return await new Promise((res, rej) => { const tx = db.transaction(ROWS, mode), q = fn(tx.objectStore(ROWS)); tx.oncomplete = () => res(q && q.result); tx.onerror = tx.onabort = () => rej(tx.error || new Error('not written')); }); } finally { db.close(); } }
const all = room => IDBKeyRange.bound([room, 0], [room, Infinity]);
export const readAll = room => run('readonly', s => s.getAll(all(room)));
export const forget = room => run('readwrite', s => s.delete(all(room))).catch(() => {});

const now = { room: '', was: null, known: null, rows: [], dirty: new Map(), timer: 0, ready: false, stored: true };
const flush = () => {
  clearTimeout(now.timer); now.timer = 0; if (!now.ready || !now.dirty.size || !now.stored) return Promise.resolve();
  const room = now.room, put = [...now.dirty.values()], gone = now.rows.length > MOST * 1.05 ? spare(now.rows) : new Set(); now.dirty = new Map(); if (gone.size) now.rows = now.rows.filter(r => !gone.has(r.i));
  return run('readwrite', s => { for (const r of put) if (!gone.has(r.i)) s.put(r, [room, r.i]); for (const i of gone) s.delete([room, i]); }).catch(e => { console.warn('chronicle not written', e); if (now.room === room) now.stored = false; });   // the game goes on; the record lasts as long as the page
};
function start(room) {
  Object.assign(now, { room, was: null, known: knownFrom(), rows: [], dirty: new Map(), ready: false, stored: true });
  (globalThis.indexedDB ? readAll(room) : Promise.reject(new Error('no IndexedDB'))).catch(() => { now.stored = false; return []; }).then(rows => { if (now.room !== room) return; now.rows = rows; now.known = knownFrom(rows); now.ready = true; if (now.last) note(now.last); });
}
/** At every change of the table: write down what is new. Cheap when nothing is. */
export function note(t) {
  const room = String((t.meta && t.meta.roomId) || ''), v = t.view(); now.last = t; if (!room || !v.ready) return;
  if (room !== now.room) { flush(); start(room); return; } if (!now.ready || v.game === now.was) return;
  const g = v.game, was = now.was; if (was && was.world && !g.world && now.rows.length) { forget(room); now.known = knownFrom(); now.rows = []; now.dirty.clear(); }   // a new game at the same table
  const { add, change } = news(was, g, now.known); now.was = g; if (!add.length && !change.length) return;
  now.rows.push(...add); for (const r of [...add, ...change]) now.dirty.set(r.i, r);
  if (!now.timer) now.timer = setTimeout(flush, 1500);
}
/** The record of the game on the table, oldest first; `stored`: whether it outlasts this page. */
export const chronicle = () => ({ rows: now.rows, stored: now.stored, ready: now.ready });
if (typeof addEventListener === 'function') addEventListener('pagehide', () => { flush(); });
export { flush };
