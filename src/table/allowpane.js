/* PD-425: asking the DM first, on screen. askFirst() stands before a player's action; tickAllow() runs the countdown on the DM's device and carries out the answer on the asker's;
   renderAllow() is the card in the strip; allowSettings() the DM's "Advanced table rules". Rules: src/table/allow.js. */
import { ruleOf, pending, counting, cleanAllow, TYPES, MODES, SECS_MAX, WHY_MAX, SWITCHED_OFF } from './allow.js';
import { nameOf } from './now.js';
import { stripNote } from './nowpane.js';

const KEY = 'pd.table.allow', GRACE = 5000;   // how long after the countdown the asker's device goes on by itself, when the DM's is gone
const mem = { mine: null, count: { id: '', left: 0, at: 0, sent: 0 }, deny: '', open: false, set: '' };
const dmOf = v => v.game.dm || v.host;
const when = g => { const e = g.enc; return !e ? '' : e.phase === 'combat' ? `combat|${e.round}|${e.turn}` : e.phase; };
/** Is this type of action switched off for me? The reason for a greyed button, or ''. */
export const offWhy = (g, type, isDM) => !isDM && ruleOf(g, type) === 'deny' ? SWITCHED_OFF : '';

/** Do `run(g)` now, or once the DM allows it. spec = {type, key, text}: what the DM reads. `run` gets the table as it is then. Returns true when it ran at once. */
export function askFirst(t, spec, run) {
  const v = t.view(), g = v.game, r = v.me === dmOf(v) ? 'once' : ruleOf(g, spec.type);
  if (r === 'once' || g.halt) { run(g); return true; }   // a paused table says so itself
  if (r === 'deny') { stripNote(t, SWITCHED_OFF); return false; }
  if (mem.mine || (g.decl || []).some(x => x.a === v.me && x.st !== 'no')) { stripNote(t, 'One thing at a time: the DM still has your last one.'); return false; }
  mem.mine = { run, when: when(g), at: Date.now(), id: '' };
  t.submit('g/decl', spec); t.emit('state'); return false;
}

/** Every tick, on every device. */
export function tickAllow(t, g, me, isDM) {
  if (isDM) publish(t, g);
  const now = Date.now(), dm = dmOf(t.view()), list = pending(g, dm), cur = counting(list), c = mem.count;
  if (!cur) mem.count = { id: '', left: 0, at: now, sent: 0 };
  else if (c.id !== cur.id || c.secs !== cur.secs) mem.count = { id: cur.id, secs: cur.secs, left: cur.secs * 1000, at: now, sent: 0 };
  else { if (!g.halt) c.left -= now - c.at; c.at = now; }
  const k = mem.count;
  if (cur && !g.halt && k.left <= (isDM ? 0 : -GRACE) && (isDM || cur.a === me) && now - k.sent > 2000) { k.sent = now; answer(t, cur, 'ok', isDM); }
  for (const el of document.querySelectorAll('#tabledrawer [data-count]')) el.textContent = countText(el.dataset.count);   // the text alone: a redraw every second would shut an open list
  if (!isDM) settle(t, g, me); else mem.mine = null;
}
const countText = id => mem.count.id === id && mem.count.left > 0 ? ` ${Math.ceil(mem.count.left / 1000)}` : '';
const answer = (t, x, act, isDM, why) => act === 'ok' && x.move && isDM ? t.submit('g/qgo', { id: x.id }) : t.submit('g/declans', { id: x.id, act, ...(why ? { why } : {}) });

/** The asker's side: carry out what was allowed, say what was not. */
function settle(t, g, me) {
  const d = (g.decl || []).find(x => x.a === me), m = mem.mine;
  if (d && d.st === 'no') { t.submit('g/declx', { id: d.id }); mem.mine = null; stripNote(t, `The DM said no${d.why ? `: ${d.why}` : ''}. Nothing is spent.`); return; }
  if (!d) { if (m && (m.id || Date.now() - m.at > 8000)) mem.mine = null; return; }
  if (!m) { t.submit('g/declx', { id: d.id }); return; }   // this page was loaded again: what was to be done is lost, and nothing was spent
  m.id = d.id;
  if (m.when !== when(g)) { t.submit('g/declx', { id: d.id }); mem.mine = null; stripNote(t, 'Too late: the turn went on before the DM answered. Nothing is spent.'); return; }
  if (d.st !== 'ok' || g.halt) return;
  mem.mine = null; t.submit('g/declx', { id: d.id }); m.run(t.view().game); t.emit('state');
}

