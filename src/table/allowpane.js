/* PD-425: asking the DM first, on screen. askFirst() stands before a player's action; tickAllow() runs the countdown on the DM's device and carries out the answer on the asker's;
   renderAllow() is the card in the strip; allowSettings() the DM's "Advanced table rules". Rules: src/table/allow.js. */
import { folds } from './folds.js';
import { isGuests } from './owners.js';
import { ruleOf, pending, counting, dmCall, callText, cleanAllow, healRule, HEALS, HOUSE, houseRule, bodyRule, BODIES, TYPES, MODES, SECS_MAX, WHY_MAX, denyWhy } from './allow.js';
import { nameOf } from './now.js';
import { stripNote } from './nowpane.js';
import { RES, resText } from './result.js';
import { sendResult, tickResults, acOfKey, rollDice } from './botrun.js';
import { hpOf } from './hppane.js';
import { host } from './host.js';
import { openSheet, backSheet, homeSheets } from './sheets.js';
import { waits } from './decide.js';   // PD-466
import { moreButton } from './chainpane.js';   // MD-35
import { putAway } from './hand.js';

const KEY = 'md.table.allow', GRACE = 5000;   // how long after the countdown the asker's device goes on by itself, when the DM's is gone
const mem = { mine: null, count: { id: '', left: 0, at: 0, sent: 0 }, edit: null, open: false, set: '' };
const dmOf = v => v.game.dm || v.host;
const when = g => { const e = g.enc; return !e ? '' : e.phase === 'combat' ? `combat|${e.round}|${e.turn}` : e.phase; };
/** Is this type of action switched off for me? The reason for a greyed button, or ''. */
export const offWhy = (g, type, isDM) => !isDM && ruleOf(g, type) === 'deny' ? denyWhy(g, type) : '';

/** Do `run(g)` now, or once the DM allows it. spec = {type, key, text}: what the DM reads. `run` gets the table as it is then. Returns true when it ran at once. */
export function askFirst(t, spec, run) {
  const v = t.view(), g = v.game, r = v.me === dmOf(v) ? 'once' : ruleOf(g, spec.type);
  if (r === 'once' && v.me !== dmOf(v) && !g.halt) { const c = dmCall(g, dmOf(v), k => nameOf(g, k)); if (c) { stripNote(t, `${callText(c)} Then do that again.`); return false; } }   // PD-447: what needs asking lines up instead
  if (r === 'once' || g.halt) { run(g); return true; }   // a paused table says so itself
  if (r === 'deny') { stripNote(t, denyWhy(g, spec.type)); return false; }
  if (mem.mine && (g.decl || []).some(x => x.a === v.me && x.st === 'no')) mem.mine = null;   // it was answered; the tick that clears it away may still be to come
  if (mem.mine || (g.decl || []).some(x => x.a === v.me && x.st !== 'no')) { stripNote(t, 'One thing at a time: the DM still has your last one.'); return false; }
  mem.mine = { run, when: when(g), at: Date.now(), id: '' }; mem.why = '';
  t.submit('g/decl', spec); t.emit('state'); return false;
}

