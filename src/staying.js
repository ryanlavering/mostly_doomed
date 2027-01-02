/* MD-258 (docs/design/lent-characters.md): the stays of this device's heroes at other tables. The hero stays in the bag; a copy with an id of its own plays there.
   A stay: {id, home: the hero's id, cid: the copy's, room, name, table: whose, state: 'there' | 'left' (with the party there, the sheet is at the table) | 'back', key: what proves to the table whose hero it is (never in an op, the log or a report), start: the copy as it began, won: fights won there before, fights, dead, now: the copy as it came back}.
   Kept in localStorage; the copy itself is a temporary character (`temporary.stay`) in the bag until it is back. */
import { differenceOf, applyTo, dreamt } from './stays.js';
import { normalizeCharacter, deathOf } from './characters.js';
import { uniqueId, uniqueName } from './bagcore.js';
import { purseCopper, cleanPurse } from './economy.js';

const secret = () => [...globalThis.crypto.getRandomValues(new Uint8Array(12))].map(n => n.toString(16).padStart(2, '0')).join('');
export const STAYS_KEY = 'mostlydoomed.stays', TABLE = 'md.game_table/v1';
/** MD-258, scenario 33: a hero who was left with a party goes home as a file, for two people who are never online together. `sheet` without the margin notes. */
export const HOME_FORMAT = 'mostly-doomed-home', HOME_VERSION = 1;
const copy = x => JSON.parse(JSON.stringify(x));
/** The copy's id: always the same for one hero at one table, so the table knows them again. At most 30 letters (a seat's id is cut there). */
export function copyId(cid, room) { let h = 7; for (const ch of `${cid}|${room}`) h = (h * 31 + ch.codePointAt(0)) >>> 0; return `${String(cid).slice(0, 20)}-at-${h.toString(36).slice(-6)}`; }
/** The hero as they set out: rested, without what somebody wrote in the margin. */
export function settingOut(raw) {
  const c = (normalizeCharacter(raw) || {}).character; if (!c) return null;
  for (const k of ['notes', 'backstory', 'public', 'temporary', 'conditions', 'exhaustion', 'death', 'hdUsed', 'pools', 'form', 'active']) delete c[k];
  if (c.slots) { const { used: _u, ...s } = c.slots; c.slots = s; } if (c.hp) c.hp = { ...c.hp, cur: c.hp.max };
  return { ...c, log: [], items: (c.items || []).map(i => i.recharge && Number.isInteger(i.usesMax) ? { ...i, uses: i.usesMax } : i) };
}

