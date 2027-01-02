/* MD-100: saved games. One game is on this device's table at a time (localStorage); the others are records in IndexedDB, which has room for many.
   A record is everything the running game keeps: the table's own save, every key that ends in the game's room, a few keys of the game on the table, the DM's tracker and the characters who are in it.
   {id, at, name, place, party: [names], maps, fights, level, copy?: saved while the game went on (MD-281), room, table: text, keys: {key: text}, init, chars: [sheet]}
   Putting aside or loading ends in a reload: the page then starts from storage as it always does, and no timer of the old game can write into the new one. */
import { normalizeCharacter } from '../characters.js';
import { host } from '../table/host.js';
import { placeOf } from '../table/tally.js';
import { forget, readAll, bring, flush } from '../table/chronicle.js';
import { cleanRows } from '../table/storyfile.js';

export const TABLE_KEY = 'md.game_table/v1', HERE = 'md.save.here', FORMAT = 'mostly-doomed-game', VERSION = 1, BIGGEST = 4e7;
const ALSO = ['md.table.cid', 'md.table.hand', 'md.table.held', 'md.table.boons'];   // the game on the table, without its room in the name
const ROOM = /^[\w-]{1,60}$/, KEYS = /^md\.[a-z]+\.[a-z]+\./i;
const isObj = v => v && typeof v === 'object' && !Array.isArray(v), str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', num = v => Number.isInteger(v) && v >= 0 ? Math.min(v, 1e6) : 0;
/** Does `key` belong to the game in `room`? */
export const keyOfRoom = (key, room) => ROOM.test(room) && KEYS.test(key) && key.endsWith('.' + room) || ALSO.includes(key);
const keysIn = (s, room) => Array.from({ length: s.length }, (_, i) => s.key(i)).filter(k => keyOfRoom(k, room));

