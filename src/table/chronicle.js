/* MD-263: the lasting record of a game (docs/design/chronicle.md): what this device saw happen, in order. The running log, the timeline and the world map read it.
   Written from the public state alone, on each device by itself: never an op, never sent. What was hidden at the time is not in it.
   A row: {i: running number, k, c?: the game's clock in seconds, p?: place id in g.world, f?: number of the fight, r?: round, ...} with k one of
     place  {name}                     the party is somewhere else now
     event  {e}                        a line of the log (events.js), as it is there; e.gone once it was taken back
     story  {how: 'note'|'fact'|'end'|'level', id, t, from?, at?}
     walk   {w: {key, path, spd, dash?}}
     put    {pos: {key: [x, y, side] or 0}} who stands somewhere, or is gone, without having walked
     frame  {why: 'came'|'saw' (a good deal more of the map)|'left'|'fight'|'round'|'over', map: text, kit?: what its cover looks like, pos: {key: [x, y, side]}, out?: [keys], who: {cid: [name, class, level]}}
   Between two frames of a place the walks and events say how everybody moved. */
import { encode } from '../map/grid.js';
import { factsOf, endOf } from './saga.js';
import { kitOf } from '../map/tiles.js';
import { floorOf } from '../map/floors.js';
import { skyOf } from '../map/scenetables.js';   // MD-286

export const EVERY = 4;                     // rounds between two frames of a fight
export const MOST = 24000, WALKS_MOST = 6000;   // rows of one game; the oldest walks go first
const dark = g => g.map.cells.reduce((n, c) => n + (c === 'u'), 0);
const isOut = (g, k) => !!((g.enc && g.enc.down && g.enc.down[k]) || (g.dying && g.dying[k]));
const fighting = g => !!(g.enc && g.enc.phase === 'combat');
const placeOf = g => (g.world && g.world.here) || '';
const nameOf = g => (g.map && g.map.label) || '';

export function frameOf(g, why) {
  const m = g.map, out = Object.keys(g.pos || {}).filter(k => isOut(g, k));
  return { k: 'frame', why, map: encode({ w: m.w, h: m.h, cells: m.cells }), ...(kitOf(m.mood) === 'wild' ? {} : { kit: kitOf(m.mood) }), ...(floorOf(m.mood) ? { floor: floorOf(m.mood) } : {}), ...(m.mood && m.mood.lay ? { lay: m.mood.lay } : {}), ...(skyOf(m.mood) ? { mood: skyOf(m.mood) } : {}), pos: Object.fromEntries(Object.entries(g.pos || {}).map(([k, p]) => [k, [p.x, p.y, p.sz || 1]])), ...(out.length ? { out } : {}),
    who: Object.fromEntries(Object.values(g.cards || {}).filter(c => c && c.card && !c.away).map(c => [c.card.cid, [c.card.name || '', c.card.cls || '', c.card.level || 1]])) };
}
const stampOf = g => ({ ...(g.clock ? { c: g.clock.t } : {}), ...(placeOf(g) ? { p: placeOf(g) } : {}), ...(fighting(g) ? { f: g.combats | 0, r: g.enc.round | 0 } : {}) });