/** Every tick, on every device. */
export function tickAllow(t, g, me, isDM) {
  if (isDM) publish(t, g);
  tickResults(t, g, me, isDM, host());
  const now = Date.now(), dm = dmOf(t.view()), list = pending(g, dm), cur = counting(list, g), c = mem.count;
  if (!cur) mem.count = { guest: c.guest, guestAt: c.guestAt, id: '', left: 0, at: now, sent: 0 };
  else if (c.id !== cur.id || c.secs !== cur.secs) mem.count = { guest: c.guest, guestAt: c.guestAt, id: cur.id, secs: cur.secs, left: cur.secs * 1000, at: now, sent: 0 };
  else { if (!g.halt && !waits(t)) c.left -= now - c.at; c.at = now; }
  const k = mem.count;
  if (isDM && g.own && !g.halt) {   // MD-129: nobody is the DM here: what a guest's character waits for is allowed at once, unless the person at the table holds it
    const held = id => [...(g.decl || []), ...(g.res || [])].some(x => x.id === id && x.st === 'hold') || ((g.enc && g.enc.queue) || []).some(q => q.id === id && q.hold);
    const x = list.find(i => isGuests(g, i.key) && !held(i.id));
    if (x && (k.guest !== x.id || now - k.guestAt > 2000)) { k.guest = x.id; k.guestAt = now; answer(t, x, 'ok', isDM); }
  }
  if (cur && !g.halt && !waits(t) && k.left <= (isDM ? 0 : -GRACE) && (isDM || cur.a === me) && now - k.sent > 2000) { k.sent = now; answer(t, cur, 'ok', isDM); }
  for (const el of document.querySelectorAll('#tabledrawer [data-count]')) el.textContent = countText(el.dataset.count);   // the text alone: a redraw every second would shut an open list
  if (!isDM) settle(t, g, me); else mem.mine = null;
}
const countText = id => mem.count.id === id && mem.count.left > 0 ? ` ${Math.ceil(mem.count.left / 1000)}` : '';
const answer = (t, x, act, isDM, why) => x.res ? (act === 'hold' ? t.submit('g/reshold', { id: x.id }) : sendResult(t, x.res, {}, host(), isDM)) : act === 'ok' && x.move && isDM ? t.submit('g/qgo', { id: x.id }) : t.submit('g/declans', { id: x.id, act, ...(why ? { why } : {}) });

const saidNo = (t, why) => stripNote(t, `The DM said no${why ? `: ${why}` : ''}. Nothing is spent.`);
/** The DM's reason travels on its own and may come before or after the no itself: whichever is last, the reason stays on the screen. */
export function deniedWhy(t, why) { mem.why = why.replace(/\s+/g, ' ').slice(0, 80); saidNo(t, mem.why); }

/** The asker's side: carry out what was allowed, say what was not. */
function settle(t, g, me) {
  const d = (g.decl || []).find(x => x.a === me), m = mem.mine;
  if (d && d.st === 'no') { if (putAway(g, me, d.key)) return; t.submit('g/declx', { id: d.id }); mem.mine = null; saidNo(t, d.why || mem.why); return; }   // MD-19: a no waits for whose it was
  if (!d) { if (m && (m.id || Date.now() - m.at > 8000)) mem.mine = null; return; }
  if (!m) { t.submit('g/declx', { id: d.id }); return; }   // this page was loaded again: what was to be done is lost, and nothing was spent
  m.id = d.id;
  if (m.when !== when(g)) { t.submit('g/declx', { id: d.id }); mem.mine = null; stripNote(t, 'Too late: the turn went on before the DM answered. Nothing is spent.'); return; }
  if (d.st !== 'ok' || g.halt || dmCall(g, dmOf(t.view()))) return;
  mem.mine = null; t.submit('g/declx', { id: d.id }); m.run(t.view().game); t.emit('state');
}

