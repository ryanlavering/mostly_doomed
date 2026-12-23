/* PD-466: who decides at a "Just me" table (docs/design/table-panel-mobile.md, section 12). In "Big moments" and "Every turn" a big moment is a question that stops play: no bot, monster, countdown, XP or
   automatic step goes on until it is answered (`waits`, the one gate). Nothing here is shared game state: the setting, what is being asked, what was answered and the doors left alone are kept on this device.
   Asked once: `done` holds what was answered. A question about something that is gone is dropped. At a table with other people, and in "Full auto", nothing here does anything. */
import { activeKey, isOut, tidOf } from './encounter.js';
import { vitals, vitalWords, isDead, plainName } from './npc.js';
import { CHECK_SKILLS } from './pd-game.js';
import { rollCheck } from './exam.js';
import { lockBonus } from './locks.js';
import { helpless } from './stance.js';
import { foeXp } from './xppane.js';
import { share, sharers } from './xp.js';
import { undoPoint } from './undo.js';
import { showToken } from '../map/mappane.js';
import { host } from './host.js';
import { exploreOn, leftToWrap } from './wrap.js';
import { openSheet } from './sheets.js';

export const DECIDE = { big: 'Big moments', turn: 'Every turn', auto: 'Full auto' };
const roomOf = t => String((t.meta && t.meta.roomId) || 'x');
const SET = t => 'pd.table.decide.' + roomOf(t), KEEP = t => 'pd.table.decisions.' + roomOf(t);
export const decideMode = t => { try { const v = localStorage.getItem(SET(t)); return Object.hasOwn(DECIDE, v) ? v : 'big'; } catch { return 'big'; } };

let solo = false, mem = { room: '', open: [], done: {}, left: {} };
const blank = room => ({ room, open: [], done: {}, left: {} });
function use(t) {
  const room = roomOf(t); if (mem.room === room) return mem;
  mem = blank(room); try { const v = JSON.parse(localStorage.getItem(KEEP(t))); if (v && Array.isArray(v.open)) mem = { ...mem, ...v, room }; } catch {}
  return mem;
}
let saved = '';
const keep = t => { const s = JSON.stringify({ open: mem.open, done: mem.done, left: mem.left }); if (s === saved) return; saved = s; try { localStorage.setItem(KEEP(t), s); } catch {} };
/** A new scene: what was asked and left belongs to the last one. */
export function newScene(t) { const m = use(t); m.open = m.open.filter(q => q.kind === 'fight'); m.done = {}; m.left = {}; keep(t); }

/** Are questions asked at all here? */
export const decides = t => solo && decideMode(t) !== 'auto';

/* ---- who is who ---- */
const entry = (g, k) => Object.values(g.cards || {}).find(c => !c.away && 'c:' + c.card.cid === k);
const nameOf = (g, k) => k[0] === 'c' ? ((entry(g, k) || { card: {} }).card.name || '?') : k.slice(2);
/** A party character that this person plays by hand. */
const mine = (g, k) => { const c = k[0] === 'c' && entry(g, k); return !!c && !c.bot; };
const botHeld = (g, k) => { const c = k[0] === 'c' && entry(g, k); return !!c && !!c.bot && !!c.seat; };
const up = (g, k) => !isOut(g, k) && !(g.dying && g.dying[k]);
/** The friend "Take over" names: the bot-held one who is up now or next. */
function takeable(g) {
  const e = g.enc, order = e && e.phase === 'combat' ? [...e.order.slice(e.turn), ...e.order.slice(0, e.turn)] : Object.values(g.cards || {}).map(c => 'c:' + c.card.cid);
  return order.find(k => botHeld(g, k) && up(g, k)) || '';
}
/** A save, a reaction or a death save of a character this person plays: it waits as long as it takes. */
function yours(g) {
  const e = g.enc; if (!e) return false;
  if ((g.oa || []).some(o => o.tid === tidOf(g) && mine(g, o.reactor) && !isOut(g, o.reactor))) return true;
  if ((g.tpl || []).some(x => x.save && [...(x.hits || []), ...(x.on ? [x.on] : [])].some(k => mine(g, k) && !isOut(g, k) && (x.saves || {})[k] === undefined))) return true;
  return Object.entries(g.dying || {}).some(([k, x]) => x.st === 'dying' && x.due && mine(g, k));
}

