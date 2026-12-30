/* PD-464: the Undo on the log line, and 7b: a snapshot before each attack, spell, potion, HP by hand, condition, loot, rest, XP or rewind: the last 10, in the memory of the DM's device only
   (never sent, never in the game state). A player keeps their own sheet as it was and asks the DM over the whisper channel. 7a (moves and the like) is the g/unstep op (unstep.js). */
import { captureSnap, restoreSnap } from './snapctl.js';
import { sheetOf, sheetPatch } from './snapshot.js';
import { encode } from '../map/grid.js';
import { isMonsterKey } from './encounter.js';
import { follow } from './hands.js';
import { nameOf } from './now.js';
import { stripNote } from './nowpane.js';
import { host } from './host.js';
import { owns, firstOf, keyOf } from './owners.js';
import { handEntry } from './hand.js';

const WAIT = 60000;   // a player's question to the DM: after this long without an answer (their page was loaded again) the player may ask again
const KEEP = 10, SHOWN = 15000, REWIND = new Set(['over', 'rewind', 'map']);
const ACTING = new Set(['move', 'hit', 'shot', 'crit', 'miss', 'spell', 'guard', 'door', 'turn']);
let mem = blank('');
function blank(room) { return { room, points: [], mine: [], old: null, shown: new Map(), ask: null, asked: '', undone: null, timer: null }; }
const roomOf = t => String((t.meta && t.meta.roomId) || '');
const use = t => { if (mem.room !== roomOf(t)) mem = blank(roomOf(t)); return mem; };
const dmOf = v => v.game.dm || v.host;
const myChar = (g, me) => { const cid = (handEntry(g, me) || { card: {} }).card.cid, pd = host(); return cid && pd && pd.charOps ? pd.charOps.find(cid) : null; };
let n = 0;
const point = (g, p) => ({ ...p, id: p.id || `${Date.now().toString(36)}-${++n}`, known: new Set((g.events || []).map(e => e.id)), own: [] });

/** Call before the action changes anything. */
export function undoPoint(t, kind, label, key = null) {
  try {
    const v = t.view(); if (!v || !v.game) return;
    const g = v.game, m = use(t), me = v.me, dm = dmOf(v);
    if (me === dm) { m.points = [...m.points, point(g, { kind, label, key, by: me, snap: captureSnap(t, g, label), award: g.award || null })].slice(-KEEP); return; }
    const c = owns(g, me, key) ? host().charOps.find(key.slice(2)) : myChar(g, me); if (!c || REWIND.has(kind)) return;   // MD-19: the one who acts, first or further
    const p = point(g, { kind, label, key, by: me, sheet: sheetOf(c), cid: c.id }); m.mine = [...m.mine, p].slice(-KEEP);
    t.whisper(dm, { t: 'undo-point', id: p.id, kind, label, key: 'c:' + c.id });
  } catch (e) { console.warn('undo point', e); }
}

