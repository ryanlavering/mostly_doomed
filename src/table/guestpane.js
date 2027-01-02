/* MD-129 (docs/design/guests.md): guests at a running game, the device side. State: g/own, g/sit, g/stand (guests.js). The sheet goes by whisper, never in an op.
   A guest asks for a hero, gets the sheet, and only then sits: until the g/sit op the bot plays on, and from the g/stand op it plays again. So no moment has nobody playing the hero.
   On the guest's device the sheet only visits (temporary.visit): it is in no list, is not offered for saving, and goes when the hero is given back. */
import { giLabel } from '../art/icons.js';
import { host } from './host.js';
import { guestEntry, guestsOf, guestly, holdsNone, uidOf, keyOf, entriesOf } from './owners.js';
import { activeKey } from './encounter.js';
import { cardFor, unseat } from './party.js';
import { normalizeCharacter, levelOf, deathOf, DEFAULT_RULES } from '../characters.js';
import { isGone } from './dead.js';
import { signOf } from './guestclock.js';
import { homeSheets } from './sheets.js';

export const AWAY_MS = 20000, SEND_MS = 700, ASK_MS = 8000;
const room = t => (t.meta && t.meta.roomId) || 'x';
const REC = t => `md.table.visit.${room(t)}.${(t.view() || {}).me || ''}`, FOLD = t => 'md.table.watching.' + room(t);
const read = t => { try { return JSON.parse(localStorage.getItem(REC(t))); } catch { return null; } };
const write = (t, v) => { try { v ? localStorage.setItem(REC(t), JSON.stringify(v)) : localStorage.removeItem(REC(t)); } catch {} };
const folded = t => { try { return sessionStorage.getItem(FOLD(t)) === '1'; } catch { return false; } };
const fold = (t, on) => { try { on ? sessionStorage.setItem(FOLD(t), '1') : sessionStorage.removeItem(FOLD(t)); } catch {} };

const fresh = id => ({ room: id, ask: null, step: '', note: '', card: '', sheet: null, due: 0, again: 0, off: {}, sat: {}, lodge: null, fetch: null, followed: {}, holding: false, tapped: 0, warn: 0, lax: false, why: '', back: null });
let mem = fresh('');
const use = t => { if (mem.room !== room(t)) mem = fresh(room(t)); return mem; };
const chars = () => (((host() || {}).bag || {}).characters) || [];
const sheetOf = cid => chars().find(c => c.id === cid);
const visits = () => chars().filter(c => c.temporary && c.temporary.visit && !c.temporary.stay);   // a copy of one's own stays as long as its table does (MD-258)
const nameOf = (g, cid) => (Object.values(g.cards || {}).find(c => c.card.cid === cid) || { card: {} }).card.name || 'the hero';
const copyOf = (t, cid) => { const S = (host() || {}).stays; return S ? S.copyId(cid, room(t)) : ''; };
const dmOf = v => (v.game && v.game.dm) || v.host;

/* ---- pure ---- */
/** A sheet as it visits: nothing anybody wrote in the margin, not to be shared, and marked so no list or file takes it. */
export function visiting(raw, at = 0, where = '') {
  const c = (normalizeCharacter(raw) || {}).character; if (!c) return null;
  const { notes: _n, public: _p, temporary: _t, ...rest } = c;
  const l = ((raw && raw.temporary) || {}).lent;   // a friend's hero: what they brought is not to be sold by whoever plays them (MD-258); the key stays at the table
  return { ...rest, temporary: { visit: true, room: where, at, since: 1e9, ...(l ? { lent: { items: l.items, cp: l.cp } } : {}) } };
}
const HELD = ['hp', 'items', 'xp'], PLAY = [...HELD, 'slots', 'pools', 'purse', 'conditions', 'exhaustion', 'death', 'hdUsed', 'form', 'active'];
/** Only what play changes comes back into the table's own sheet; what the sheet no longer carries (a condition ended, a purse spent) goes. */
export function takePlay(mine, raw) {
  const back = (normalizeCharacter(raw) || {}).character; if (!back || !mine || back.id !== mine.id) return false;
  for (const k of PLAY) {
    if (back[k] !== undefined) mine[k] = k === 'hp' && mine.hp ? { ...mine.hp, ...back.hp, max: mine.hp.max, cur: Math.min(mine.hp.max, back.hp.cur ?? back.hp.max) } : back[k];
    else if (!HELD.includes(k)) delete mine[k];
  }
  return true;
}