/* ---- what is there to ask, and what no longer is ---- */
const turnKey = g => `turn:${g.combats | 0}|${g.restored ? g.restored.at : ''}|${g.enc.round}:${g.enc.turn}:${activeKey(g)}`;
const foesSeen = g => Object.keys(g.pos || {}).filter(k => k[0] === 'm' && !((g.enc && g.enc.down) || {})[k]);
const lootOf = (g, id) => (g.loot || []).find(l => l.id === id);
const near = (g, k, x, y) => { const p = g.pos[k]; return !!p && Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= (p.sz || 1); };
const cellAt = (g, x, y) => g.map ? g.map.cells[y * g.map.w + x] : '';
const free = g => !!(g.enc && g.enc.phase === 'free');
/** Is what the question is about still there? */
function stands(g, q) {
  switch (q.kind) {
    case 'foe': { q.keys = q.keys.filter(k => g.pos[k] && !((g.enc && g.enc.down) || {})[k]); return !!g.enc && !g.enc.defeat && q.keys.length > 0; }
    case 'fall': return !!(g.enc && !g.enc.defeat && ((g.dying || {})[q.k] || {}).st === 'dying');
    case 'fight': return !(g.enc && (g.enc.phase !== 'free' || g.enc.defeat));
    case 'turn': return !!(g.enc && g.enc.phase === 'combat' && !g.enc.defeat && turnKey(g) === q.key && botHeld(g, q.k) && up(g, q.k));
    case 'door': return free(g) && 'DL'.includes(cellAt(g, q.x, q.y) || '-') && near(g, q.k, q.x, q.y) && up(g, q.k);
    case 'captive': { const l = lootOf(g, q.id); return free(g) && !!l && !isDead(l) && near(g, q.k, l.x, l.y) && up(g, q.k); }
    default: return false;
  }
}
const asked = (m, key) => !!m.done[key] || m.open.some(q => q.key === key);
/** Fold the table's present state into what is being asked. Called before anything automatic, every time. */
function sync(t, g) {
  const m = use(t), auto = !decides(t);
  if (!g.map && !g.enc) { m.done = {}; m.left = {}; }
  for (const k of new Set([...Object.keys(m.left), ...Object.keys(m.done).filter(k => /^(go|tried):/.test(k)).map(k => k.slice(k.indexOf(':') + 1))])) { const [x, y] = k.split(',').map(Number); if (!'DL'.includes(cellAt(g, x, y) || '-')) for (const w of ['door:', 'go:', 'tried:']) { delete m.left[k]; delete m.done[w + k]; } }   // opened after all: shut again, it is a new door to ask about
  for (const k of Object.keys(m.done)) if (k.startsWith('fall:') && ((g.dying || {})[k.slice(5)] || {}).st !== 'dying') delete m.done[k];
  if (auto) {   // Full auto answers what is open as the automatic play would: it goes on. A door, a captive and XP are not marked: the automatic play deals with them
    for (const q of m.open) if (q.kind === 'foe') for (const k of q.keys) m.done['foe:' + k] = 1; else if (q.kind === 'fall' || q.kind === 'turn') m.done[q.key] = 1;
    m.open = []; if (!solo) return keep(t);
  } else m.open = m.open.filter(q => stands(g, q));
  const add = q => { if (auto) m.done[q.key] = 1; else m.open.push(q); };
  const friends = Object.values(g.cards || {}).some(c => !c.away && c.bot && c.seat);   // with every character in your own hands, a foe or a fall is nothing to stop for
  if (g.enc && !g.enc.defeat) {
    const fresh = foesSeen(g).filter(k => !m.done['foe:' + k] && !m.open.some(q => q.kind === 'foe' && q.keys.includes(k)));
    if (fresh.length) { const q = !auto && m.open.find(x => x.kind === 'foe'); if (auto || !friends) for (const k of fresh) m.done['foe:' + k] = 1; else if (q) q.keys.push(...fresh); else add({ key: 'foe:' + fresh[0], kind: 'foe', keys: fresh }); }
    for (const [k, x] of Object.entries(g.dying || {})) if (x.st === 'dying' && entry(g, k) && friends && !asked(m, 'fall:' + k)) add({ key: 'fall:' + k, kind: 'fall', k });
    const k = g.enc.phase === 'combat' && activeKey(g);
    if (!auto && decideMode(t) === 'turn' && k && botHeld(g, k) && up(g, k) && !helpless(g, k) && !asked(m, turnKey(g))) add({ key: turnKey(g), kind: 'turn', k });
  }
  if (!auto && g.award && !(g.enc && (g.enc.phase !== 'free' || g.enc.defeat)) && !asked(m, 'fight:' + g.award.id)) add({ key: 'fight:' + g.award.id, kind: 'fight', id: g.award.id, step: 'xp' });
  for (const q of m.open) if (q.kind === 'fight' && q.step === 'xp' && (!g.award || g.award.id !== q.id)) q.step = 'after';   // the XP was taken on its card
    else if (q.kind === 'fight' && q.step === 'after' && g.award && g.award.id === q.id) q.step = 'xp';   // and it was taken back (Undo)
  keep(t);
}
/** The one gate: is play waiting for this person's decision? Every automatic step asks this first. */
export function waits(t) {
  if (!decides(t)) return false;
  const g = t.view().game; sync(t, g);
  return mem.open.length > 0 || yours(g);
}
/** Every tick, on every device. `here` = a Just me table seen from its DM's device. */
export function tickDecide(t, g, here) {
  solo = !!here; if (!here) return;
  const was = JSON.stringify(use(t).open); sync(t, g);
  if (JSON.stringify(mem.open) !== was) t.emit('state');
}