/** What a record has already: fill it from the rows that were stored (oldest first). */
export function knownFrom(rows = []) {
  const k = { ev: new Map(), story: new Set(), walk: 0, name: null, place: '', framed: '', dark: Infinity, next: 0, off: false, wait: null };
  for (const r of rows) { k.next = r.i + 1; if (r.k === 'event') k.ev.set(r.e.id, r); else if (r.k === 'story') k.story.add(`${r.how}:${r.id}`); else if (r.k === 'walk') k.walk = Math.max(k.walk, r.w.n || 0); else if (r.k === 'place') { k.name = r.name; k.place = r.p || ''; } }
  return k;
}
/** What is new in `g` since `was` (null: this device just came): {add: rows, change: rows whose event was taken back or grew}. `known` is kept up to date. */
export function news(was, g, known) {
  const add = [], change = [], at = stampOf(g), push = (row, stamp = at) => { const r = { i: known.next++, ...stamp, ...row }; add.push(r); if (known.wait && known.wait.length < 80) known.wait.push(r); return r; };
  if (!g || g === was) return { add, change };
  /* A new place: the map went away and there is one again, or another one stands there under another name (the hour is part of a name: "Forest, dawn", so the same map renamed is no new place). Its id in the world comes a moment after the map. */
  if (!g.map && was && was.map && known.name !== null) push(frameOf(was, 'left'), stampOf(was));
  if (!g.map) known.off = true;
  const party = !!g.map && Object.keys(g.pos || {}).some(k => k[0] === 'c'), other = nameOf(g) !== known.name, kind = n => String(n).split(',')[0];
  const moved = party && (known.name === null || known.off || other && !(was && was.map && was.map.w === g.map.w && was.map.h === g.map.h && kind(known.name) === kind(nameOf(g))));
  if (moved && was && was.map && !known.off && known.name !== null) push(frameOf(was, 'left'), stampOf(was));
  if (moved) { known.wait = placeOf(g) === known.place ? [] : null; push({ k: 'place', name: nameOf(g) }); push(frameOf(g, 'came')); known.off = false; known.dark = dark(g); }
  if (party) known.name = nameOf(g);
  if (placeOf(g) !== known.place) { if (known.wait) for (const x of known.wait) if (placeOf(g)) { x.p = placeOf(g); if (!add.includes(x)) change.push(x); } known.wait = null; known.place = placeOf(g); }
  if (!was || g.events !== was.events) {
    const { f: _f, r: _r, ...calm } = at;
    const here = new Set((g.events || []).map(e => e.id)); let last = null;
    for (const e of g.events || []) {
      if (!e.id) continue; const had = known.ev.get(e.id);
      if (had) { if (!!had.e.gone !== !!e.gone) { had.e = e; change.push(had); } last = had; continue; }
      if (e.k === 'move') {   // steps one after another make one line with a new id (events.js): the row grows with it
        const old = [...known.ev.values()].at(-1); if (old && old.e.k === 'move' && old.e.a === e.a && old.e.r === e.r && old.e.tn === e.tn && !here.has(old.e.id)) { known.ev.delete(old.e.id); old.e = e; known.ev.set(e.id, old); change.push(old); last = old; continue; }
      }
      last = push({ k: 'event', e }, e.r ? { ...calm, f: g.combats | 0, r: e.r } : calm); known.ev.set(e.id, last);   // the blow that ends a fight is still part of it
    }
    while (known.ev.size > 400) known.ev.delete(known.ev.keys().next().value);
  }
  if (!was || g.story !== was.story || g.saga !== was.saga) {
    const tell = (how, id, row) => { if (known.story.has(`${how}:${id}`)) return; known.story.add(`${how}:${id}`); push({ k: 'story', how, id, ...row }); };
    for (const s of (g.story || {}).list || []) { s.notes.forEach((n, i) => tell('note', `${s.id}.${i}`, { t: n.text, from: n.from || '', at: n.at || '' })); if (s.end) tell('end', s.id, { t: s.end }); }
    for (const f of factsOf(g)) tell('fact', f.id, { t: f.t, from: f.from || '', at: f.at || '' });
    const over = endOf(g); if (over) tell('end', 'campaign.' + over.id, { t: `${over.title}. ${over.t}` });
  }
  if (was && g.cards !== was.cards) for (const { card: c } of Object.values(g.cards || {})) { const old = c && Object.values(was.cards || {}).find(x => x.card && x.card.cid === c.cid); if (old && (c.level || 1) > (old.card.level || 1)) push({ k: 'story', how: 'level', id: `${c.cid}.${c.level}`, t: `${c.name} reaches level ${c.level}.` }); }
  if (!was || g.walks !== was.walks) for (const w of g.walks || []) if (w.n > known.walk) { known.walk = w.n; if (was) push({ k: 'walk', w }); }
  const before = add.length, went = new Map(add.filter(r => r.k === 'walk').map(r => [r.w.key, r.w.path.at(-1)]));
  if (g.map && !moved) {
    const n = `${g.combats | 0}.${fighting(g) ? g.enc.round : 0}`;
    if (fighting(g) && !(was && fighting(was))) { push(frameOf(g, 'fight')); known.framed = n; }
    else if (!fighting(g) && was && fighting(was)) push(frameOf(g, 'over'));
    else if (fighting(g) && g.enc.round % EVERY === 0 && known.framed !== n) { known.framed = n; push(frameOf(g, 'round')); }
    else if (was && was.map && was.map !== g.map && JSON.stringify(skyOf(was.map.mood)) !== JSON.stringify(skyOf(g.map.mood))) push(frameOf(g, 'hour'));   // MD-286: it grew late there, or the weather turned
    else if (!fighting(g) && (!was || g.map !== was.map)) { const d = dark(g); if (known.dark === Infinity) known.dark = d; else if (known.dark - d >= Math.max(12, g.map.cells.length / 12)) { known.dark = d; push(frameOf(g, 'saw')); } }
  }
  if (g.map && was && was.map && !moved && was.pos !== g.pos && !add.slice(before).some(r => r.k === 'frame')) {
    const put = {}, a = was.pos || {}, b = g.pos || {};
    for (const [k, p] of Object.entries(b)) { const w = went.get(k), o = a[k]; if (w ? w[0] !== p.x || w[1] !== p.y : !o || o.x !== p.x || o.y !== p.y || (o.sz || 1) !== (p.sz || 1)) put[k] = [p.x, p.y, p.sz || 1]; }
    for (const k of Object.keys(a)) if (!b[k]) put[k] = 0;
    if (Object.keys(put).length) push({ k: 'put', pos: put });
  }
  return { add, change };
}
/** The numbers of the rows to let go of when there are too many: walks first, oldest first; then frames within a fight; chapters, story and the rest of the log last. */
export function spare(rows, most = MOST, walks = WALKS_MOST) {
  const w = rows.filter(r => r.k === 'walk' || r.k === 'put'), gone = new Set(w.slice(0, Math.max(0, w.length - walks)).map(r => r.i));
  for (const ok of [r => r.k === 'walk' || r.k === 'put', r => r.k === 'frame' && r.why === 'round', r => r.k === 'event' && r.e.k === 'move', r => r.k === 'event', r => r.k === 'frame']) for (const r of rows) { if (rows.length - gone.size <= most) return gone; if (ok(r)) gone.add(r.i); }
  return gone;
}

