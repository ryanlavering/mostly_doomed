/* MD-129 (docs/design/guests.md, section 4): nobody waits long. The table's device alone: what waits for a guest, how long it has, and what the table does then, which is what a bot would do.
   Nothing here is game state. A sign of the guest (an op of theirs, or a tap on their screen, sent as a whisper) restarts the wait. */
import { standing } from './turns.js';
import { savedAs } from './burst.js';
import { guestly, uidOf } from './owners.js';
import { activeKey, tidOf } from './encounter.js';
import { voteOpen, voters } from './flight.js';
import { houseRule } from './allow.js';
import { covered, takeOA } from './botrun.js';
import { boostSave } from './powers.js';
import { saveHow } from './stance.js';
import { castVote } from './fleebot.js';
import { rollCheck } from './exam.js';
import { SKILLS } from './tries.js';
import { CHECK_SKILLS } from './pd-game.js';
import { isGuests } from './owners.js';
import { vitals, vitalWords, plainName } from './npc.js';
import { host } from './host.js';

export const LIMITS = { mid: 45000, short: 30000, long: 120000, none: Infinity };
export const WARN_MS = 15000, LAX_MS = 1500, RETRY_MS = 10000, MISSES = 2;
/** Ops a guest's device sends without anybody touching it: no sign that somebody is there. */
export const AUTO_OPS = new Set(['join', 'leave', 'g/card', 'g/token', 'g/share', 'g/unshare', 'g/fxdone', 'g/declx', 'g/conc', 'g/sit']);

/* ---- pure ---- */
export const limitOf = g => LIMITS[houseRule(g, 'guests')];
/** Everything play waits for from guests, {cid, uid, key, kind, id, tag}; for one character the most pressing comes first. */
export function asksOf(g) {
  if (!g || !g.own) return [];
  const out = [], e = g.enc, fight = !!e && e.phase === 'combat' && !e.defeat;
  for (const [mid, c] of Object.entries(g.cards || {})) {
    if (c.away || !guestly(g, c)) continue;
    const cid = c.card.cid, key = 'c:' + cid, uid = uidOf(mid, c), down = g.dying && g.dying[key], vote = voteOpen(g);
    const add = (kind, id) => out.push({ cid, uid, key, kind, id, tag: `${kind}:${id}|${g.combats | 0}|${g.restored ? g.restored.at : ''}` });
    if (vote && g.flight.at && !g.flight.votes[key] && voters(g).includes(key)) add('vote', `${g.flight.n}:${g.flight.downs}`);
    if (down && down.st === 'dying' && down.due) add('dsave', `${down.s}:${down.f}:${e ? e.round : 0}`);
    for (const x of g.tpl || []) if (x.save && g.pos[key] && (x.on === key || (x.hits || []).includes(key)) && (x.saves || {})[key] === undefined) add('save', x.id);
    for (const x of g.conc || []) if (x.key === key && x.ok === undefined) add('conc', x.id);
    for (const o of g.oa || []) if (o.reactor === key && standing(g, o)) add('oa', o.id);
    for (const x of g.tries || []) if (x.key === key && x.st === 'roll') add('try', x.id);
    for (const x of g.exams || []) if (x.key === key && x.st === 'roll') add('exam', x.id);
    if (fight && !vote && !down && activeKey(g) === key) add('turn', `${e.round}:${e.turn}`);
  }
  return out;
}
/** The clock of one guest's character. `r`: what was kept from the last look; `ask`: what waits now, or null; `sign`: when the last sign of them came; `hold`: play is stopped anyway.
 *  → {r, left: ms still to go or null, act: '' | 'settle' (the table does it) | 'stand' (back to the bots)} */
export function stepClock(r, ask, { now, limit, sign = 0, hold = false, brought = false }) {
  const o = { tag: '', since: now, at: now, misses: 0, lax: false, done: '', doneAt: 0, seen: 0, ...r };
  if (sign > o.seen) Object.assign(o, { seen: sign, since: now, misses: 0, lax: false });
  const passed = now - o.at; o.at = now;
  if (!ask) { o.tag = ''; return { r: o, left: null, act: '' }; }
  if (ask.tag !== o.tag) { o.tag = ask.tag; o.since = now; } else if (hold) { o.since += passed; o.doneAt += passed; }
  if (hold) return { r: o, left: null, act: '' };
  if (o.done === ask.tag) {   // settled once, and still asked: it did not take
    if (now - o.doneAt < RETRY_MS) return { r: o, left: null, act: '' };
    o.doneAt = now; return { r: o, left: null, act: 'settle' };
  }
  const wait = o.lax ? LAX_MS : limit; if (wait === Infinity) return { r: o, left: null, act: '' };
  const left = wait - (now - o.since); if (left > 0) return { r: o, left: o.lax ? null : left, act: '' };
  o.done = ask.tag; o.doneAt = now;
  if (!o.lax) o.misses++;
  if (o.misses < MISSES) return { r: o, left: null, act: 'settle' };
  if (!brought) return { r: o, left: null, act: 'stand' };
  o.lax = true; return { r: o, left: null, act: 'settle' };
}

