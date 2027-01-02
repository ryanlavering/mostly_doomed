/* PD-466: who decides at a "Just me" table (docs/design/table-panel-mobile.md, section 12). In "Big moments" and "Every turn" a big moment is a question that stops play: no bot, monster, countdown, XP or
   automatic step goes on until it is answered (`waits`, the one gate). Nothing here is shared game state: the setting, what is being asked and what was answered are kept on this device.
   Asked once: `done` holds what was answered. A question about something that is gone is dropped. At a table with other people nothing here does anything. In "Full auto" there is one question: a point of deus ex machina for a hero who died (owner, 2026-12-29, MD-168), for ten seconds (tiebreak.js, MD-169). */
import { standing } from './turns.js';
import { activeKey, isOut, tidOf, quietRounds, quietNeed } from './encounter.js';
import { vitals, vitalWords, isDead, plainName } from './npc.js';
import { CHECK_SKILLS } from './pd-game.js';
import { rollCheck } from './exam.js';
import { helpless } from './stance.js';
import { foeXp } from './xppane.js';
import { share, sharers } from './xp.js';
import { undoPoint } from './undo.js';
import { showToken } from '../map/mappane.js';
import { DIR_WORDS } from '../map/entries.js';
import { host } from './host.js';
import { exploreOn, leftToWrap, levelRows } from './wrap.js';
import { dueLevel, deusWhy } from './trail.js';
import { spendDeus, deadSeats, pointsLeft } from './deus.js';
import { houseRule } from './allow.js';
import { openSheet, sheetId, sheetFolded } from './sheets.js';
import { isSolo } from './party.js';
import { guestly } from './owners.js';
import { partyOver, firstGone } from './over.js';
import { isGone } from './dead.js';
import { talking } from './moments.js';   // MD-210
import { tieOn, tieClock, tieLine, tieRow } from './tiebreak.js';
import { pickedDecide } from './habits.js';   // MD-178
import { voteOpen, gotAway } from './flight.js';   // MD-53
import { chainOpen } from './chainrun.js';   // MD-35

/** From nothing by itself to everything (owner, 2026-12-24: sorted by how much is automatic, and Full auto is the default). */
export const DECIDE = { manual: 'Manual', turn: 'Every turn', big: 'Big moments', auto: 'Full auto' };
const roomOf = t => String((t.meta && t.meta.roomId) || 'x');
const SET = t => 'md.table.decide.' + roomOf(t), KEEP = t => 'md.table.decisions.' + roomOf(t);
export const decideMode = t => { try { const v = localStorage.getItem(SET(t)); return Object.hasOwn(DECIDE, v) ? v : 'auto'; } catch { return 'auto'; } };

let solo = false, mem = { room: '', open: [], done: {} };
const blank = room => ({ room, open: [], done: {} });
function use(t) {
  const room = roomOf(t); if (mem.room === room) return mem;
  mem = blank(room); try { const v = JSON.parse(localStorage.getItem(KEEP(t))); if (v && Array.isArray(v.open)) mem = { ...mem, ...v, room }; } catch {}
  return mem;
}
let saved = '';
const keep = t => { const s = JSON.stringify({ open: mem.open, done: mem.done }); if (s === saved) return; saved = s; try { localStorage.setItem(KEEP(t), s); } catch {} };
/** A new scene: what was asked belongs to the last one. */
export function newScene(t) { const m = use(t); m.open = m.open.filter(q => q.kind === 'fight'); m.done = deusDone(m); keep(t); }
/** "Leave them" is said once for each death, not once a scene. */
const deusDone = m => Object.fromEntries(Object.entries(m.done).filter(([k]) => k.startsWith('deus:')));

/** MD-35: is this the DM's device, set to Manual? Every automation asks before it acts (docs/design/dm-checklist.md). */
export const manual = t => { if (decideMode(t) !== 'manual') return false; const v = t.view(); return v.me === (v.game.dm || v.host); };
/** Are questions asked at all here? */
/** Full auto at a Just me table. With other people the setting says nothing, so 'auto' alone is not enough to go by. */
export const playsItself = t => solo && decideMode(t) === 'auto';
/** MD-25: do freed captives speak for themselves here, or does the DM say when? */
export const speakUp = t => solo && decideMode(t) !== 'manual';
export const decides = t => solo && decideMode(t) !== 'auto';