/** What waits, for the strip's message box: the DM's Allow, Wait and Deny; for the asker, that it waits and a way back. */
export function renderAllow({ t, g, me, isDM, $ }) {
  const dm = dmOf(t.view()), list = pending(g, dm, k => nameOf(g, k)), cur = counting(list);
  const num = x => x === cur && mem.count.id !== x.id && x.secs ? ` ${x.secs}` : countText(x.id);   // the full number until the first tick
  if (!isDM) {
    const x = list.find(y => y.a === me); if (!x) return [];
    return [$('div', { class: 'askrow', 'data-asking': x.id, role: 'status' }, $('span', {}, x.secs === null ? 'The DM is thinking about it: ' : 'Waiting for the DM', x.secs === null ? null : $('b', { 'data-count': x.id }, num(x)), x.secs === null ? x.text : `: ${x.text}`),
      x.move ? null : $('button', { class: 'small', onclick: () => { mem.mine = null; t.submit('g/declx', { id: x.id }); } }, 'Take it back'))];
  }
  const shown = list.filter(x => x.secs === null || x === cur), more = list.length - shown.length;
  return [...[...shown].sort((a, b) => (b === cur) - (a === cur)).map(x => {
    if (mem.deny === x.id) {
      const inp = $('input', { type: 'text', 'aria-label': 'Reason, if you like', placeholder: 'Reason, if you like', maxlength: WHY_MAX, 'data-keep': 'deny:' + x.id }), go = () => { mem.deny = ''; answer(t, x, 'no', true, inp.value.trim()); };
      inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') go(); });
      return $('div', { class: 'askrow', 'data-allow': x.id }, $('span', {}, x.text), inp, $('button', { class: 'small primary', onclick: go }, 'Deny it'), $('button', { class: 'small', onclick: () => { mem.deny = ''; t.emit('state'); } }, 'Back'));
    }
    return $('div', { class: 'askrow', 'data-allow': x.id, role: 'alert' }, $('span', {}, x.text),
      $('button', { class: 'small primary', onclick: () => answer(t, x, 'ok', true) }, 'Allow', x.secs === null ? null : $('b', { 'data-count': x.id }, num(x))),
      x.secs === null ? null : $('button', { class: 'small', onclick: () => answer(t, x, 'hold', true) }, 'Wait'),
      $('button', { class: 'small', onclick: () => { mem.deny = x.id; if (x.secs !== null) answer(t, x, 'hold', true); t.emit('state'); } }, 'Deny'));   // the countdown must not run out under the reason being typed
  }), ...(more ? [$('p', { class: 'muted' }, `${more} more after this.`)] : [])];
}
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
  const c = cleanAllow(g.allow || { on: false }), put = p => { const n = cleanAllow({ ...c, ...p }); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch {} t.submit('g/allowset', n); };
  const sel = (label, list, cur, set, off) => $('select', Object.assign({ 'aria-label': label, onchange: ev => set(ev.target.value) }, off ? { disabled: '' } : {}), ...list.map(([v, n]) => $('option', Object.assign({ value: String(v) }, String(v) === String(cur) ? { selected: '' } : {}), n)));
  const modes = Object.entries(MODES);
  return $('details', Object.assign({ class: 'allowset', 'data-allowset': '', ontoggle: ev => { mem.open = ev.target.open; } }, mem.open ? { open: '' } : {}), $('summary', {}, 'Advanced table rules'),
    $('label', { class: 'row' }, $('input', Object.assign({ type: 'checkbox', 'aria-label': 'Ask me before players act', onchange: ev => put({ on: ev.target.checked }) }, c.on ? { checked: '' } : {})), $('span', {}, 'Ask me before players act')),
    $('label', { class: 'row' }, $('span', {}, 'Countdown'), sel('Countdown', [...Array.from({ length: SECS_MAX }, (_, i) => [i + 1, `${i + 1} s, then it is allowed`]), [0, 'none: always wait for me']], c.secs, v => put({ secs: +v }), !c.on)),
    ...Object.entries(TYPES).map(([id, ty]) => $('div', { class: 'allowrow' }, $('b', {}, ty.name), ...[['free', 'Exploring'], ['fight', 'In a fight']].map(([w, l]) => $('label', {}, l + ' ', sel(`${ty.name}: ${l.toLowerCase()}`, modes, c.rules[id][w], v => put({ rules: { ...c.rules, [id]: { ...c.rules[id], [w]: v } } }), !c.on))))),
    $('small', { class: 'muted' }, 'Bots, monsters and your own characters are never asked about, nor are death saves and reactions. A written request to you always waits.'));
}