export function makeStays({ getBag, save, ops, storage = globalThis.localStorage }) {
  const read = () => { try { const l = JSON.parse(storage.getItem(STAYS_KEY)); return Array.isArray(l) ? l.filter(s => s && s.start && s.cid) : []; } catch { return []; } };
  const write = l => { try { if (l.length) storage.setItem(STAYS_KEY, JSON.stringify(l)); else storage.removeItem(STAYS_KEY); return true; } catch { return false; } };
  const chars = () => getBag().characters || [], find = id => chars().find(c => c.id === id), onTable = () => { try { return JSON.parse(storage.getItem(TABLE)).meta.roomId; } catch { return ''; } };
  let undo = null;
  const api = {
    copyId,
    /** Send `home` to the table of `room`: the id of the copy, the one already there, or '' when there can be none. */
    begin(home, room, { table = '', won = 0 } = {}) {
      const c = find(home), l = read(), cid = copyId(home, room); if (!c || c.temporary || deathOf(c).dead) return '';
      const was = l.find(s => s.cid === cid && s.state === 'there'); if (was && find(cid)) return was.dead ? '' : cid;
      const start = settingOut(c); if (!start) return ''; start.id = cid;
      const stay = { key: secret(), id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), home, cid, room, name: c.name, table: /^me$/i.test(table) ? '' : String(table).slice(0, 40), state: 'there', at: Date.now(), start, won, fights: 0, dead: false };
      if (!write([...l.filter(s => s !== was && !(s.cid === cid && s.state === 'left')), stay])) return '';
      const b = getBag(), sheet = { ...copy(start), temporary: { visit: true, stay: stay.id, home, room, at: stay.at, since: 1e9 } }; b.characters = [...chars().filter(x => x.id !== cid), sheet]; save(); return cid;
    },
    /** What the table says of the copies there: {won, dead(cid)}. */
    tell(room, { won = 0, dead = () => false }) {
      const l = read(); let n = 0; for (const s of l) if (s.room === room && s.state === 'there') { const d = !!dead(s.cid), f = Math.max(0, won - s.won); if (d !== s.dead || f !== s.fights) { s.dead = d; s.fights = f; n++; } } if (n) write(l);
    },
    /** What the table needs to look after a hero who is left with the party: {key, items: the ids of what they brought, cp: the coins they brought}. */
    lodging(room, cid) { const s = read().find(x => x.room === room && x.cid === cid && x.state === 'there'); return s ? { key: s.key || '', items: (s.start.items || []).map(i => i.id), cp: purseCopper(cleanPurse(s.start.purse)) } : null; },
    /** The table has them now: the copy leaves this bag. */
    lodged(room, cid) {
      const l = read(), s = l.find(x => x.room === room && x.cid === cid && x.state === 'there'), c = s && find(cid); if (!s || !s.key) return false;
      s.state = 'left'; s.since = Date.now(); if (c) { const { temporary: _t, log: _l, ...now } = copy(c); s.now = now; } if (!write(l)) return false;
      getBag().characters = chars().filter(x => !(x.id === cid && x.temporary && x.temporary.stay)); save(); return true;
    },
    /** The heroes of this device that were left at a table (all tables without `room`). */
    left: (room = '') => read().filter(s => s.state === 'left' && (!room || s.room === room)).map(s => ({ id: s.id, cid: s.cid, key: s.key, name: (find(s.home) || s).name, table: s.table, since: s.since })),
    /** The table sent one home: `sheet` as they are now. */
    fetched(room, cid, { sheet, won = 0, dead = false }) {
      const l = read(), s = l.find(x => x.room === room && x.cid === cid && x.state === 'left'), c = s && (normalizeCharacter(sheet) || {}).character; if (!c || c.id !== cid) return false;
      const { temporary: _t, log: _l, notes: _n, ...now } = c; Object.assign(s, { state: 'back', now, dead: !!dead || deathOf(c).dead, fights: Math.max(0, (won | 0) - s.won) }); return write(l);
    },
    /** A file from the table that has them (homeFile): {name} or {error}. Opened twice, it brings nothing twice: the stay is over after the first time. */
    opened(o) {
      if (!o || typeof o !== 'object' || !(o.version <= HOME_VERSION)) return { error: 'That file is from a newer version of the game. Reload the page and try again.' };
      const s = read().find(x => x.cid === o.cid && x.key && x.key === o.key); if (!s) return { error: 'Nobody in this bag is waiting for that file. It opens once, on the device the hero was lent from.' };
      if (s.state !== 'left') return { error: s.state === 'back' ? `${s.name} is back already. See the top of this page.` : `${s.name} is still at that table.` };
      return api.fetched(s.room, s.cid, { sheet: o.sheet, won: o.won, dead: o.dead === true }) ? { name: (find(s.home) || s).name } : { error: 'That file could not be read.' };
    },
    /** Whoever's table is no longer the one on this device is back. */
    sweep(room = '') {   // `room`: the table this page is at, when it is at one: what is stored may lag behind
      const l = read(); if (!l.some(s => s.state === 'there')) return false; room = room || onTable(); let n = 0;
      for (const s of l) if (s.state === 'there' && s.room !== room) { const c = find(s.cid); s.state = 'back'; s.dead = s.dead || (!!c && deathOf(c).dead); if (c) { const { temporary: _t, log: _l, ...now } = copy(c); s.now = now; } n++; }
      if (!n || !write(l)) return false; const ids = new Set(l.filter(s => s.state === 'back').map(s => s.cid)); getBag().characters = chars().filter(c => !(ids.has(c.id) && c.temporary && c.temporary.stay)); save(); return true;
    },
    /** Those who are back: [{id, name, table, fights, dream, lines, home: the sheet at home or null, dead: dead at home}]. */
    back: () => read().filter(s => s.state === 'back').map(s => { const home = find(s.home) || null, dream = dreamt(s.now || s.start, s.dead); return { id: s.id, name: (home || s).name, table: s.table, fights: s.fights, dream, lines: dream ? [] : differenceOf(s.start, s.now || s.start), home, dead: !!home && deathOf(home).dead }; }),
    /** Where a hero of the bag stands: {at: ['Ben', ''] (whose tables their copies are at, '' when that has no name), left: the same for those left with the party, news: something to bring home, dream: one of the copies died}. */
    of(home) {
      const l = read().filter(s => s.home === home), b = l.filter(s => s.state === 'back'), dream = s => dreamt(s.now || s.start, s.dead);
      return { at: l.filter(s => s.state === 'there').map(s => s.table), left: l.filter(s => s.state === 'left').map(s => s.table), news: b.some(s => !dream(s) && differenceOf(s.start, s.now || s.start).length > 0), dream: b.some(dream) };
    },
    /** Bring the ticked lines home; the others are left there for good. Returns the remarks, or null when it could not be done. */
    settle(id, ticked = null) {
      const l = read(), s = l.find(x => x.id === id), b = getBag(), i = s ? chars().findIndex(c => c.id === s.home) : -1; if (!s || i < 0) return null;
      const was = copy(b.characters[i]), dream = dreamt(s.now || s.start, s.dead), lines = dream ? [] : differenceOf(s.start, s.now || s.start), on = lines.filter(x => !ticked || ticked.includes(x.id)), from = s.table ? `${s.table}'s table` : 'another table';
      if (!write(l.filter(x => x !== s))) return null; const r = applyTo(b.characters[i], lines, on.map(x => x.id)); b.characters[i] = r.sheet;
      if (dream || on.length) ops().event(s.home, 'note', dream ? `Dreamt of dying at ${from}` : `Back from ${from}: ${on.map(x => x.text).join('; ')}`, { kind: 'stay' });
      undo = { stay: s, was, is: JSON.stringify(b.characters[i]) }; save(); return r.notes;
    },
    mayUndo: () => !!undo && JSON.stringify(find(undo.stay.home) || null) === undo.is,
    undo() { if (!api.mayUndo()) return false; const b = getBag(), i = chars().findIndex(c => c.id === undo.stay.home); if (!write([...read(), undo.stay])) return false; b.characters[i] = undo.was; undo = null; save(); return true; },
    /** The hero at home was deleted meanwhile: the one who came back is kept as a new character. */
    adopt(id) {
      const l = read(), s = l.find(x => x.id === id), c = s && (normalizeCharacter(s.now || s.start) || {}).character; if (!c || s.dead) return ''; const b = getBag();
      c.id = uniqueId(s.home, new Set(chars().map(x => x.id))); c.name = uniqueName(chars().map(x => x.name), c.name); b.characters.push(c); write(l.filter(x => x !== s)); save(); return c.id;
    },
    drop(id) { write(read().filter(x => x.id !== id)); },
  };
  return api;
}