/* ---- the guest's device ---- */
function drop(keep = '') { const pd = host(); if (!pd || !pd.charOps) return; let n = 0; for (const c of [...visits()]) if (c.id !== keep) { pd.charOps.remove(c.id); n++; } if (n) pd.save(); }
/** The table is left or closed: nothing of a visit stays behind. */
export const dropVisits = () => { if (visits().length) drop(); };
function ask(t, cid, again = false) {
  const m = use(t), v = t.view(), g = v.game, own = sheetOf(cid);
  if (own && !(own.temporary && own.temporary.visit)) { m.note = `You have a character of your own saved as ${own.name}, so you cannot take this one.`; t.emit('state'); return; }
  m.ask = { cid, at: Date.now() }; m.note = ''; m.step = '';
  if (!t.whisper(dmOf(v), { t: 'sit?', cid })) { m.ask = null; if (!again) m.note = 'The table is not answering. Try again.'; }
  t.emit('state');
}
function arrived(t, d) {
  const m = use(t), pd = host(), cid = m.ask && m.ask.cid; if (!cid || d.cid !== cid || !pd || !pd.bag) return;
  const c = visiting(d.sheet, Date.now(), room(t)), mineAlready = sheetOf(cid); m.ask = null;
  if (!c || c.id !== cid || (mineAlready && !(mineAlready.temporary && mineAlready.temporary.visit))) return;
  const list = pd.bag.characters, i = list.findIndex(x => x.id === cid); if (i < 0) list.push(c); else list[i] = c; pd.save();
  const v = t.view(), me = v.me, held = () => (guestEntry(t.view().game, me) || { card: {} }).card.cid === cid;
  if (!held()) t.submit('g/sit', { cid, who: (v.members.find(x => x.me) || {}).name });
  if (held()) { try { localStorage.removeItem('md.table.cid'); } catch {} write(t, { cid, name: c.name }); m.card = ''; m.sheet = null; m.due = 0; }
  else { drop(); m.note = `Somebody else has ${c.name} now.`; }
  t.emit('state');
}
/** The sheet as it stands, to the table. */
function send(t, cid) { const ch = sheetOf(cid), v = t.view(); if (ch) t.whisper(dmOf(v), { t: 'sitback', cid, sheet: JSON.parse(JSON.stringify(ch)) }); }
/** Give the hero back: the sheet first, then the seat. */
export function standUp(t) {
  const v = t.view(), e = guestEntry(v.game, v.me); if (!e) return;
  const cid = e.card.cid; send(t, cid); write(t, null); t.submit('g/stand', { cid }); drop(); t.emit('state');
}
/* ---- MD-258: a hero of one's own stays with the party when their person goes, and is fetched again ----
   Nothing goes on one side before the other has it: the table keeps the sheet and only then lodges them (g/lodge); the copy leaves this bag when that shows. Home again: the sheet first, then `homeok`, then the seat is taken away. The key proves whose hero it is; it goes by whisper only. */