/** The record of the game that is stored in `storage`. `v` = the table's view, `bag` = {characters, init}. Pure but for reading. */
export function gather({ storage, room, v, bag, name = '', id, at = Date.now() }) {
  const table = storage.getItem(TABLE_KEY); if (!table || !ROOM.test(room)) return null;
  const g = v.game, cards = Object.values(g.cards || {}).filter(c => !c.away && c.card), cids = new Set(cards.map(c => c.card.cid)), t = g.tally || {};
  return JSON.parse(JSON.stringify({ id, at, name: str(name, 60), place: placeOf(g), party: cards.map(c => str(c.card.name, 40)), maps: num(t.maps), fights: num(t.won), level: Math.max(1, ...cards.map(c => c.card.level || 1)), room, table,
    keys: Object.fromEntries(keysIn(storage, room).map(k => [k, storage.getItem(k)])), init: bag.init || null, chars: (bag.characters || []).filter(c => cids.has(c.id) || (c.temporary && c.temporary.room === room)) }));
}
/** The characters after a game is put aside: its temporary heroes go with it. */
export const without = (characters, room) => characters.filter(c => !(c.temporary && c.temporary.room === room));
/** The characters after `rec` is loaded: temporary heroes as they were; your own as they are now (what they gained elsewhere is kept), or from the record when they are gone. */
export function together(characters, rec) { const temp = rec.chars.filter(c => c.temporary), ids = new Set(temp.map(c => c.id)), here = characters.filter(c => !ids.has(c.id)), have = new Set(here.map(c => c.id)); return [...here, ...temp, ...rec.chars.filter(c => !c.temporary && !have.has(c.id))]; }
/** A friend's hero who was left with the party (MD-258): what they brought, and the key that takes them home. */
export const lentPart = l => isObj(l) ? { lent: { key: str(l.key, 40), items: (Array.isArray(l.items) ? l.items : []).slice(0, 300).map(x => str(x, 60)), cp: num(l.cp) } } : {};
/** A record from a file or from the store, checked: {rec} or {error}. Only keys of its own room are ever written. */
export function cleanRecord(o) {
  if (!isObj(o) || !ROOM.test(o.room) || typeof o.table !== 'string') return { error: 'There is no saved game in that file.' };
  let t = null; try { t = JSON.parse(o.table); } catch {} if (!isObj(t) || !isObj(t.meta) || t.meta.roomId !== o.room) return { error: 'That saved game is damaged.' };
  const chars = []; for (const raw of (Array.isArray(o.chars) ? o.chars : []).slice(0, 60)) { const r = normalizeCharacter(raw); if (r && typeof raw.id === 'string' && /^[\w-]{1,80}$/.test(raw.id)) chars.push({ ...r.character, id: raw.id, ...(isObj(raw.temporary) ? { temporary: { room: o.room, at: Date.now(), since: num(raw.temporary.since), ...lentPart(raw.temporary.lent) } } : {}) }); }
  return { rec: { id: str(o.id, 40), at: Number.isFinite(o.at) ? o.at : Date.now(), name: str(o.name, 60), place: str(o.place, 40), party: (Array.isArray(o.party) ? o.party : []).slice(0, 12).map(x => str(x, 40)), maps: num(o.maps), fights: num(o.fights), level: num(o.level) || 1, ...(o.copy === true ? { copy: true } : {}), room: o.room, table: o.table,
    keys: Object.fromEntries(Object.entries(isObj(o.keys) ? o.keys : {}).filter(([k, x]) => keyOfRoom(k, o.room) && typeof x === 'string').slice(0, 80)), init: isObj(o.init) && Array.isArray(o.init.rows) ? o.init : null, chars } };
}
/** `rows`: what was written down of that game (MD-263); older versions leave it lying. */
export const toFile = (rec, rows = []) => JSON.stringify({ format: FORMAT, version: VERSION, game: rec, ...(rows.length ? { story: { rows } } : {}) });
export function fromFile(text) {
  let o = null; try { o = JSON.parse(text); } catch {} if (!isObj(o) || o.format !== FORMAT) return { error: 'There is no saved game in that file.' };
  if (!(o.version <= VERSION)) return { error: 'That file is from a newer version of the game. Reload the page and try again.' }; const c = cleanRecord(o.game); return c.error || !isObj(o.story) ? c : { ...c, rows: cleanRows(o.story.rows) };
}
/** Write `rec` into `storage` in place of whatever game is there. All or nothing: a full device gets its old keys back. */
export function put(storage, rec) {
  const was = []; const set = (k, v) => { was.push([k, storage.getItem(k)]); if (v === null) storage.removeItem(k); else storage.setItem(k, v); };
  try { for (const k of ALSO) set(k, null); for (const [k, v] of Object.entries(rec.keys)) set(k, v); set(TABLE_KEY, rec.table); return true; }
  catch { for (const [k, v] of was.reverse()) try { if (v === null) storage.removeItem(k); else storage.setItem(k, v); } catch {} return false; }
}
export function clear(storage, room) { for (const k of keysIn(storage, room)) storage.removeItem(k); storage.removeItem(TABLE_KEY); }