/* ---- the store: one database, a row under [room, number] ---- */
const DB = 'mostlydoomed.chronicle', ROWS = 'rows';
const open = () => new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ROWS); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function run(mode, fn) { const db = await open(); try { return await new Promise((res, rej) => { const tx = db.transaction(ROWS, mode), q = fn(tx.objectStore(ROWS)); tx.oncomplete = () => res(q && q.result); tx.onerror = tx.onabort = () => rej(tx.error || new Error('not written')); }); } finally { db.close(); } }
const all = room => IDBKeyRange.bound([room, 0], [room, Infinity]);
const from = (room, i) => IDBKeyRange.bound([room, i], [room, Infinity]);
export const readAll = room => run('readonly', s => s.getAll(all(room)));
export const forget = room => run('readwrite', s => s.delete(all(room))).catch(() => {});

/** Rows out of a file for the game in `room`: they take the place of what is there, unless that is the longer account. */
export async function bring(room, rows) { const had = await readAll(room); if (!rows.length || (had.length ? had.at(-1).i : -1) >= rows.at(-1).i) return false; await run('readwrite', s => { s.delete(all(room)); for (const r of rows) s.put(r, [room, r.i]); }); return true; }

const TAIL = 400;   // rows kept in memory; the rest is read when somebody opens the account
const now = { room: '', was: null, known: null, rows: [], n: 0, dirty: new Map(), timer: 0, ready: false, stored: true };
const lost = (room, e) => { console.warn('chronicle not written', e); if (now.room === room) now.stored = false; };   // the game goes on; the record lasts as long as the page
function flush() {
  clearTimeout(now.timer); now.timer = 0; if (!now.ready || !now.dirty.size || !now.stored) return Promise.resolve();
  const room = now.room, put = [...now.dirty.values()]; now.dirty = new Map();
  return run('readwrite', s => { for (const r of put) s.put(r, [room, r.i]); }).then(() => now.room === room && now.n > MOST * 1.05 ? thin(room) : null).catch(e => lost(room, e));
}
async function thin(room) { const rows = await readAll(room), gone = spare(rows); await run('readwrite', s => { for (const i of gone) s.delete([room, i]); }); if (now.room === room) now.n = rows.length - gone.size; }
function start(room) {
  Object.assign(now, { room, was: null, known: knownFrom(), rows: [], n: 0, dirty: new Map(), ready: false, stored: true });
  (globalThis.indexedDB ? readAll(room) : Promise.reject(new Error('no IndexedDB'))).catch(() => { now.stored = false; return []; }).then(rows => { if (now.room !== room) return; now.rows = rows.slice(-TAIL); now.n = rows.length; now.known = knownFrom(rows); now.ready = true; if (now.last) note(now.last); });
}
/** At every change of the table: write down what is new. Cheap when nothing is. */
export function note(t) {
  const room = String((t.meta && t.meta.roomId) || ''), v = t.view(); now.last = t; if (!room || !v.ready) return;
  if (room !== now.room) { flush(); start(room); return; } if (!now.ready || v.game === now.was) return;
  const g = v.game, was = now.was; if (was && was.world && !g.world && now.rows.length) { forget(room); now.known = knownFrom(); now.rows = []; now.n = 0; now.dirty.clear(); }   // a new game at the same table
  const { add, change } = news(was, g, now.known); now.was = g; if (!add.length && !change.length) return;
  now.rows.push(...add); now.n += add.length; if (now.stored ? now.rows.length > TAIL * 1.5 : now.rows.length > MOST) now.rows = now.stored ? now.rows.slice(-TAIL) : now.rows.slice(-MOST / 2); for (const r of [...add, ...change]) now.dirty.set(r.i, r);
  if (!now.timer) now.timer = setTimeout(flush, 1500);
}
/** The whole record of the game on the table, oldest first, and whether it outlasts this page. */
export async function account() { await flush(); if (!now.stored) return { rows: now.rows, stored: false }; try { return { rows: await readAll(now.room), stored: true }; } catch { return { rows: now.rows, stored: false }; } }
/** MD-280: the rows from number `i` on: what came after an earlier reading. */
export async function accountFrom(i) { await flush(); if (!now.stored) return now.rows.filter(r => r.i >= i); try { return await run('readonly', s => s.getAll(from(now.room, i))); } catch { return now.rows.filter(r => r.i >= i); } }
/** The newest lines of the log, oldest first: what the running log on the main screen shows. The table's own few until the record is read. */
export function lately(t, most = 60) { note(t); const g = t.view().game; if (!now.ready || now.was !== g) return g.events || []; return now.rows.filter(r => r.k === 'event').slice(-most).map(r => r.e); }
/** The number of the newest row. */
export const newestRow = () => now.known ? now.known.next - 1 : -1;
if (typeof addEventListener === 'function') addEventListener('pagehide', () => { flush(); });
export { flush };