const stays = () => (host() || {}).stays;
const leftHere = t => { const S = stays(); return S ? S.left(room(t)) : []; };
const ownHere = (g, me) => entriesOf(g, me).filter(([, c]) => !c.away && !c.guest && !isGone(g, 'c:' + c.card.cid)).map(([, c]) => c.card.cid).filter(cid => { const c = sheetOf(cid); return c && c.temporary && c.temporary.stay; });
function lodge(t) {
  const m = use(t), v = t.view(), S = stays(); let n = 0;
  for (const cid of ownHere(v.game, v.me)) { const d = S.lodging(room(t), cid); if (d && d.key && t.whisper(dmOf(v), { t: 'lodge?', cid, ...d, sheet: JSON.parse(JSON.stringify(sheetOf(cid))) })) n++; }
  m.lodge = n ? Date.now() : null; m.note = n ? '' : 'The table is not answering. Try again.'; t.emit('state');
}
function fetchHome(t, x) { const m = use(t), v = t.view(), e = guestEntry(v.game, v.me); if (e && e.card.cid === x.cid) send(t, x.cid); m.note = ''; m.fetch = { ...x, at: Date.now() }; if (!t.whisper(dmOf(v), { t: 'home?', cid: x.cid, key: x.key })) { m.fetch = null; m.note = 'The table is not answering. Try again.'; } t.emit('state'); }
/** The guest's side, every tick. */
function tickLent(t, v, now) {
  const m = use(t), S = stays(), g = v.game; if (!S) return;
  for (const c of Object.values(g.cards)) if (!c.away && c.seat && c.bot && ((sheetOf(c.card.cid) || {}).temporary || {}).stay && S.lodging(room(t), c.card.cid) && S.lodged(room(t), c.card.cid)) { try { if (localStorage.getItem('md.table.cid') === c.card.cid) localStorage.removeItem('md.table.cid'); } catch {} t.emit('state'); }
  if (m.lodge && !ownHere(g, v.me).length) { m.lodge = null; dropVisits(); homeSheets(); t.leave(); return; }
  if (m.lodge && now - m.lodge > ASK_MS) { m.lodge = null; m.note = 'The table did not answer. Try again.'; t.emit('state'); }
  if (m.fetch && now - m.fetch.at > ASK_MS) { m.fetch = null; m.note = 'The table did not answer. Try again.'; t.emit('state'); }
}
/** The table's side. */
function lentWhisper(t, from, d, cid) {
  const v = t.view(), g = v.game, mine = sheetOf(cid), L = mine && mine.temporary && mine.temporary.lent, here = (v.members || []).some(x => x.uid === from);
  if (d.t === 'lodge?') {
    const own = here && g.own && Object.entries(g.cards).some(([id, c]) => !c.away && !c.guest && c.card.cid === cid && uidOf(id, c) === from && guestly(g, c)) && !isGone(g, 'c:' + cid); if (!own || !/^[0-9a-f]{24}$/.test(d.key) || (mine && !L)) return;
    const c = visiting(d.sheet); if (!c || c.id !== cid) return;
    c.temporary = { room: room(t), at: Date.now(), since: 1e9, lent: { key: d.key, items: (Array.isArray(d.items) ? d.items : []).slice(0, 300).map(x => String(x).slice(0, 60)), cp: Math.max(0, d.cp | 0) } };
    const list = host().bag.characters, i = list.findIndex(x => x.id === cid); if (i < 0) list.push(c); else list[i] = c; host().save();
    t.submit('g/lodge', { cid }); t.emit('state'); return;
  }
  if (!L || !L.key || d.key !== L.key || !here) { if (d.t === 'home?') t.whisper(from, { t: 'homeno', cid, why: 'gone' }); return; }
  const gone = isGone(g, 'c:' + cid), fight = !gone && g.enc && (g.enc.phase === 'combat' || g.enc.phase === 'rolling') && !g.enc.defeat;
  if (d.t === 'home?') { t.whisper(from, fight ? { t: 'homeno', cid, why: 'fight' } : { t: 'homesheet', cid, sheet: visiting(mine), dead: gone, won: (g.tally || {}).won | 0 }); return; }
  if (gone) { delete mine.temporary.lent; host().save(); return; }   // homeok: the dead stay where they fell, and are the table's own from now on
  const e = guestsOf(g).find(([, c]) => c.card.cid === cid); if (e) { if (uidOf(...e) !== from) t.whisper(uidOf(...e), { t: 'took', cid, why: 'home' }); t.submit('g/stand', { cid }); }
  unseat(t, cid); host().charOps.remove(cid); host().save(); t.emit('state');
}