/* ---- the store ---- */
const open = () => new Promise((res, rej) => { const r = indexedDB.open('mostlydoomed.saves', 1); r.onupgradeneeded = () => r.result.createObjectStore('games', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function run(mode, fn) { const db = await open(); try { return await new Promise((res, rej) => { const tx = db.transaction('games', mode), q = fn(tx.objectStore('games')); tx.oncomplete = () => res(q && q.result); tx.onerror = tx.onabort = () => rej(tx.error || new Error('not saved')); }); } finally { db.close(); } }
export const all = async () => { try { return (await run('readonly', s => s.getAll())).sort((a, b) => b.at - a.at); } catch { return []; } };
const get = id => run('readonly', s => s.get(id)), store = rec => run('readwrite', s => s.put(rec));
const drop = id => run('readwrite', s => { s.delete(id); });
/** Deleted by hand: what was written down of that game goes too (MD-263). */
export async function remove(id) { const r = await get(id); await drop(id); if (r && !onTable(r.room) && !(await all()).some(x => x.room === r.room)) await forget(r.room); }   // not while another copy of the game is about
const onTable = room => { try { return JSON.parse(localStorage.getItem(TABLE_KEY)).meta.roomId === room; } catch { return false; } };
export async function rename(id, name) { const r = await get(id); if (r) await store({ ...r, name: str(name, 60) }); }
const newId = () => 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export async function addFile(text) { const r = fromFile(text); if (r.error) return r; const rec = { ...r.rec, id: newId() }; await store(rec); if (r.rows && !onTable(rec.room)) await bring(rec.room, r.rows).catch(e => console.warn('story not kept', e)); return { rec }; }
export const fileOf = async id => { const r = await get(id); return toFile(r, await readAll(r.room).catch(() => [])); };

/* ---- the game on the table ---- */
const named = () => { try { return JSON.parse(localStorage.getItem(HERE)) || {}; } catch { return {}; } };
const bagOf = () => (host() || {}).bag || { characters: [] };
/** The game on the table into a record in the store, and off the table. Nothing is taken away before the record is safely written. */
async function aside(t) {
  t.persistNow(); const room = t.meta.roomId, at = named(), rec = gather({ storage: localStorage, room, v: t.view(), bag: bagOf(), name: at.room === room ? at.name : '', id: newId() }); t.persist = t.persistNow = () => {}; t.submit = () => false; t.unsaved = false; t.meta = null;   // from here on the running table does and writes nothing more: whatever comes, the page starts anew
  if (!rec) throw new Error('nothing to save');
  await store(rec); await flush(); const bag = bagOf(); bag.characters = without(bag.characters || [], room); bag.init = { rows: [], turn: 0, round: 1 }; host().save(); clear(localStorage, room); localStorage.removeItem(HERE); return rec;
}
/** MD-281: the game on the table as a record, and the game goes on. */
async function copyOf(t) {
  t.persistNow(); const room = t.meta.roomId, at = named(), rec = gather({ storage: localStorage, room, v: t.view(), bag: bagOf(), name: at.room === room ? at.name : '', id: newId() });
  if (!rec) throw new Error('nothing to save'); await flush(); return { ...rec, copy: true };
}
/** Into Saved games, in place of the copy saved before; one that was given a name of its own stays. Returns {at, was: when the one it replaces was saved, or 0}. */
export async function saveCopy(t) { const rec = await copyOf(t), old = (await all()).filter(r => r.copy && r.room === rec.room && r.name === rec.name); await store(rec); for (const r of old) await drop(r.id); return { at: rec.at, was: old.length ? old[0].at : 0 }; }
/** As the text of a file: {text, rec}. */
export async function copyText(t) { const rec = await copyOf(t); return { rec, text: toFile(rec, await readAll(rec.room).catch(() => [])) }; }
const again = go => { try { sessionStorage.removeItem('md.play.newgame'); sessionStorage.removeItem('md.play.in'); if (go) sessionStorage.setItem('md.save.then', go); } catch {} location.reload(); return new Promise(() => {}); };
/** Put the running game aside. `then` 'new': the next page goes on to New game; 'doom': to the game that was offered (MD-128). */
export async function putAside(t, then = '') { try { await aside(t); } catch (e) { console.warn('save game', e); return again('failed'); } return again(then); }
/** Load a record: the running game is put aside first. */
export async function load(t, id) {
  const c = cleanRecord(await get(id)); if (c.error) return c; const ran = t.active; if (ran) try { await aside(t); } catch (e) { console.warn('save game', e); return again('failed'); }
  const bag = bagOf(), was = bag.characters; bag.characters = together(bag.characters || [], c.rec); bag.init = c.rec.init || { rows: [], turn: 0, round: 1 };
  if (!put(localStorage, c.rec)) { bag.characters = was; bag.init = { rows: [], turn: 0, round: 1 }; return again('full'); }
  host().save(); try { localStorage.setItem(HERE, JSON.stringify({ room: c.rec.room, name: c.rec.name })); } catch {} if (!c.rec.copy) await drop(id); return again('play');
}
/** What the page before a reload asked for: 'new', 'join', 'play'; 'failed' or 'full' when it did not work; or ''. Once. */
export function asked() { try { const v = sessionStorage.getItem('md.save.then') || ''; sessionStorage.removeItem('md.save.then'); return v; } catch { return ''; } }