/** Which log rows are this point's, and whether somebody else has acted since. */
function follows(g, p) {
  const fresh = (g.events || []).filter(e => !p.known.has(e.id) && !e.gone && e.k !== 'back');
  let own = [], stale = false, running = p.kind === 'rampage';   // MD-202: its run belongs to it, up to the bite; what it does after that is a later step
  for (const e of fresh) {
    if (ACTING.has(e.k) && e.a && p.key && e.a !== p.key) { stale = true; break; }
    if (own.length && (e.k === 'move' || e.k === 'guard' || e.k === 'turn') && !REWIND.has(p.kind) && !running) { stale = true; break; }   // a later step comes first
    if (['hit', 'crit', 'miss', 'shot'].includes(e.k)) running = false;
    if (ACTING.has(e.k) && e.a && !p.key && own.length && e.k !== 'turn') { stale = true; break; }
    own.push(e.id);
  }
  p.own = own; return !stale;
}
const monsters = pos => Object.keys(pos || {}).filter(isMonsterKey);
/** Why the DM's device must not put this point back, or '' when it is safe: nothing seen is taken away, nothing hidden comes back, nothing is left half done. */
export function unsafe(g, p) {
  if ((g.res || []).length || (g.decl || []).length || (g.hits || []).length) return 'Something is still waiting.';
  if (REWIND.has(p.kind)) return '';
  const was = p.snap.pub, e = g.enc, w = was.enc;
  if ((g.oa || []).some(o => !(was.oa || []).some(x => x.id === o.id)) || JSON.stringify(g.reacted || {}) !== JSON.stringify(was.reacted || {})) return 'A reaction was offered or used.';
  if ((g.map ? encode({ w: g.map.w, h: g.map.h, cells: g.map.cells }) : null) !== (was.map ? was.map.enc : null)) return 'The map has changed: a door, or new ground.';
  if (monsters(g.pos).some(k => !(k in (was.pos || {})))) return 'Something new has come into view.';
  if (e && monsters(was.pos).some(k => !(k in g.pos) && !(e.down || {})[k])) return 'Something has gone out of sight since.';
  if (e && w && e.phase === 'combat' && w.phase === 'combat' && !['rest', 'xp'].includes(p.kind) && (e.round !== w.round || e.order[e.turn] !== w.order[w.turn])) return 'The turn has passed.';
  if (['rest', 'xp', 'loot'].includes(p.kind) && Object.keys(p.snap.party || {}).some(c => !(p.snap.sheets || {})[c])) return 'A sheet is on another device.';
  return '';
}
const botKey = (g, key, isDM) => !key ? false : isMonsterKey(key) ? (() => { try { return localStorage.getItem('md.table.automon') === '1'; } catch { return false; } })() : Object.values(g.cards || {}).some(c => c.bot && 'c:' + c.card.cid === key);
/** The words on the button's result: an attack is named for whom it was on. */
function labelOf(g, p) { const e = p.kind === 'attack' && (g.events || []).find(x => p.own.includes(x.id) && x.t); return e ? `attack ${nameOf(g, e.t)}` : p.label; }