/* ---- what the exploring bot meets (botrun.js) ---- */
const push = (t, q) => { const m = use(t); if (asked(m, q.key)) return; m.open.push(q); keep(t); showToken(t, q.k); t.emit('state'); };
export function askDoor(t, k, door) {
  const m = use(t), at = `${door.x},${door.y}`; if ((t.view().game.dreq || []).length) return;   // the last try is still being settled
  if (door.act === 'open' && m.done['go:' + at]) { delete m.done['go:' + at]; m.left[at] = 1; m.done['door:' + at] = 1; keep(t); t.submit('g/dreq', { key: k, act: 'open', x: door.x, y: door.y }); return; }   // the lock gave way: who tried it wanted it open
  push(t, { key: `door:${door.x},${door.y}`, kind: 'door', k, x: door.x, y: door.y, act: door.act });
}
export const askCaptive = (t, id, k) => push(t, { key: 'captive:' + id, kind: 'captive', id, k });
/** Doors the person left alone: not a way the bots plan through. */
export const leftDoors = t => decides(t) ? new Set(Object.keys(use(t).left)) : null;
export const leftCaptives = t => decides(t) ? Object.keys(use(t).done).filter(k => k.startsWith('captive:')).map(k => k.slice(8)) : [];

/* ---- answers ---- */
function answer(t, q, then) {
  const m = use(t); if (!m.open.some(x => x.key === q.key)) return;
  m.open = m.open.filter(x => x.key !== q.key); m.done[q.key] = 1; if (q.kind === 'foe') for (const k of q.keys) m.done['foe:' + k] = 1;
  keep(t); if (then) then(); t.emit('state');
}
const takeOver = (t, k) => t.submit('g/autoplay', { cid: k.slice(2), on: false });
/** A look at a captive with a standard check: there is no DM to call for one. What it showed is returned as words. */
function examine(t, q) {
  const l = lootOf(t.view().game, q.id); if (!l) return '';
  const skill = vitals(l).hp.cur < 1 ? 'medicine' : CHECK_SKILLS[0];
  t.submit('g/exam', { id: q.id, key: q.k });
  const x = (t.view().game.exams || []).find(y => y.item === q.id && y.st === 'ask'); if (!x) return '';
  t.submit('g/check', { id: x.id, skill, dc: 12 });
  t.submit('g/checkres', { id: x.id, ...rollCheck((host() || {}).bag, q.k, skill) });
  const y = (t.view().game.exams || []).find(z => z.id === x.id), pass = !!y && y.st === 'pass';
  const words = pass ? vitalWords(vitals(l)) : '';
  if (pass) t.submit('g/know', { id: q.id, text: `${plainName(l.label)}: ${words}` });
  t.submit('g/exdone', { id: x.id });
  return `${nameOf(t.view().game, q.k)} rolls ${y ? y.total : '?'}: ${pass ? words : 'cannot tell how they are'}.`;
}
const list = names => names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', ');
const hurtWords = g => { const h = Object.values(g.cards || {}).filter(c => !c.away && c.card.hp && c.card.hp.cur < c.card.hp.max).map(c => `${c.card.name.split(' ')[0]} ${c.card.hp.cur}/${c.card.hp.max}`); return h.length ? `Hurt: ${h.join(', ')}.` : 'Nobody is hurt.'; };
function xpOfAward(w) { let pool = []; try { pool = host().monsterPool(); } catch {} return foeXp(w.foes, pool); }

