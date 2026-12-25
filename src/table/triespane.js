/* PD-413, step 2: the cards for "Other". The DM rules with one tap (a check, yes, no) and says what it costs; the player rolls and reads the answer. Rules: src/table/tries.js. */
import { folds } from './folds.js';
import { OPEN, SKILLS, TRY_MAX, capital } from './tries.js';
import { ownCheck } from './exam.js';
import { handCheck } from './inspire.js';
import { openSheet } from './sheets.js';
import { inHand } from './hand.js';

const pick = ($, label, keep, list, cur) => $('select', { 'aria-label': label, 'data-keep': keep }, ...list.map(([v, n]) => $('option', Object.assign({ value: v }, v === cur ? { selected: '' } : {}), n)));
let askOpen = false;
const ticked = new Set();   // the DM's tick survives the redraw of the drawer
/** The box in the palette (or anywhere): says it to the DM. `cur` is this character's open idea, if any. */
export function tryBox({ t, g, key, $ }) {
  const cur = (g.tries || []).find(x => x.key === key && OPEN.includes(x.st)); if (cur) return $('small', { class: 'muted' }, `Waiting on: ${cur.text}`);
  const inp = $('input', { type: 'text', 'aria-label': 'Something else', 'data-keep': 'try:' + key, maxlength: TRY_MAX, placeholder: 'Swing from the chandelier…' }), go = () => { const text = inp.value.trim(); if (!text) { inp.focus(); return; } inp.value = ''; t.submit('g/try', { key, text }); };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  return $('div', { class: 'trybox' }, inp, $('button', { class: 'small', onclick: go }, 'Tell the DM'));
}
/** The DM asks somebody for a check in free movement: who, the skill, the DC, what for. */
export function askCheck({ t, g, $ }) {
  const who = Object.keys(g.pos).filter(k => k[0] === 'c' && !(g.dying && g.dying[k]) && !(g.tries || []).some(x => x.key === k && OPEN.includes(x.st))); if (!who.length) return null;
  const name = k => ((Object.values(g.cards).find(c => 'c:' + c.card.cid === k) || {}).card || {}).name || '?';
  const w = pick($, 'Who rolls', 'askwho', who.map(k => [k, name(k)]), who[0]), skill = pick($, 'Skill to ask for', 'askskill', SKILLS.map(s => [s, capital(s)]), 'perception'), dc = pick($, 'DC of the check', 'askdc', [5, 10, 15, 20, 25, 30].map(v => [String(v), 'DC ' + v]), '15');
  const what = $('input', { type: 'text', 'aria-label': 'What the check is for', 'data-keep': 'askwhat', maxlength: TRY_MAX, placeholder: 'What for? (listen at the door…)' });
  return $('details', Object.assign({ 'data-askcheck': '', ...folds(v => { askOpen = v; }) }, askOpen ? { open: '' } : {}), $('summary', {}, 'Ask for a check'), $('div', { class: 'row' }, w, dc), $('div', { class: 'row' }, skill), what, $('button', { class: 'small', onclick: () => { const text = what.value.trim() || `${capital(skill.value)} check`; what.value = ''; askOpen = false; t.submit('g/try', { key: w.value, text, check: { skill: skill.value, dc: +dc.value } }); } }, 'Ask'));
}
export function renderTries({ table: t, g, me, isDM, pd, $ }) {
  const mine = k => inHand(g, me, k), rows = [];
  const edgeBox = x => { if (!(g.enc && g.enc.phase === 'combat')) return null; const box = $('input', Object.assign({ type: 'checkbox', 'aria-label': 'Advantage on their next attack', onchange: () => { ticked[box.checked ? 'add' : 'delete'](x.id); } }, ticked.has(x.id) ? { checked: '' } : {})); return { box, row: $('label', { class: 'muted' }, box, ' Advantage on their next attack') }; };
  for (const x of g.tries || []) {
    const roll = l => $('button', { class: 'small primary', onclick: () => ownCheck(t, pd && pd.bag, x.key, x.skill, capital(x.skill), r => handCheck(t, { op: 'g/tryroll', base: { id: x.id }, key: x.key, r, label: `the ${capital(x.skill)} check` })) }, l), close = l => $('button', { class: 'small', onclick: () => t.submit('g/tryclose', { id: x.id }) }, l);
    const make = (text, ...kids) => $('div', { class: 'tryrow', 'data-try': x.st, 'data-pending': '', 'data-qk': 'try:' + x.id }, $('div', { class: 'nm' }, text), ...kids), row = (text, ...kids) => { const r = make(text, ...kids); rows.push(r); return r; };   // PD-463: each row is one question
    if (isDM && x.st === 'ask') {
      const inTurn = g.enc && g.enc.phase === 'combat' && g.enc.order[g.enc.turn] === x.key, u = (inTurn && g.enc.acts[x.key]) || {};
      const cost = inTurn ? pick($, 'What it costs', 'trycost:' + x.id, [['action', u.action ? 'Action (used)' : 'Uses the action'], ['bonus', u.bonus ? 'Bonus action (used)' : 'Uses the bonus action'], ['none', 'Costs nothing']], u.action ? 'none' : 'action') : null, note = $('input', { type: 'text', 'aria-label': 'What happens', 'data-keep': 'trynote:' + x.id, maxlength: 120, placeholder: 'What happens (optional)' });
      const skill = pick($, 'Skill to roll', 'tryskill:' + x.id, SKILLS.map(s => [s, capital(s)]), 'athletics'), dc = pick($, 'DC', 'trydc:' + x.id, [[5, 'DC 5 very easy'], [10, 'DC 10 easy'], [15, 'DC 15 medium'], [20, 'DC 20 hard'], [25, 'DC 25 very hard'], [30, 'DC 30 nearly impossible']].map(([v, n]) => [String(v), n]), '15');
      const edge = edgeBox(x);
      const send = (act, o = {}) => t.submit('g/tryres', { id: x.id, act, cost: cost ? cost.value : 'none', note: note.value.trim(), ...(edge && edge.box.checked && act === 'yes' ? { edge: true } : {}), ...o });
      /* PD-463: the question has three answers; the whole form is its sheet */
      const quick = act => t.submit('g/tryres', { id: x.id, act, cost: inTurn && !u.action ? 'action' : 'none', note: '' });
      const short = row(`${x.name}: ${x.text}`, $('div', { class: 'row' }, $('button', { class: 'small primary', onclick: () => openSheet('q', 'try:' + x.id) }, 'Ask a check…'), $('button', { class: 'small', onclick: () => quick('yes') }, 'Allow it'), $('button', { class: 'small', onclick: () => quick('no') }, 'Not possible')));
      short.qFull = make(`${x.name}: ${x.text}`, cost, $('div', { class: 'row' }, skill, dc, $('button', { class: 'small primary', onclick: () => send('check', { skill: skill.value, dc: +dc.value }) }, 'Ask for a check')), note, edge && edge.row, $('div', { class: 'row' }, $('button', { class: 'small', onclick: () => send('yes') }, 'Allow it'), $('button', { class: 'small', onclick: () => send('no') }, 'Not possible')));
    } else if (isDM && (x.st === 'pass' || x.st === 'fail')) {
      const note = $('input', { type: 'text', 'aria-label': 'What happens', 'data-keep': 'trytell:' + x.id, maxlength: 120, placeholder: 'What happens?' }), edge = edgeBox(x);
      row(`${x.name}: ${x.text}. ${capital(x.skill)} ${x.total} against DC ${x.dc}: ${x.st === 'pass' ? 'a success' : 'a failure'}.`, note, edge && edge.row, $('button', { class: 'small primary', onclick: () => t.submit('g/tryres', { id: x.id, act: 'tell', note: note.value.trim(), ...(edge && edge.box.checked ? { edge: true } : {}) }) }, 'Tell everyone'));
    } else if (x.st === 'roll' && (isDM || mine(x.key))) { const r = row(isDM && !mine(x.key) ? `Waiting for ${x.name} to roll ${capital(x.skill)} (DC ${x.dc}).` : `${x.text}: the DM asks for ${capital(x.skill)}.`, roll(isDM && !mine(x.key) ? 'Roll for them' : `Roll ${capital(x.skill)}`), isDM ? $('button', { class: 'small', onclick: () => t.submit('g/tryres', { id: x.id, act: 'back' }) }, 'Change the check') : null); if (!mine(x.key)) r.dataset.nonstop = ''; }
    else if (!isDM && mine(x.key)) {
      if (x.st === 'ask') row(`You told the DM: ${x.text}`, close('Take it back')).dataset.status = '';
      else if (x.st === 'pass' || x.st === 'fail') row(`You rolled ${x.total}: ${x.st === 'pass' ? 'a success' : 'a failure'}. The DM says what happens.`);
      else row(x.st === 'no' ? `The DM says no.${x.note ? ' ' + x.note : ''}` : x.st === 'yes' ? `The DM allows it.${x.note ? ' ' + x.note : ''}` : x.note || 'Done.', close('OK')).dataset.nonstop = '';
    }
  }
  return rows.length ? $('div', { class: 'card', 'data-tries': '', 'data-split': '' }, $('h2', {}, isDM ? ((g.tries || []).every(x => x.st === 'roll' || x.a === me) ? 'Checks' : 'A player tries something') : 'What you are trying'), ...rows) : null;
}
