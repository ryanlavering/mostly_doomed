/* PD-362: the table vote card and the "Ask the table" form. Design: src/table/vote.js. A vote shows a count and decides nothing by itself. */
import { tally, mayVote, voteKey, votersOf, Q_MAX } from './vote.js';
import { entriesOf } from './owners.js';
import { handEntry } from './hand.js';

const ctxOf = view => ({ isActive: u => view.members.some(m => m.uid === u) });
const result = (y, n) => y === n ? (y ? `Tied, ${y} to ${n}` : 'No votes') : `${y > n ? 'Yes' : 'No'} wins, ${Math.max(y, n)} to ${Math.min(y, n)}`;

/** The open or closed question, for everybody. */
export function renderVote({ table: t, g, view, $ }) {
  const v = g.vote; if (!v) return null;
  const ctx = ctxOf(view), me = view.me, dm = (g.dm || view.host) === me, cid = entriesOf(g, me).length > 1 ? (handEntry(g, me) || { card: {} }).card.cid : undefined, key = voteKey(g, ctx, me, cid), mine = v.votes[key], may = !!key, tl = tally(g, ctx);
  const waiting = view.members.flatMap(m => votersOf(g, ctx, m.uid)).filter(k => !v.votes[k]).length, who = (view.members.find(m => m.uid === v.by) || {}).name || 'Former player';
  const pick = (val, label) => $('button', Object.assign({ class: 'small' + (mine === val ? ' primary' : ''), 'aria-pressed': mine === val ? 'true' : 'false', onclick: () => t.submit('g/vote', { id: v.id, v: val, ...(cid === undefined ? {} : { cid }) }) }, may ? {} : { disabled: '' }), label);
  return $('div', Object.assign({ class: 'card', 'data-key': 'vote', 'data-qk': 'vote:' + v.id, 'data-nonstop': '' }, v.open && may && !mine ? { 'data-pending': '' } : { 'data-after': '' }),
    $('div', { class: 'between' }, $('h2', {}, v.open ? 'Table vote' : 'Vote closed'), $('span', { class: 'badge' }, v.open ? 'open' : 'closed')),
    $('p', { class: 'qline', 'data-vote-q': '', style: 'margin:.3em 0;font-weight:600;white-space:normal;overflow-wrap:anywhere' }, v.q), $('div', { class: 'st asked' }, `Asked by ${who}`),
    $('div', { class: 'st', role: 'status', 'data-vote-tally': '' }, v.open ? `Yes ${tl.yes} · No ${tl.no} · ${waiting} waiting` : result(tl.yes, tl.no)),
    $('div', { class: 'row' }, ...(v.open && may ? [pick('yes', 'Yes'), pick('no', 'No')] : []),   // PD-463: one row of answers
      dm || me === v.by ? (v.open ? $('button', { class: 'small', onclick: () => t.submit('g/vclose', { id: v.id }) }, 'Close vote') : $('button', { class: 'small', onclick: () => t.submit('g/vclose', { id: v.id, dismiss: true }) }, 'Dismiss')) : null));
}

/** Anyone can ask, except while a question is open or when a bot plays their character. */
export function renderAsk({ table: t, g, view, $ }) {
  if ((g.vote && g.vote.open) || !mayVote(g, ctxOf(view), view.me)) return null;
  const inp = $('input', { type: 'text', 'aria-label': 'Question for the table', 'data-keep': 'asktable', placeholder: 'Yes or no question…', maxlength: Q_MAX });
  const go = () => { const q = inp.value.trim(); inp.value = ''; if (q) t.submit('g/ask', { q }); };
  inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') go(); });
  return $('div', { class: 'card', 'data-key': 'askvote' }, $('h2', {}, 'Ask the table'), inp, $('div', { class: 'row' }, $('button', { onclick: go }, 'Ask the table')));
}
