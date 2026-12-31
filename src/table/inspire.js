/* MD-52: Bardic Inspiration on an ability check. SRD: whoever holds the die decides after the d20 and before the DM says how it went. So a rolled check waits on this device until its holder answers;
   the DC is not shown, and whether the die made a difference is never told. Where the DM's device rolls (a lock, a search), the question comes before the roll. A bot, and Full auto, use the die by a rule
   that does not look at the DC: on a d20 of 12 or less. What waits is kept over a reload, so it cannot be rolled a second time. */
import { keyFor } from './keys.js';
import { boonsOf, nameOf } from './powers.js';
import { playsItself } from './decide.js';
import { lookWhy, openFeats } from './feats.js';

const KEY = 'md.table.held';
let mem = null;
const list = () => { if (!mem) { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); mem = Array.isArray(v) ? v : []; } catch { mem = []; } } return mem; };
const keep = v => { mem = v; try { localStorage.setItem(KEY, JSON.stringify(v.slice(-12))); } catch { /* private mode */ } };
const dieOf = (g, key) => (boonsOf(g, key).die || {}).n || 0;
const line = g => (g.combats | 0) + '|' + (g.restored ? g.restored.at : '');
const turnOf = g => g.enc && g.enc.phase === 'combat' ? `${g.enc.round}:${g.enc.turn}` : '';
/* an exam and a try wait in the state; a lock or a search has its own roll; the rest is the turn's own doing */
const WAITS = { 'g/checkres': 'exams', 'g/tryroll': 'tries' };

/** The check goes to the table, with the die (rolled here) where `n`. The die is spent only once the check was taken. */
function send(t, e, n) {
  const r = !n ? e.r : e.op === 'g/dreq' ? { die: n } : { ...e.r, total: e.r.total + n, ...(Number.isInteger(e.r.bonus) ? { bonus: e.r.bonus + n } : {}) };
  const ok = t.submit(e.op, { ...e.base, ...(r || {}) }); if (ok && n) t.submit('g/power', { key: e.key, kind: 'die', end: true, n });
  return ok;
}
const roll = (die, rng) => 1 + Math.floor(rng() * die);
/** A bot's check (and any check in Full auto): sent at once, with the die on a poor or middling roll. `r` null = the DM's device rolls, and the die goes on a lock. */
export function botCheck(t, { op, base, key, r = null }, rng = Math.random) {
  const die = dieOf(t.view().game, key), use = die && (r ? r.d20 <= 12 : base.act === 'unlock' && !keyFor(t.view().game));
  return send(t, { op, base, key, r }, use ? roll(die, rng) : 0);
}
/** A check made by hand: without a die it goes at once; with one it waits for the answer. `label` says what is rolled. True when it went or waits. */
export function handCheck(t, { op, base, key, r = null, label }) {
  const g = t.view().game; if (!dieOf(g, key)) return send(t, { op, base, key, r }, 0);
  if (playsItself(t)) return botCheck(t, { op, base, key, r });
  const id = [op, key, base.id || base.act || '', base.x ?? '', base.y ?? ''].join('|');
  if (!list().some(x => x.id === id)) { keep([...list(), { id, op, base, key, r, label, line: line(g), turn: turnOf(g) }]); t.emit('state'); }
  return true;
}
export function answerCheck(t, id, add, rng = Math.random) {
  const e = list().find(x => x.id === id); if (!e) return;
  keep(list().filter(x => x !== e)); const die = dieOf(t.view().game, e.key); send(t, e, add && die ? roll(die, rng) : 0); t.emit('state');
}
/** Is what was rolled for still waiting for it? */
function stands(g, e) {
  if (e.line !== line(g) || !g.pos[e.key]) return false;
  if (WAITS[e.op]) return (g[WAITS[e.op]] || []).some(x => x.id === e.base.id && x.st === 'roll');
  if (e.op === 'g/dreq') return true;
  if (e.turn !== turnOf(g)) return false;
  if (e.op !== 'g/featlook') return true;
  const f = openFeats(g).find(x => x.id === e.base.id); return !!f && lookWhy(g, f, e.key) === '';
}
/** Every tick: what is moot is dropped; a check whose die is gone goes as it was rolled. */
export function tickChecks(t, g) {
  if (g.halt || !list().length) return;
  const gone = list().filter(e => !stands(g, e) || !dieOf(g, e.key)); if (!gone.length) return;
  keep(list().filter(e => !gone.includes(e))); for (const e of gone) if (stands(g, e)) send(t, e, 0); t.emit('state');
}
/** The question, one card a check: null when there is none. */
export function renderChecks({ table: t, g, $ }) {
  const cards = list().filter(e => stands(g, e) && dieOf(g, e.key)).map(e => { const d = dieOf(g, e.key), who = nameOf(g, e.key);
    return $('div', { class: 'tryrow', 'data-pending': '', 'data-inspire': '', 'data-qk': 'inspire:' + e.id },
      $('div', { class: 'nm' }, e.r ? `${who} rolled ${e.r.total} for ${e.label}. Add the Bardic Inspiration die (d${d}) before the DM says how it went?` : `${who}: add the Bardic Inspiration die (d${d}) to ${e.label}?`),
      $('div', { class: 'row' }, $('button', { class: 'small primary', onclick: () => answerCheck(t, e.id, true) }, `Add the d${d}`), $('button', { class: 'small', onclick: () => answerCheck(t, e.id, false) }, e.r ? `Keep ${e.r.total}` : 'Roll without it')));
  });
  return cards.length ? $('div', { class: 'card', 'data-pending': '', 'data-inspired': '', 'data-split': '' }, $('h2', {}, 'Bardic Inspiration'), ...cards) : null;
}