/** The words and the answers of one question: [text, [[label, run, primary]]]. Only what the players see. */
function card(t, g, q) {
  const who = q.k ? nameOf(g, q.k) : '', first = k => nameOf(g, k).split(' ')[0];
  const over = k => ['Take over ' + first(k), () => answer(t, q, () => takeOver(t, k))];
  switch (q.kind) {
    case 'foe': { const k = takeable(g); return [`Foes in view: ${list(q.keys.map(x => x.slice(2)))}.`, [['Fight on', () => answer(t, q), true], ...(k ? [over(k)] : [])]]; }
    case 'fall': return [`${who} falls. Death saves have begun.`, [['Fight on', () => answer(t, q), true], ...(botHeld(g, q.k) ? [over(q.k)] : [])]];
    case 'turn': return [`${who}'s turn.`, [['Let it play', () => answer(t, q), true], over(q.k)]];
    case 'door': {
      const at = q.x + ',' + q.y, lock = q.act === 'unlock', m = use(t), leave = ['Leave it', () => answer(t, q, () => { m.left[at] = 1; keep(t); })];
      if (!lock) return [`${who} is at a closed door.`, [['Open it', () => answer(t, q, () => { m.left[at] = 1; keep(t); t.submit('g/dreq', { key: q.k, act: 'open', x: q.x, y: q.y }); }), true], leave]];
      // a try may fail: then it is asked again, for the lock is harder now
      return [m.done['tried:' + at] ? `The lock holds, and is harder now. ${who} can try again.` : `${who} is at a locked door.`, [[m.done['tried:' + at] ? 'Try again' : 'Try the lock', () => answer(t, q, () => { delete m.done[q.key]; m.done['go:' + at] = m.done['tried:' + at] = 1; keep(t); t.submit('g/dreq', { key: q.k, act: 'unlock', x: q.x, y: q.y, mod: lockBonus((host() || {}).bag, q.k) }); }), true], leave]];
    }
    case 'captive': { const l = lootOf(g, q.id) || { label: 'a captive' }; return [`${who} is next to ${l.label}.${q.seen ? ' ' + q.seen : ''}`, [
      ['Free', () => answer(t, q, () => t.submit('g/take', { id: q.id, key: q.k })), true],
      ...(q.seen ? [] : [['Examine', () => { if (!q.seen) { q.seen = examine(t, q) || 'Nothing more to see.'; keep(t); t.emit('state'); } }]]),
      ['Leave', () => answer(t, q)]]]; }
    case 'fight': {
      if (q.step === 'after') return [`The fight is over. ${hurtWords(g)}`, [
        ['Rest', () => answer(t, q, () => { undoPoint(t, 'rest', 'short rest'); t.submit('g/rest', { kind: 'short' }); }), true], ...(leftToWrap(g) ? [['Wrap up', () => answer(t, q, () => openSheet('wrap'))]] : []),   // PD-465
        ['Explore on', () => answer(t, q, () => exploreOn(t, g, true))]]];
      const w = g.award, { total, unknown } = xpOfAward(w), n = sharers(g, w).length;
      return [`The fight is over: ${total} XP, ${share(total, n)} each.${unknown.length ? ` None known for ${list(unknown)}.` : ''} ${hurtWords(g)}`, [
        ['Take the XP', () => { if (q.step !== 'xp') return; q.step = 'after'; keep(t); undoPoint(t, 'xp', 'XP'); t.submit('g/award', { id: w.id, total }); t.emit('state'); }, true]]];
    }
    default: return ['', []];
  }
}
/** The questions as cards for the actions area (questions.js), oldest first. They all stop play. */
export function renderDecide({ table: t, g, $ }) {
  if (!decides(t)) return [];
  return use(t).open.filter(q => stands(g, q) && (q.kind !== 'fight' || q.step !== 'xp' || g.award)).map(q => {
    const [text, answers] = card(t, g, q);
    return $('div', { class: 'card', 'data-qk': 'decide:' + q.key, 'data-decide': q.kind }, $('p', { class: 'qline' }, text), $('div', { class: 'row' }, ...answers.map(([label, run, primary]) => $('button', { type: 'button', class: 'small' + (primary ? ' primary' : ''), onclick: run }, label))));
  });
}
/** Is the fight's XP in a question now? Its card is then not shown a second time. */
export const asksAward = t => decides(t) && use(t).open.some(q => q.kind === 'fight' && q.step === 'xp');
/** "Who decides": in Roll the scene and in Settings, at a Just me table only. */
export function decideBox({ t, $ }) {
  if (!solo) return null;
  const now = decideMode(t);
  return $('label', { class: 'row', 'data-decidebox': '' }, $('span', {}, 'Who decides'), $('select', { 'aria-label': 'Who decides', onchange: ev => { try { localStorage.setItem(SET(t), ev.target.value); } catch {} sync(t, t.view().game); t.emit('state'); } },
    ...Object.entries(DECIDE).map(([v, l]) => $('option', Object.assign({ value: v }, v === now ? { selected: '' } : {}), l))));
}