/** What waits, for the strip's message box: the DM's Allow, Wait and Deny; for the asker, that it waits and a way back. */
export function renderAllow({ t, g, me, isDM, $ }) {
  const dm = dmOf(t.view()), list = pending(g, dm, k => nameOf(g, k)), cur = counting(list, g);
  const num = x => x === cur && mem.count.id !== x.id && x.secs ? ` ${x.secs}` : countText(x.id);   // the full number until the first tick
  if (!isDM) {
    const other = () => { const c = dmCall(g, dm, k => nameOf(g, k)); return c ? [$('div', { class: 'askrow', 'data-deciding': c.id, role: 'status' }, $('span', {}, callText(c)))] : []; };   // PD-447
    const x = list.find(y => y.a === me && !putAway(g, me, y.key)), r = list.find(y => y.res); if (!x || x.res) return r ? [$('div', { class: 'askrow', 'data-deciding': r.id, role: 'status' }, $('span', {}, `The DM is deciding what comes of ${nameOf(g, r.key)}'s ${r.res.kind === 'heal' ? 'healing' : 'attack'}.`))] : other();
    return [$('div', { class: 'askrow', 'data-asking': x.id, role: 'status' }, $('span', {}, x.secs === null ? 'The DM is thinking about it: ' : 'Waiting for the DM', x.secs === null ? null : $('b', { 'data-count': x.id }, num(x)), x.secs === null ? x.text : `: ${x.text}`),
      x.move ? null : $('button', { class: 'small', onclick: () => { mem.mine = null; t.submit('g/declx', { id: x.id }); } }, 'Take it back'))];
  }
  const shown = list.filter(x => x.secs === null || x === cur), more = list.length - shown.length;
  return [...[...shown].sort((a, b) => (b === cur) - (a === cur)).map(x => {
    if (x.res) { const c = resultCard({ t, g, me, x, cur, num, $ }), more = moreButton(t, $); if (more) c.append(more); return c; }
    const name = (t.view().members.find(m => m.uid === x.a) || {}).name || 'them';
    return $('div', { class: 'askrow', 'data-allow': x.id, role: 'alert' }, $('span', {}, x.text),
      $('button', { class: 'small primary', onclick: () => answer(t, x, 'ok', true) }, 'Allow', x.secs === null ? null : $('b', { 'data-count': x.id }, num(x))),
      x.secs === null ? null : $('button', { class: 'small', onclick: () => answer(t, x, 'hold', true) }, 'Wait'),
      $('button', { class: 'small', onclick: () => { answer(t, x, 'no', true); openSheet('why', { a: x.a, name }); } }, 'Deny'));   // PD-463: no at once; a reason is offered after
  }), ...(more ? [$('p', { class: 'muted' }, `${more} more after this.`)] : [])];
}
const WHYS = ['Not possible here', 'Out of reach', 'Wait a moment', 'Say it another way'];
/** PD-463: the sheet after Deny: a reason for the one who asked, if the DM likes. It goes to them alone. */
export function whySheet({ t, $, arg }) {
  const send = why => { if (why) t.whisper(arg.a, { t: 'why', why }); homeSheets(); };
  const inp = $('input', { type: 'text', 'aria-label': 'Reason, if you like', placeholder: 'Reason, if you like', maxlength: WHY_MAX, 'data-keep': 'why:' + arg.a });
  inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') send(inp.value.trim()); });
  return [$('div', { class: 'why' }, ...WHYS.map(w => $('button', { type: 'button', onclick: () => send(w) }, w))), $('div', { class: 'row' }, inp, $('button', { type: 'button', class: 'primary', onclick: () => send(inp.value.trim()) }, 'Send')),
    $('p', { class: 'muted' }, 'It is already denied, and nothing was spent.')];
}
/** What only the DM may know about a result: the AC it was rolled against and what it does to the target's HP. */
function onlyYou(g, r, me) {
  const pd = host(), hp = hpOf(g, r.target, pd, me, true), to = hp && (r.kind === 'heal' ? Math.min(hp.max, hp.cur + r.n) : r.hit ? Math.max(0, hp.cur - r.n) : hp.cur);
  return [r.kind === 'attack' && `${r.total} against AC ${acOfKey(g, r.target, pd)}`, hp && `${nameOf(g, r.target)}: ${hp.cur}${to === hp.cur ? '' : ` to ${to}`} HP`].filter(Boolean).join('. ');
}
/** The result card: Send (on the countdown), Wait, and Change. */
function resultCard({ t, g, me, x, cur, num, $ }) {
  const r = x.res, name = k => nameOf(g, k), redo = () => t.emit('state');
  const card = $('div', { class: 'askrow', 'data-result': x.id, role: 'alert' }, $('span', {}, x.text), $('small', { class: 'muted' }, `Only you: ${onlyYou(g, r, me)}.`),
    $('button', { class: 'small primary', onclick: () => answer(t, x, 'ok', true) }, 'Send', x.secs === null ? null : $('b', { 'data-count': x.id }, num(x))),
    x.secs === null ? null : $('button', { class: 'small', onclick: () => answer(t, x, 'hold', true) }, 'Wait'),
    $('button', { class: 'small', onclick: () => { if (!mem.edit || mem.edit.id !== x.id) mem.edit = { id: x.id, hit: r.hit, n: r.n, rider: r.rider, text: null }; if (x.secs !== null) answer(t, x, 'hold', true); openSheet('q', 'res:' + x.id); } }, 'Change'));
  if (!mem.edit || mem.edit.id !== x.id) return card;
  const e = mem.edit, now = () => ({ ...r, hit: e.hit, n: e.n }), auto = () => resText(now(), name, r);
  const words = $('input', { type: 'text', 'aria-label': 'What the players read', maxlength: 300, value: e.text ?? auto(), oninput: ev => { e.text = ev.target.value; }, 'data-keep': `restext:${x.id}:${e.text === null ? auto() : ''}` });   // the sentence follows the numbers until the DM writes one
  const told = () => `Rolled: ${x.text} Only you: ${onlyYou(g, now(), me)}.`, info = $('small', { class: 'muted' }, told());   // both follow the number in place: a redraw would take the button from under the finger
  const go = () => { const f = { n: r.kind === 'heal' || e.hit ? e.n : 0, ...(r.kind === 'attack' ? { hit: e.hit, rider: e.rider } : {}), text: (e.text || '').trim() }, sent = f.text || auto(); mem.edit = null; homeSheets(); if (sent !== x.text || f.n !== r.n) keep(x.text, sent, f.n === r.n ? '' : `${r.n} became ${f.n}`); sendResult(t, r, f, host(), true); redo(); };
  card.qFull = $('div', { class: 'askrow resedit', 'data-result': x.id }, $('span', {}, x.text),
    r.kind === 'attack' ? $('label', {}, $('input', Object.assign({ type: 'checkbox', 'aria-label': 'It hits', onchange: ev => { e.hit = ev.target.checked; if (e.hit && !e.n) e.n = r.n || (r.dice ? rollDice(r.dice) : 1); redo(); } }, e.hit ? { checked: '' } : {})), ' Hits') : null,
    r.kind === 'heal' || e.hit ? $('label', {}, r.kind === 'heal' ? 'Healing ' : 'Damage ', $('input', { type: 'number', inputmode: 'numeric', min: '0', max: '999', value: String(e.n), 'aria-label': r.kind === 'heal' ? 'Healing' : 'Damage', 'data-keep': 'resn:' + x.id, oninput: ev => { if (/^\d{1,3}$/.test(ev.target.value)) e.n = +ev.target.value; if (e.text === null) words.value = auto(); info.textContent = told(); } })) : null,
    r.rider && e.hit ? $('label', {}, $('input', Object.assign({ type: 'checkbox', 'aria-label': `With the effect of ${r.rider}`, onchange: ev => { e.rider = ev.target.checked ? r.rider : ''; redo(); } }, e.rider ? { checked: '' } : {})), ` ${r.rider}`) : null,
    words, $('button', { class: 'small primary', onclick: go }, 'Send'), $('button', { class: 'small', onclick: () => { mem.edit = null; backSheet(); } }, 'Back'),
    info);
  return card;
}
/** The DM's own log of what was changed: the result as rolled beside what was sent. On this device only. */
const LOG = 'md.table.reslog', logged = () => { try { return JSON.parse(sessionStorage.getItem(LOG)) || []; } catch { return []; } };
const keep = (was, sent, n) => { try { sessionStorage.setItem(LOG, JSON.stringify([...logged(), { was, sent, n }].slice(-20))); } catch {} };
export const changedLog = $ => { const l = logged(); return l.length ? $('div', { class: 'card', 'data-reslog': '' }, $('h2', {}, 'Results you changed'), ...l.reverse().map(x => $('div', { class: 'prow' }, $('div', { class: 'nm' }, x.sent, $('div', { class: 'st' }, `Rolled: ${x.was}${x.n ? ` (${x.n})` : ''}`))))) : null; };
/** Room for a result card, kept for the whole fight so that the table does not move when one comes. */
export const tallBox = (g, isDM) => isDM && !!g.allow && g.allow.res !== 'off' && !!g.enc && g.enc.phase === 'combat';
/** Does anything wait for this DM? (the badge on the Table button) */
export const asksDM = v => pending(v.game, dmOf(v)).length > 0;