/* ---- who is who ---- */
const entry = (g, k) => Object.values(g.cards || {}).find(c => !c.away && 'c:' + c.card.cid === k);
const nameOf = (g, k) => k[0] === 'c' ? ((entry(g, k) || { card: {} }).card.name || '?') : k.slice(2);
/** A party character that this person plays by hand. */
const mine = (g, k) => { const c = k[0] === 'c' && entry(g, k); return !!c && !c.bot && !guestly(g, c); };   // MD-129: a guest's has its own clock (guestclock.js)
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
  if ((g.oa || []).some(o => standing(g, o) && mine(g, o.reactor) && !isOut(g, o.reactor))) return true;
  if ((g.tpl || []).some(x => x.save && [...(x.hits || []), ...(x.on ? [x.on] : [])].some(k => mine(g, k) && !isOut(g, k) && (x.saves || {})[k] === undefined))) return true;
  if ((g.conc || []).some(c => c.ok === undefined && mine(g, c.key))) return true;
  return Object.entries(g.dying || {}).some(([k, x]) => x.st === 'dying' && x.due && mine(g, k));
}

/* ---- what is there to ask, and what no longer is ---- */
const turnKey = g => `turn:${g.combats | 0}|${g.restored ? g.restored.at : ''}|${g.enc.round}:${g.enc.turn}:${activeKey(g)}`;
const foesSeen = g => Object.keys(g.pos || {}).filter(k => k[0] === 'm' && !((g.enc && g.enc.down) || {})[k]);
const lootOf = (g, id) => (g.loot || []).find(l => l.id === id);
const near = (g, k, x, y) => { const p = g.pos[k]; return !!p && Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= (p.sz || 1); };
const free = g => !!(g.enc && g.enc.phase === 'free');
/** Is what the question is about still there? */
function stands(g, q) {
  switch (q.kind) {
    case 'foe': { q.keys = q.keys.filter(k => g.pos[k] && !((g.enc && g.enc.down) || {})[k]); return !!g.enc && !g.enc.defeat && q.keys.length > 0; }
    case 'fall': return !!(g.enc && !g.enc.defeat && ((g.dying || {})[q.k] || {}).st === 'dying');
    case 'fight': if (q.step === 'after' && gotAway(g)) return false; return !(g.enc && (g.enc.phase !== 'free' || g.enc.defeat));
    case 'turn': return !!(g.enc && g.enc.phase === 'combat' && !g.enc.defeat && turnKey(g) === q.key && botHeld(g, q.k) && up(g, q.k));
    case 'captive': { const l = lootOf(g, q.id); return free(g) && !!l && !isDead(l) && near(g, q.k, l.x, l.y) && up(g, q.k); }
    case 'level': return free(g) && dueLevel(g, q.k.slice(2)) > 0;
    case 'deus': return deusWhy(g, q.k.slice(2)) === '';
    case 'onward': return free(g) && !g.enc.defeat && quietRounds(g) >= quietNeed(g) && !(g.orders && (g.orders.go || g.orders.head || g.orders.place));   // MD-59: an order says it already
    default: return false;
  }
}
const asked = (m, key) => !!m.done[key] || m.open.some(q => q.key === key);
/** Fold the table's present state into what is being asked. Called before anything automatic, every time. */
function sync(t, g) {
  const m = use(t), auto = !decides(t);
  if (!g.map && !g.enc) m.done = deusDone(m);
  for (const k of Object.keys(m.done)) if (k.startsWith('deus:') && !isGone(g, 'c:' + k.slice(5))) delete m.done[k];   // back again, or gone from the table: the next death is asked about anew
  for (const k of Object.keys(m.done)) if (k.startsWith('fall:') && ((g.dying || {})[k.slice(5)] || {}).st !== 'dying') delete m.done[k];
  if (auto) {   // Full auto answers what is open as the automatic play would: it goes on. A captive and XP are not marked: the automatic play deals with them
    for (const q of m.open) if (q.kind === 'foe') for (const k of q.keys) m.done['foe:' + k] = 1; else if (q.kind === 'fall' || q.kind === 'turn') m.done[q.key] = 1;
    m.open = solo && tieOn() ? m.open.filter(q => q.kind === 'deus' && stands(g, q)) : []; if (!solo) return keep(t);
  } else m.open = m.open.filter(q => stands(g, q));
  if (partyOver(g)) { m.open = []; return keep(t); }   // nobody is up: the one panel (over.js) is all there is to answer, and nothing behind it holds the death saves
  const add = q => { if (auto) m.done[q.key] = 1; else m.open.push(q); };
  const friends = Object.values(g.cards || {}).some(c => !c.away && c.bot && c.seat);   // with every character in your own hands, a foe or a fall is nothing to stop for
  if (g.enc && !g.enc.defeat) {
    const fresh = foesSeen(g).filter(k => !m.done['foe:' + k] && !m.open.some(q => q.kind === 'foe' && q.keys.includes(k)));
    if (fresh.length) { const q = !auto && m.open.find(x => x.kind === 'foe'); if (auto || !friends) for (const k of fresh) m.done['foe:' + k] = 1; else if (q) q.keys.push(...fresh); else add({ key: 'foe:' + fresh[0], kind: 'foe', keys: fresh }); }
    if (voteOpen(g)) { for (const k of Object.keys(g.dying || {})) m.done['fall:' + k] = 1; m.open = m.open.filter(q => q.kind !== 'fall'); }   // the vote says it all
    for (const [k, x] of Object.entries(g.dying || {})) if (x.st === 'dying' && entry(g, k) && friends && !asked(m, 'fall:' + k)) add({ key: 'fall:' + k, kind: 'fall', k });
    const k = g.enc.phase === 'combat' && activeKey(g);
    if (['manual', 'turn'].includes(decideMode(t)) && k && botHeld(g, k) && up(g, k) && !helpless(g, k) && !asked(m, turnKey(g))) add({ key: turnKey(g), kind: 'turn', k });
  }
  if (!auto && g.award && !(g.enc && (g.enc.phase !== 'free' || g.enc.defeat || (g.enc.burst || []).length)) && !asked(m, 'fight:' + g.award.id)) add({ key: 'fight:' + g.award.id, kind: 'fight', id: g.award.id, step: 'xp' });   // not over while the last foe's death burst is still to be saved against
  if (!auto && free(g) && g.map) for (const c of levelRows(g, '', true)) { const lv = dueLevel(g, c.id), key = `level:${c.id}:${lv}`; if (lv && !asked(m, key)) add({ key, kind: 'level', k: 'c:' + c.id }); }   // earned by fights won (trail.js)
  if (auto && tieOn() && free(g) && (g.trail || {}).deus && !g.award && !(g.enc.burst || []).length && !Object.values(g.dying || {}).some(d => d.st === 'dying')) for (const c of deadSeats(g)) { const key = 'deus:' + c.cid; if (deusWhy(g, c.cid) === '' && !asked(m, key)) m.open.push({ key, kind: 'deus', k: 'c:' + c.cid }); }   // once the others are seen to
  for (const q of m.open) if (q.kind === 'fight' && q.step === 'xp' && (!g.award || g.award.id !== q.id)) q.step = 'after';   // the XP was taken on its card
    else if (q.kind === 'fight' && q.step === 'after' && g.award && g.award.id === q.id) q.step = 'xp';   // and it was taken back (Undo)
  keep(t);
}
/** The one gate: is play waiting for this person's decision? Every automatic step asks this first. */
export function waits(t) {
  if (talking()) return true;   // MD-210: somebody is speaking
  if ((t.view().game.enc || {}).fell || (t.view().game.enc || {}).snared) return true;   // MD-239: one of them lies some floors down: the others go after them (onward.js)
  if ((t.view().game.saga || {}).choice) return true;   // MD-251: the party has something to decide
  if (sheetId() === 'trade' && !sheetFolded()) return true;   // MD-32: somebody is at a trader
  if (manual(t) && chainOpen(t)) return true;   // MD-35: a line is still to be done
  if (firstGone(t.view().game)) return true;   // MD-116: the game is over though somebody lives; nothing goes on by itself
  if (!decides(t)) return solo && use(t).open.some(q => stands(t.view().game, q));   // Full auto: only a dead hero (MD-168)
  const g = t.view().game; sync(t, g);
  return mem.open.length > 0 || yours(g);
}
const tieKey = (g, q) => `${q.key}:${g.restored ? g.restored.at : ''}:${g.combats | 0}`;
let shown = '';
/** Every tick, on every device. `here` = a Just me table seen from its DM's device. */
export function tickDecide(t, g, here) {
  solo = !!here; if (!here) return;
  sync(t, g); if (!decides(t) && mem.open.length && tieClock(tieKey(g, mem.open[0]), !!g.halt)) answer(t, mem.open[0]);   // MD-169: they are left, the star still brings them back
  const now = mem.room + JSON.stringify(mem.open);
  if (now !== shown) { shown = now; t.emit('state'); }   // against what was last drawn: waits() may have opened the question between two ticks, and then nobody had drawn it
}