/** MD-258 (scenario 33): the file that takes a friend's hero home, for when the two are never online together; null for anybody else, in a fight, or while the friend plays them. */
export function homeFile(g, cid) {
  const c = sheetOf(cid), L = c && c.temporary && c.temporary.lent, e = Object.values(g.cards).find(x => !x.away && x.card.cid === cid); if (!L || !L.key || !e || e.guest) return null;
  const dead = isGone(g, 'c:' + cid); if (!dead && g.enc && ['combat', 'rolling'].includes(g.enc.phase) && !g.enc.defeat) return null;
  const { temporary: _t, log: _l, ...sheet } = visiting(c); return { format: 'mostly-doomed-home', version: 1, cid, key: L.key, won: (g.tally || {}).won | 0, dead, sheet };
}
const sent = new Set();
/** On the hero's card, for the table's device. */
export function homeFileRow(t, g, cid, $) {
  const c = sheetOf(cid); if (!((c && c.temporary && c.temporary.lent) || {}).key) return null; const o = homeFile(g, cid), tag = room(t) + cid, name = c.name;
  const save = () => { const f = homeFile(t.view().game, cid); if (!f) return; const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(f)], { type: 'application/json' })); a.href = url; a.download = `mostly-doomed-${name.normalize('NFKD').replace(/[^\w -]/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'hero'}-goes-home.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); sent.add(tag); t.emit('state'); };
  return $('div', { 'data-homefile': '' }, $('p', { class: 'muted' }, sent.has(tag) ? `Saved. Send the file to ${name}'s player. Once it is opened, what ${name} gains here stays here.` : `${name} is a friend's hero. Their player can take them home from the menu, or you can send a file.`),
    $('div', { class: 'row' }, $('button', Object.assign({ class: 'small', style: 'min-height:44px', onclick: save }, o ? {} : { disabled: '' }), sent.has(tag) ? 'Save the file again' : `Send ${name} home as a file`)), o ? null : $('p', { class: 'muted' }, 'Not during a fight, or while their player has them.'));
}

/** MD-258: at a table that runs itself a guest's own hero plays as a copy; what happens there comes home when the stay is over, and only what its owner wants. One who stands on the map already goes on as they are. */
function sendCopy(t, v) {
  const S = (host() || {}).stays, g = v.game, me = v.me; if (!S || !g.own || guestEntry(g, me)) return;
  let cid = ''; try { cid = localStorage.getItem('md.table.cid') || ''; } catch {} const c = cid && sheetOf(cid);
  if (c && !c.temporary && !(g.pos['c:' + cid] && entriesOf(g, me).some(([, e]) => !e.away && e.card.cid === cid))) {
    const id = S.begin(cid, room(t), { table: (v.members.find(x => x.uid === dmOf(v)) || {}).name || '', won: (g.tally || {}).won | 0 });
    try { id ? localStorage.setItem('md.table.cid', id) : localStorage.removeItem('md.table.cid'); } catch {} if (!id) use(t).note = `${c.name} cannot join here.`;
  }
  S.tell(room(t), { won: (g.tally || {}).won | 0, dead: x => isGone(g, 'c:' + x) });
}
function tickGuest(t, v, now) {
  tickLent(t, v, now); if (!t.active) return; sendCopy(t, v); const m = use(t), g = v.game, me = v.me, e = guestEntry(g, me), rec = read(t);
  if (m.ask && now - m.ask.at > ASK_MS) { m.ask = null; m.note = 'The table did not answer. Try again.'; t.emit('state'); }
  m.holding = entriesOf(g, me).some(([, c]) => !c.away && guestly(g, c)); if (!m.holding) { m.warn = 0; m.lax = false; } else listen(t);
  drawWarn(t);
  if (!e) {
    if (rec) { write(t, null); fold(t, false); m.note = ''; m.back = { cid: rec.cid, name: rec.name }; t.emit('state'); }
    if (!m.ask) dropVisits();
    return;
  }
  const cid = e.card.cid, ch = sheetOf(cid);
  if (m.back) { m.back = null; m.why = ''; }
  if (!ch) { if (!m.ask && now > m.again) { m.again = now + ASK_MS; ask(t, cid, true); } return; }   // the sheet is gone from this device (the start screen, another tab): once more
  if (!rec) write(t, { cid, name: ch.name });
  const card = cardFor(ch), sig = JSON.stringify(card);
  if (sig !== m.card) { m.card = sig; t.submit('g/card', { card }); }
  const full = JSON.stringify(ch);
  if (full !== m.sheet) { m.sheet = full; m.due = now + SEND_MS; }   // also the first time: after a reload nobody knows what the table has heard
  if (m.due && now >= m.due) { m.due = 0; send(t, cid); }
}

/* ---- the table's device ---- */
/** The table's copy of a guest's hero follows what everybody sees of it, so the bot has the right numbers even if the guest's last word never came. */
function follow(card) {
  const ch = sheetOf(card.cid), sig = JSON.stringify([card.hp, card.conds]); if (!ch || mem.followed[card.cid] === sig) return;   // only news: what the table did with its own copy stands until the guest says otherwise
  mem.followed[card.cid] = sig;
  let changed = false;
  if (card.hp && ch.hp && Number.isFinite(card.hp.cur) && ch.hp.cur !== card.hp.cur) { ch.hp = { ...ch.hp, cur: Math.max(0, Math.min(ch.hp.max, card.hp.cur)) }; changed = true; }
  if (Array.isArray(card.conds) && JSON.stringify(card.conds) !== JSON.stringify(ch.conditions || [])) { ch.conditions = [...card.conds]; changed = true; }
  if (changed) host().save();
}
function tickTable(t, v, own, now) {
  const m = use(t), g = v.game;
  if (!!g.own !== own) t.submit('g/own', { on: own });   // before anybody joins: a guest's device has to know it with the first look, or their own hero sits down instead of a copy (MD-258)
  for (const [id, c] of Object.entries(g.cards || {})) {
    if (c.away || !guestly(g, c)) continue;
    const uid = uidOf(id, c), cid = c.card.cid, there = (v.members || []).find(x => x.uid === uid);
    if (c.guest) { m.sat[cid] = { uid, at: now }; follow(c.card); }   // also while they are gone: their last card may be newer than our sheet
    if (there && there.online) delete m.off[uid];
    else if (now - (m.off[uid] ||= now) >= AWAY_MS) { t.submit('g/stand', { cid }); }
  }
  if (g.own) clearAway(t);
}
/** A guest's own character that has left is off the board too: nobody would ever play its turn. */
function clearAway(t) {
  for (const c of Object.values(t.view().game.cards || {})) {
    const g = t.view().game, key = keyOf(c);
    if (!c.away || !guestly(g, c) || !g.pos[key] || Object.values(g.cards).some(x => !x.away && keyOf(x) === key)) continue;
    if (g.enc && g.enc.phase === 'combat' && activeKey(g) === key) t.submit('g/endturn', {});
    t.submit('g/unplace', { key });
  }
}
/* ---- nobody waits long: what the guest sees of the table's clock (guestclock.js) ---- */
let heard = null;   // the table whose taps are listened to
/** A tap or a key on a guest's device is a sign of them: it says so to the table, and the wait starts again. */
function listen(t) {
  if (heard === t || typeof document === 'undefined') return; heard = t;
  const here = () => {
    const m = mem, v = t.active && t.view(); if (!v || !v.ready || !m.holding || Date.now() - m.tapped < 700) return;
    if (t.whisper(dmOf(v), { t: 'here' })) { m.tapped = Date.now(); m.warn = 0; drawWarn(t); }
  };
  document.addEventListener('pointerdown', here, true); document.addEventListener('keydown', here, true);
}
function drawWarn(t) {
  const d = typeof document !== 'undefined' && document.getElementById('tabledrawer'); if (!d) return;
  const m = mem, left = m.warn ? Math.ceil((m.warn - Date.now()) / 1000) : 0;
  const text = !m.holding || (t.view().game || {}).halt ? '' : m.lax ? 'The table stopped waiting for you.' : left > 0 ? `The table plays for you in ${left} s` : '';
  let box = d.querySelector(':scope > .guestwarn');
  if (!text) { if (box) box.remove(); return; }
  if (!box) {
    box = document.createElement('div'); box.className = 'guestwarn'; box.setAttribute('role', 'status');
    box.style.cssText = 'display:flex;gap:8px;align-items:center;justify-content:space-between;flex:none;padding:8px 10px;margin:4px 0;border:2px solid #e0a82e;border-radius:10px;font-size:16px';
    const b = document.createElement('button'); b.type = 'button'; b.textContent = 'I am here'; b.style.cssText = 'min-height:44px;min-width:96px;flex:none;font-size:15px';   // the tap itself is the sign
    box.append(document.createElement('span'), b); d.querySelector(':scope > .tdroot').before(box);
  }
  if (box.firstChild.textContent !== text) box.firstChild.textContent = text;
}
/** The table takes a hero back for the bots (its person, on the hero's card). */
export function giveBack(t, cid) {
  const e = guestsOf(t.view().game).find(([, c]) => c.card.cid === cid); if (!e) return;
  t.whisper(uidOf(...e), { t: 'took', cid, why: 'table' }); t.submit('g/stand', { cid });
}
/** Every tick, on every device. `own`: this device runs a Just me table. */
export function tickGuests(t, v, own, now = Date.now()) {
  if (!v.ready || !host() || !host().bag) return;
  if (dmOf(v) === v.me) tickTable(t, v, own, now); else tickGuest(t, v, now);
}
/** The sheet's whispers. True when it was one of ours. */
export function guestWhisper(t, from, d) {
  if (!['sit?', 'sitsheet', 'sitno', 'sitback', 'sitplay', 'here', 'warn', 'lax', 'took', 'lodge?', 'home?', 'homeok', 'homeno', 'homesheet'].includes(d.t)) return false;
  const v = t.view(), g = v.game, m = use(t), isDM = dmOf(v) === v.me, cid = String(d.cid || '');
  if (d.t === 'here') { if (isDM) signOf(t, from); return true; }
  if (['lodge?', 'home?', 'homeok'].includes(d.t)) { if (isDM && from !== v.me) lentWhisper(t, from, d, cid); return true; }
  if (d.t === 'homeno' || d.t === 'homesheet') {
    const x = m.fetch, S = stays(); if (isDM || from !== dmOf(v) || !x || x.cid !== cid || !S) return true; m.fetch = null;
    if (d.t === 'homeno') m.note = d.why === 'fight' ? `${x.name} is in a fight. Ask again after it.` : `${x.name} is no longer here.`;
    else if (S.fetched(room(t), cid, { sheet: d.sheet, won: d.won, dead: d.dead })) { t.whisper(from, { t: 'homeok', cid, key: x.key }); const e = guestEntry(g, v.me); if (e && e.card.cid === cid) write(t, null); m.note = `${x.name} goes home. What they bring is on the start screen and in Characters.`; }
    else m.note = `${x.name} could not be fetched. Try again.`;
    t.emit('state'); return true;
  }
  if (['sitplay', 'warn', 'lax', 'took'].includes(d.t)) {   // from the table alone
    if (isDM || from !== dmOf(v)) return true;
    if (d.t === 'warn') m.warn = d.s > 0 ? Date.now() + Math.min(600, d.s) * 1000 : 0;
    else if (d.t === 'lax') m.lax = d.on === true;
    else if (d.t === 'took') { m.why = d.why === 'table' || d.why === 'home' ? d.why : 'idle'; t.emit('state'); }
    else { const e = guestEntry(g, v.me), mine = e && e.card.cid === cid && sheetOf(cid); if (mine && mine.temporary && takePlay(mine, d.sheet)) { host().save(); try { host().refreshSheet && host().refreshSheet(); } catch {} m.sheet = JSON.stringify(mine); t.emit('state'); } }
    drawWarn(t); return true;
  }
  if (d.t === 'sit?' && isDM) {
    const e = guestEntry(g, from), again = !!e && e.card.cid === cid;
    const free = g.own && (v.members || []).some(x => x.uid === from) && holdsNone(g, from) && !isGone(g, 'c:' + cid) && Object.values(g.cards).some(c => !c.away && c.seat && c.bot && c.card.cid === cid);
    const ch = (again || free) && sheetOf(cid), sheet = ch && visiting(ch);
    t.whisper(from, sheet ? { t: 'sitsheet', cid, sheet } : { t: 'sitno', cid });
  } else if (d.t === 'sitback' && isDM) {
    const e = guestEntry(g, from), was = m.sat[cid];
    const sits = (e && e.card.cid === cid) || (was && was.uid === from && Date.now() - was.at < 5000 && !guestsOf(g).some(([, c]) => c.card.cid === cid));   // or has only just stood up
    const mine = sits && sheetOf(cid);
    if (mine && takePlay(mine, d.sheet)) { host().save(); t.emit('state'); }
  } else if (from === dmOf(v)) {
    if (d.t === 'sitsheet') arrived(t, d);
    else if (m.ask && m.ask.cid === cid) { m.ask = null; m.note = `${nameOf(g, cid)} is not free now.`; t.emit('state'); }
  }
  return true;
}

/* ---- what a guest sees ---- */
/** A member who is not the table's device, at a table that runs itself. */
const isVisitor = v => !!(v && v.game && v.game.own && v.me && dmOf(v) !== v.me && (v.members || []).some(x => x.me));
const watching = v => isVisitor(v) && holdsNone(v.game, v.me);
function bring(t, id) { try { localStorage.setItem('md.table.cid', id); } catch {} const m = use(t); m.step = ''; m.note = ''; t.emit('state'); }
async function random(t) {
  const pd = host(), g = t.view().game; if (!pd || !pd.randomCharacter) return;
  bring(t, await pd.randomCharacter({ system: g.rules || DEFAULT_RULES })); pd.save();
}
/** The card over the log: "You are watching. Join in?" */
export function guestCards({ t, view, $ }) {
  if (!watching(view) || folded(t) || view.members.some(m => m.uid === dmOf(view) && !m.online)) return [];   // nobody to ask while the table is away (standinpane.js says so)
  const m = use(t), g = view.game, b = (label, onclick, attrs = {}) => $('button', Object.assign({ type: 'button', class: 'small', onclick }, attrs), label);
  const row = (...x) => $('div', { class: 'row' }, ...x), go = step => () => { m.step = step; m.note = ''; t.emit('state'); };
  const step = m.ask ? 'fetch' : m.step || 'main';
  const card = (line, ...rows) => [$('div', { class: 'card', 'data-qk': 'guest', 'data-status': '', 'data-guest': step }, $('p', { class: 'qline' }, line), m.note ? $('p', { role: 'status', 'data-guestnote': '' }, m.note) : null, ...rows)];
  if (step === 'fetch') return card(`Fetching ${nameOf(g, m.ask.cid)}…`, row(b('‹ Back', () => { m.ask = null; t.emit('state'); })));
  if (m.back && !m.step) {
    const { cid, name } = m.back, seat = Object.values(g.cards).some(c => !c.away && c.seat && c.bot && c.card.cid === cid) && !isGone(g, 'c:' + cid), done = () => { m.back = null; m.why = ''; m.note = ''; };
    return [$('div', { class: 'card', 'data-qk': 'guest', 'data-status': '', 'data-guest': 'back' }, $('p', { class: 'qline' }, m.why === 'home' ? `${name} went home with the one they belong to.` : m.why === 'table' ? `The table gave ${name} back to the bots.` : 'The bots took over while you were away.'),
      m.note ? $('p', { role: 'status', 'data-guestnote': '' }, m.note) : null,
      row(...(seat ? [b(`Take ${name} back`, () => ask(t, cid), { 'data-sit': cid })] : []), b(seat ? 'Just watch' : 'OK', () => { done(); if (seat) fold(t, true); t.emit('state'); })))];
  }
  if (step === 'bring') {
    const rules = g.rules || DEFAULT_RULES, seated = new Set(Object.values(g.cards).filter(c => !c.away).map(c => c.card.cid));
    const mine = chars().filter(c => !c.temporary && (c.system || DEFAULT_RULES) === rules && !seated.has(c.id) && !deathOf(c).dead && ![c.id, copyOf(t, c.id)].some(x => seated.has(x) || isGone(g, 'c:' + x))).slice(0, 6);
    return card('Who joins? They come in at the next scene.', mine.length ? $('p', { class: 'muted' }, 'A copy plays here. Afterwards you choose what comes home.') : null, ...mine.map(c => row(b(`${c.name} · ${[c.class, levelOf(c)].filter(Boolean).join(' ')}`, () => bring(t, c.id), { 'data-bring': c.id }))),
      row(b('A random one', ev => { ev.target.disabled = true; random(t).catch(e => console.warn('guest character', e)); }), b('‹ Back', go(''))));
  }
  if (m.fetch) return card(`Fetching ${m.fetch.name}…`, row(b('‹ Back', () => { m.fetch = null; t.emit('state'); })));
  const free = Object.values(g.cards).filter(c => !c.away && c.seat && c.bot && !isGone(g, 'c:' + c.card.cid));
  const mine = leftHere(t).find(x => Object.values(g.cards).some(c => !c.away && c.card.cid === x.cid));
  if (mine && m.step !== 'all') {
    const dead = isGone(g, 'c:' + mine.cid), play = free.some(c => c.card.cid === mine.cid);
    return card(dead ? `${mine.name} lies dead here.` : play ? `${mine.name} is here, with the party.` : `${mine.name} is here. Somebody else plays them.`,
      play ? row(b(`Play ${mine.name}`, () => ask(t, mine.cid), { 'data-sit': mine.cid })) : null, row(b(`Take ${mine.name} home`, () => fetchHome(t, mine), { 'data-takehome': mine.cid })), row(b('Something else', go('all'))));
  }
  return card('You are watching. Join in?', ...free.map(({ card: c }) => row(b(`Play ${[c.name, [c.cls, c.level].filter(Boolean).join(' '), c.hp ? `${c.hp.cur}/${c.hp.max} HP` : ''].filter(Boolean).join(' · ')}`, () => ask(t, c.cid), { 'data-sit': c.cid }))),
    row(b('Bring my own', go('bring')), b('Just watch', () => { fold(t, true); t.emit('state'); })));
}
/** Folded to a chip in the top line. */
export function joinChip({ t, view, $ }) {
  return watching(view) && folded(t) ? $('button', { type: 'button', class: 'take', 'data-joinchip': '', 'aria-label': 'Join in', onclick: () => { fold(t, false); t.emit('state'); } }, 'Join in') : null;
}
/** A guest's way out, in the menu: it says what becomes of the hero, and does it. */
export function leaveRow({ t, view, $ }) {
  if (!isVisitor(view)) return [];
  const e = guestEntry(view.game, view.me), own = entriesOf(view.game, view.me).filter(([, c]) => !c.away && !c.guest).map(([, c]) => c.card.name);
  const m = use(t), stay = ownHere(view.game, view.me), names = stay.map(cid => nameOf(view.game, cid)).join(', '), small = w => $('small', { style: 'display:block;font-size:14px' }, w);
  const mine = e && leftHere(t).find(x => x.cid === e.card.cid), busy = m.lodge || m.fetch;
  return [...(m.note ? [$('p', { role: 'status', 'data-leavenote': '' }, m.note)] : []),
    ...(stay.length ? [$('button', { type: 'button', class: 'mout', 'data-lodge': '', ...(busy ? { disabled: '' } : {}), onclick: () => lodge(t) }, ...giLabel('leave', m.lodge ? 'Leaving…' : `Leave ${names} with the party`), small('The bots play them'))] : []),
    ...(mine ? [$('button', { type: 'button', class: 'mout', 'data-takehome': mine.cid, ...(busy ? { disabled: '' } : {}), onclick: () => fetchHome(t, mine) }, ...giLabel('leave', m.fetch ? 'Fetching…' : `Take ${mine.name} home`), small('You choose what comes home'))] : []),
    $('button', { type: 'button', class: 'mout', 'data-leavetable': '', onclick: () => { standUp(t); dropVisits(); homeSheets(); t.leave(); } }, ...giLabel('leave', 'Leave the table'), e || own.length ? $('small', { style: 'display:block;font-size:14px' }, e ? `${e.card.name} goes back to the bots` : `${own.join(', ')} ${own.length > 1 ? 'come' : 'comes'} home with you`) : null)];
}