/** The one step this person may take back now: {id, anchor (event id, or '' for the newest line), label, go()} or null. */
export function offerOf(t) {
  const v = t.view(), g = v.game, m = use(t), me = v.me, isDM = me === dmOf(v);
  if (!g || (g.halt && !isDM) || m.ask || m.asked) return null;
  const events = g.events || [], at = id => events.findIndex(e => e.id === id), found = [];
  const s = g.step; if (s && s.id !== m.old && (isDM || s.by === me) && !botKey(g, s.key, isDM)) found.push({ id: s.id, anchor: s.made.filter(x => at(x) >= 0).at(-1) || '', label: s.label, go: () => t.submit('g/unstep', { id: s.id }) });
  const list = isDM ? m.points : m.mine;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i], live = follows(g, p); if (!p.own.length && !REWIND.has(p.kind)) continue;
    if (live && !(isDM && unsafe(g, p))) found.push({ id: p.id, anchor: p.own.at(-1) || '', label: labelOf(g, p), go: () => isDM ? apply(t, p) : ask(t, p) });
    break;   // only the newest step
  }
  const rank = o => o.anchor ? at(o.anchor) : events.length, o = found.sort((a, b) => rank(b) - rank(a))[0]; if (!o) return null;
  const since = m.shown.get(o.id) || (m.shown.set(o.id, performance.now()), performance.now()), left = since + SHOWN - performance.now(); if (left <= 0) return null;
  clearTimeout(m.timer); m.timer = setTimeout(() => { try { t.emit('state'); } catch {} }, left + 30);
  return o;
}
/** DM: put the table back to before point `p`. */
function apply(t, p) {
  const v = t.view(), g = v.game, m = use(t); follows(g, p);
  if (unsafe(g, p)) return false;
  const label = labelOf(g, p);
  restoreSnap(t, g, p.snap, REWIND.has(p.kind) ? null : { ids: p.own, label, award: p.award, owner: p.by !== v.me ? p.key : null });
  m.points = m.points.filter(x => x !== p); const prev = m.points.at(-1); if (prev) m.shown.delete(prev.id);
  if (p.by !== v.me) t.whisper(p.by, { t: 'undo-done', id: p.id, ok: true });
  t.emit('state'); return true;
}
function ask(t, p) {
  const m = use(t); if (!t.whisper(dmOf(t.view()), { t: 'undo-ask', id: p.id })) return stripNote(t, 'The DM is not connected: nothing was taken back.');
  m.asked = p.id; m.shown.delete(p.id); setTimeout(() => { if (m.asked === p.id) { m.asked = ''; stripNote(t, 'The DM has not answered: nothing was taken back.'); t.emit('state'); } }, WAIT); t.emit('state');
}
/** The whisper channel's undo messages. Returns true when it was one. */
export function undoWhisper(t, from, d) {
  if (!d || !String(d.t).startsWith('undo-')) return false;
  const v = t.view(), g = v.game, m = use(t), isDM = v.me === dmOf(v);
  if (isDM && d.t === 'undo-point' && firstOf(g, from)) m.points = [...m.points, point(g, { id: String(d.id), kind: String(d.kind), label: String(d.label).slice(0, 60), key: owns(g, from, d.key) ? d.key : keyOf(firstOf(g, from)), by: from, snap: captureSnap(t, g, String(d.label)), award: g.award || null })].slice(-KEEP);
  else if (isDM && d.t === 'undo-ask') { const p = m.points.at(-1); if (p && p.id === d.id && p.by === from && follows(g, p) && !unsafe(g, p)) m.ask = p; else t.whisper(from, { t: 'undo-done', id: d.id, ok: false }); t.emit('state'); }
  else if (!isDM && from === dmOf(v) && d.t === 'undo-done') {
    const p = m.mine.find(x => x.id === d.id); if (m.asked === d.id) m.asked = '';
    if (p && d.ok) { const pd = host(), c = pd.charOps.find(p.cid); if (c) { const patch = sheetPatch(c, p.sheet); if (Object.keys(patch).length) pd.charOps.edit(p.cid, patch); pd.save(); try { pd.refreshSheet && pd.refreshSheet(); } catch {} } m.mine = m.mine.filter(x => x !== p); }
    else if (p) stripNote(t, 'The DM kept it: nothing was taken back.');
    t.emit('state');
  }
  return true;
}
/** DM: "Ben takes back: attack Orc 1". */
export function undoQuestion({ table: t, g, $ }) {
  const m = use(t), p = m.ask; if (!p) return null;
  const who = (t.view().members.find(x => x.uid === p.by) || {}).name || 'A player', answer = yes => { m.ask = null; if (!yes || !apply(t, p)) t.whisper(p.by, { t: 'undo-done', id: p.id, ok: false }); t.emit('state'); };
  return $('div', { class: 'card', 'data-qk': 'undo:' + p.id, 'data-undo-ask': '' }, $('div', { class: 'askrow' }, $('span', { class: 'qline' }, `${who} takes back: ${labelOf(g, p)}`),
    $('button', { class: 'small primary', onclick: () => answer(true) }, 'Allow'), $('button', { class: 'small', onclick: () => answer(false) }, 'Deny')));
}
/** Bots wait while an undo is being decided. */
export const undoPending = () => !!mem.ask;
/** Every tick, on every device. */
export function tickUndo(t, g, me) {
  const m = use(t);
  if (m.old === null) { m.old = (g.step && g.step.id) || ''; m.undone = (g.undone && g.undone.id) || ''; return; }   // what was there when this page came is not offered
  const u = g.undone; if (!u || u.id === m.undone) return;
  m.undone = u.id;
  if (!u.hand || !String(u.key).startsWith('c:')) return;
  const pd = host(), cid = u.key.slice(2); if (pd && pd.charOps && pd.charOps.find(cid)) { try { follow(pd, cid, u.hand.item, u.hand.act !== 'draw'); pd.save(); } catch (e) { console.warn('undo hand', e); } }   // the sheet follows the table back
}