/* ---- what the exploring bot meets (botrun.js) ---- */
const push = (t, q) => { const m = use(t); if (asked(m, q.key)) return; m.open.push(q); keep(t); showToken(t, q.k); t.emit('state'); };
export const askCaptive = (t, id, k) => push(t, { key: 'captive:' + id, kind: 'captive', id, k });
/** MD-51: before the party moves on, one question for each of its dead. True while one is open. */
export function askDeus(t, g) {
  if (!decides(t) && !tieOn()) return false;   // MD-169: Full auto with no questions at all
  for (const c of deadSeats(g)) if (deusWhy(g, c.cid) === '') push(t, { key: `deus:${c.cid}`, kind: 'deus', k: 'c:' + c.cid });
  return use(t).open.some(q => q.kind === 'deus');
}
/** Nothing new here (onward.js): move on? The answer is fetched once by the next tick, so it also works for a question that came through a reload. */
let goOn = '';
export const askOnward = (t, key, k, ways = []) => push(t, { key, kind: 'onward', k, ways });   // ways: journey.js waysFrom()
export const toldOnward = () => { const v = goOn; goOn = ''; return v; };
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
function xpOfAward(w, g) { let pool = []; try { pool = host().monsterPool(); } catch {} return foeXp(w.foes, pool, g); }