/* ---- the table's device ---- */
const fresh = room => ({ room, clock: {}, sign: {}, high: {}, warned: {}, lax: {}, turns: {}, tell: {} });
let mem = fresh('');
const use = t => { const room = (t.meta && t.meta.roomId) || 'x'; if (mem.room !== room) { mem = fresh(room); covered.clear(); } return mem; };
/** A test's own time limit (ms); else the house rule. */
const limitHere = g => { let v = 0; try { v = +localStorage.getItem('md.table.guestms'); } catch {} return v > 0 && limitOf(g) !== Infinity ? v : limitOf(g); };
const sheetOf = cid => ((((host() || {}).bag || {}).characters) || []).find(c => c.id === cid);
/** Somebody touched their screen. */
export const signOf = (t, uid, now = Date.now()) => { use(t).sign[uid] = now; };
function readOps(t, m, uid, now) {
  const top = (t.top && t.top.get(uid)) || 0;
  if (m.high[uid] === undefined || top < m.high[uid]) { m.high[uid] = top; return; }
  if (top === m.high[uid]) return;
  for (const op of t.ops.values()) if (op.a === uid && op.s > m.high[uid] && !AUTO_OPS.has(op.k)) { m.sign[uid] = now; break; }
  m.high[uid] = top;
}
const d20 = rng => 1 + Math.floor(rng() * 20);
const turnOf = g => g.enc && g.enc.phase === 'combat' ? `${g.combats | 0}|${g.restored ? g.restored.at : ''}|${g.enc.round}:${g.enc.turn}` : '';
/** The sheet as the table changed it goes to the guest, for a little while after the table did something with it (a potion, a spell slot, the form). */
function watchSheet(t, m, a, now) { const ch = sheetOf(a.cid); if (ch) m.tell[a.cid] = { uid: a.uid, sig: JSON.stringify(ch), until: now + 8000 }; }
function sendSheets(t, m, now) {
  for (const [cid, w] of Object.entries(m.tell)) {
    const ch = sheetOf(cid), sig = ch && JSON.stringify(ch);
    if (sig && sig !== w.sig && t.whisper(w.uid, { t: 'sitplay', cid, sheet: JSON.parse(sig) })) w.sig = sig;
    if (covered.has('c:' + cid)) w.until = now + 8000; else if (now > w.until) delete m.tell[cid];
  }
}
/** Do the one thing that waited, as a bot would, from the table's own copy of the sheet. A character somebody brought has no sheet here: end the turn, let the reaction go, roll plain. */
function settle(t, g, a, brought, rng) {
  const pd = host(), key = a.key, cid = a.cid, m = use(t), ch = !brought && sheetOf(cid);
  if (ch) watchSheet(t, m, a, Date.now());
  if (a.kind === 'turn') { if (!ch) { t.submit('g/endturn', {}); return; } m.turns[key] = turnOf(g); covered.add(key); return; }   // tickBots plays it
  if (a.kind === 'dsave') { t.submit('g/dsave', { key, n: d20(rng) }); return; }
  if (a.kind === 'oa') { const o = (g.oa || []).find(x => x.id === a.id); if (o && !(ch && takeOA(t, g, o, pd, {}))) t.submit('g/react', { id: o.id, take: false }); return; }
  if (a.kind === 'vote') {
    const hp = (Object.values(g.cards).find(c => !c.away && c.card.cid === cid) || { card: {} }).card.hp, v = castVote(g, key, ch && pd.nerve ? pd.nerve(cid) : 0, hp && hp.max ? Math.max(0, hp.cur) / hp.max : 1, rng);
    t.submit('g/flightvote', { v: v.v, keys: [key] }); return;
  }
  if (a.kind === 'save' || a.kind === 'conc') {
    const x = (a.kind === 'save' ? g.tpl : g.conc).find(y => y.id === a.id); if (!x) return;
    const ability = a.kind === 'save' ? x.save : 'con', put = (ok, n, r = { total: n, die: n }) => { if (a.kind === 'save') t.submit('g/tplsave', { id: x.id, key, ...savedAs(t.view().game, r, x.dc) }); else t.submit('g/concres', { id: x.id, ok, total: n }); };
    const plain = () => { const n = d20(rng); put(n >= x.dc, n); };
    if (!ch || !pd.rollSave) { plain(); return; }
    Promise.resolve().then(() => pd.rollSave(cid, ability, { dc: x.dc, ...(a.kind === 'save' ? saveHow(t.view().game, key, x.save) : {}) }))
      .then(r0 => { const r = a.kind === 'save' ? boostSave(t, key, r0, x.dc) : r0; if (r && r.ok && Number.isInteger(r.total)) put(typeof r.pass === 'boolean' ? r.pass : r.total >= x.dc, r.total, r); else plain(); })
      .catch(e => { console.warn('guest save', e); plain(); });
    return;
  }
  const x = (a.kind === 'try' ? g.tries : g.exams || []).find(y => y.id === a.id); if (!x) return;
  const r = rollCheck(ch ? pd.bag : null, key, x.skill, rng);
  t.submit(a.kind === 'try' ? 'g/tryroll' : 'g/checkres', { id: x.id, total: r.total, d20: r.d20, bonus: r.bonus });
}
/** Nobody is the DM at a table that runs itself: what a guest asks of one gets the answer the game would suggest (the DM form's own start values), at once.
 *  Ask-first actions and moves are answered the same way in allowpane.js; doors need no answer. */