/* The DM's settings live on the DM's device and are told to the table. A new table asks by default; the test transport does not, unless a test or a script says so. */
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
function publish(t, g) {
  if (g.allow || mem.set === t.meta?.roomId) return;
  const s = saved(); if (!s && /[?&]tablenet=loopback/.test(location.search)) return;
  mem.set = t.meta?.roomId; t.submit('g/allowset', cleanAllow(s));
}
/** "Advanced table rules": the countdown, one switch for all of it, and a rule for each type of action. */
export function allowSettings({ t, g, $ }) {
  const c = cleanAllow(g.allow || { on: false, res: 'off' }), put = p => { const n = cleanAllow({ ...c, ...p }); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch {} t.submit('g/allowset', n); };
  const sel = (label, list, cur, set, off) => $('select', Object.assign({ 'aria-label': label, onchange: ev => set(ev.target.value) }, off ? { disabled: '' } : {}), ...list.map(([v, n]) => $('option', Object.assign({ value: String(v) }, String(v) === String(cur) ? { selected: '' } : {}), n)));
  const modes = Object.entries(MODES);
  return $('details', Object.assign({ class: 'allowset', 'data-allowset': '', ...folds(v => { mem.open = v; }) }, mem.open ? { open: '' } : {}), $('summary', {}, 'Advanced table rules'),
    $('label', { class: 'row' }, $('input', Object.assign({ type: 'checkbox', 'aria-label': 'Ask me before players act', onchange: ev => put({ on: ev.target.checked }) }, c.on ? { checked: '' } : {})), $('span', {}, 'Ask me before players act')),
    $('label', { class: 'row' }, $('span', {}, 'Countdown'), sel('Countdown', [...Array.from({ length: SECS_MAX }, (_, i) => [i + 1, `${i + 1} s, then it is allowed`]), [0, 'none: always wait for me']], c.secs, v => put({ secs: +v }), !c.on && c.res === 'off')),
    $('label', { class: 'row' }, $('span', {}, 'Results in a fight'), sel('Results in a fight', Object.entries(RES), c.res, v => put({ res: v }))),
    $('label', { class: 'row' }, $('span', {}, 'When a monster heals, players see'), sel('When a monster heals, players see', Object.entries(HEALS), healRule(g), v => put({ heal: v }))),
    ...Object.entries(HOUSE).map(([id, r]) => $('label', { class: 'row' }, $('span', {}, r.name), sel(r.name, Object.entries(r.opts), houseRule(g, id), v => put({ [id]: v })))),
    $('label', { class: 'row' }, $('span', {}, 'Searching bodies'), sel('Searching bodies', Object.entries(BODIES), bodyRule(g), v => put({ body: v }))),
    ...Object.entries(TYPES).map(([id, ty]) => $('div', { class: 'allowrow' }, $('b', {}, ty.name), ...[['free', 'Exploring'], ['fight', 'In a fight']].map(([w, l]) => $('label', {}, l + ' ', sel(`${ty.name}: ${l.toLowerCase()}`, modes, c.rules[id][w], v => put({ rules: { ...c.rules, [id]: { ...c.rules[id], [w]: v } } }), !c.on))))),
    $('small', { class: 'muted' }, 'Bots, monsters and your own characters are never asked about, nor are death saves and reactions. A written request to you always waits.'));
}