/** The words and the answers of one question: [text, [[label, run, primary]]]. Only what the players see. */
function card(t, g, q) {
  const who = q.k ? nameOf(g, q.k) : '', first = k => nameOf(g, k).split(' ')[0];
  const over = k => ['Take over ' + first(k), () => answer(t, q, () => takeOver(t, k))];
  switch (q.kind) {
    case 'foe': { const k = takeable(g); return [`Foes in view: ${list(q.keys.map(x => x.slice(2)))}.`, [['Fight on', () => answer(t, q), true], ...(k ? [over(k)] : [])]]; }
    case 'fall': return [`${who} falls. Death saves have begun.`, [['Fight on', () => answer(t, q), true], ...(botHeld(g, q.k) ? [over(q.k)] : [])]];
    case 'turn': return [`${who}'s turn.`, [['Let it play', () => answer(t, q), true], over(q.k)]];
    case 'captive': { const l = lootOf(g, q.id) || { label: 'a captive' }; return [`${who} is next to ${l.label}.${l.about ? ' ' + l.about : ''}${q.seen ? ' ' + q.seen : ''}`, [
      ['Free', () => answer(t, q, () => t.submit('g/take', { id: q.id, key: q.k })), true],
      ...(q.seen ? [] : [['Examine', () => { if (!q.seen) { q.seen = examine(t, q) || 'Nothing more to see.'; keep(t); t.emit('state'); } }]]),
      ['Leave', () => answer(t, q)]]]; }
    case 'deus': return [`${who} is dead. Bring them back? ${pointsLeft(g)}.${houseRule(g, 'dead') === 'both' ? ' If not, somebody new may take their place.' : ''}`, [
      ['Bring them back (1 point)', () => answer(t, q, () => { if (spendDeus(t, q.k.slice(2))) { delete use(t).done[q.key]; keep(t); } }), true], ['Leave them', () => answer(t, q)]]];
    case 'level': return [`${who} has survived enough for level ${dueLevel(g, q.k.slice(2))}.`, [['Level up', () => answer(t, q, () => host().showSheet(q.k.slice(2), 'levelup')), true], ['Later', () => answer(t, q)]]];
    case 'onward': {
      const ways = q.ways || [], step = v => () => { q.step = v; keep(t); t.emit('state'); }, go = to => () => { goOn = to + q.key; answer(t, q); };
      if (q.step === 'ways' && ways.length > 1) return ['Which way? A “?” is new ground.', [...ways.map((w, i) => [`${DIR_WORDS[w.dir][0].toUpperCase() + DIR_WORDS[w.dir].slice(1)}: ${w.to || '?'}`, go(`to:${w.dir}|`), i === ways.findIndex(x => !x.to)]), ['‹ Back', step('')]]];
      return ['Nothing new here. Go on to the next place?', [['Next place', go(''), true], ...(ways.length > 1 ? [['Which way…', step('ways')]] : []), ['Keep exploring', () => answer(t, q, () => t.submit('g/idle', {}))]]];
    }
    case 'fight': {
      if (q.step === 'after') return [`The fight is over. ${hurtWords(g)}`, [
        ['Rest', () => answer(t, q, () => { undoPoint(t, 'rest', 'short rest'); t.submit('g/rest', { kind: 'short' }); }), true], ...(leftToWrap(g) ? [['After the fight', () => answer(t, q, () => openSheet('wrap'))]] : []),   // PD-465
        ['Keep exploring', () => answer(t, q, () => exploreOn(t, g, true))]]];
      const w = g.award, { total, unknown } = xpOfAward(w, g), n = sharers(g, w).length;
      return [`The fight is over: ${total} XP, ${share(total, n, g)} each.${unknown.length ? ` None known for ${list(unknown)}.` : ''} ${hurtWords(g)}`, [
        ['Take the XP', () => { if (q.step !== 'xp') return; q.step = 'after'; keep(t); undoPoint(t, 'xp', 'XP'); t.submit('g/award', { id: w.id, total }); t.emit('state'); }, true]]];
    }
    default: return ['', []];
  }
}
/** The questions as cards for the actions area (questions.js), oldest first. They all stop play. */
export function renderDecide({ table: t, g, $ }) {
  if (!solo) return [];
  return use(t).open.filter(q => stands(g, q) && (q.kind !== 'fight' || q.step !== 'xp' || (g.award && !manual(t)))).map(   // MD-35: in Manual the XP is a line of the list
    q => {
    const [text, answers] = card(t, g, q);
    if (!decides(t)) return $('div', { class: 'card', 'data-qk': 'decide:' + q.key, 'data-decide': q.kind }, $('p', { class: 'qline' }, text), tieLine($, tieKey(g, q), 'they are left.'), tieRow($, t, tieKey(g, q), answers.map(([label, run, primary]) => [label, run, !primary])));   // MD-169
    return $('div', { class: 'card', 'data-qk': 'decide:' + q.key, 'data-decide': q.kind }, $('p', { class: 'qline' }, text), $('div', { class: 'row' }, ...answers.map(([label, run, primary]) => $('button', { type: 'button', class: 'small' + (primary ? ' primary' : ''), onclick: run }, label))));
  });
}
/** Is the fight's XP in a question now? Its card is then not shown a second time. */
export const asksAward = t => decides(t) && use(t).open.some(q => q.kind === 'fight' && q.step === 'xp');
export function setDecide(t, v) {
  try { if (!isSolo(t, t.view()) && v === 'auto') localStorage.removeItem(SET(t)); else localStorage.setItem(SET(t), v); } catch {}   // 'The game' leaves a later Just me game at its own default
  sync(t, t.view().game);
}
/** "DM decisions": in Roll the scene and in Settings, for the DM. With other people at the table there are two choices: the game, or the DM by hand (MD-35). */
export function decideBox({ t, $ }) {
  const solo = isSolo(t, t.view());   // asked now: the last tick may be from before this became a Just me game, and Full auto chosen then was thrown away
  const mode = decideMode(t), now = solo ? mode : mode === 'manual' ? 'manual' : 'auto', options = solo ? DECIDE : { manual: DECIDE.manual, auto: 'The game' };
  return $('label', { class: 'row', 'data-decidebox': '' }, $('span', {}, 'DM decisions'), $('select', { 'aria-label': 'DM decisions', onchange: ev => { setDecide(t, ev.target.value); if (isSolo(t, t.view())) pickedDecide(ev.target.value); t.emit('state'); } },
    ...Object.entries(options).map(([v, l]) => $('option', Object.assign({ value: v }, v === now ? { selected: '' } : {}), l))));
}