export function answerGuests(t, g) {
  for (const x of g.tries || []) {
    if (!isGuests(g, x.key)) continue;
    if (x.st === 'ask') {
      const e = g.enc, turn = e && e.phase === 'combat' && activeKey(g) === x.key, used = turn && (e.acts[x.key] || {}).action;
      t.submit('g/tryres', { id: x.id, act: 'check', cost: turn && !used ? 'action' : 'none', skill: SKILLS.find(s => x.text.toLowerCase().includes(s)) || 'athletics', dc: 15 });
    } else if (x.st === 'pass' || x.st === 'fail') t.submit('g/tryres', { id: x.id, act: 'tell', note: '' });
  }
  for (const x of g.exams || []) {
    if (!isGuests(g, x.key)) continue;
    const l = (g.loot || []).find(y => y.id === x.item), captive = l && l.kind === 'npc';
    if (x.st === 'ask') t.submit('g/check', { id: x.id, skill: captive && vitals(l).hp.cur < 1 ? 'medicine' : CHECK_SKILLS[0], dc: 12 });
    else if (x.st === 'pass') { if (captive) t.submit('g/know', { id: l.id, text: `${plainName(l.label)}: ${vitalWords(vitals(l))}`, more: true }); t.submit('g/exdone', { id: x.id }); }
    else if (x.st === 'fail') t.submit('g/exdone', { id: x.id });
  }
}
/** Every tick on the table's device. `hold`: play is stopped (pause, or this person is deciding something): the clock stops too. */
export function tickGuestClock(t, v, { hold = false, now = Date.now(), rng = Math.random } = {}) {
  let g = v.game; const m = use(t);
  for (const key of [...covered]) if (!g.own || activeKey(g) !== key || turnOf(g) !== m.turns[key]) covered.delete(key);
  if (!g.own) { m.clock = {}; return; }
  if (!g.halt) { answerGuests(t, g); g = t.view().game; }
  const asks = asksOf(g), limit = limitHere(g), there = new Set();
  for (const [mid, c] of Object.entries(g.cards || {})) {
    if (c.away || !guestly(g, c)) continue;
    const cid = c.card.cid, uid = uidOf(mid, c); there.add(cid); readOps(t, m, uid, now);
    let was = m.clock[cid]; if (was && was.uid !== uid) was = null;
    const ask = asks.find(a => a.cid === cid) || null, sign = m.sign[uid] || 0;
    if (!was) was = { uid, seen: sign };
    const { r, left, act } = stepClock(was, ask, { now, limit, sign, hold, brought: !c.guest });
    m.clock[cid] = r;
    const warn = left !== null && left <= Math.min(WARN_MS, limit / 2) ? r.tag : '';   // said once for each thing that waits
    if (warn !== (m.warned[cid] || '') && t.whisper(uid, { t: 'warn', cid, s: warn ? Math.ceil(left / 1000) : 0 })) m.warned[cid] = warn;
    if (r.lax !== !!m.lax[cid] && t.whisper(uid, { t: 'lax', cid, on: r.lax })) m.lax[cid] = r.lax;
    if (act === 'settle') settle(t, t.view().game, ask, !c.guest, rng);
    else if (act === 'stand') {   // two in a row: the hero is a bot's again, and that bot does what waits
      t.whisper(uid, { t: 'took', cid, why: 'idle' });
      if (ask.kind !== 'turn') settle(t, t.view().game, ask, false, rng);
      t.submit('g/stand', { cid }); delete m.clock[cid];
    }
  }
  for (const cid of Object.keys(m.clock)) if (!there.has(cid)) delete m.clock[cid];
  sendSheets(t, m, now);
}
