/* MD-35: the DM's list on screen. In Manual the line that is due stands where questions stand, with Apply, Enter and "3 more to do"; the sheet has the whole list. In the other modes the sheet is read only. */
import { isOpen } from './chain.js';
import { linesOf, applyLine, applyAll, applyingAll, stopAll, couldNot } from './chainrun.js';
import { manual } from './decide.js';
import { openSheet } from './sheets.js';

const mem = { enter: '', why: '' };
/** May Apply be pressed? A save of a character on another device cannot be rolled here. */
const canApply = l => isOpen(l) && !(l.needs === 'roll' && l.local === false);
const takesNumber = l => isOpen(l) && (l.needs === 'roll' || l.kind === 'xp');
const words = l => `${l.who ? l.who + ': ' : ''}${l.does}`;
const waitingFor = lines => [...new Set(lines.filter(l => l.state === 'waiting' && l.who).map(l => l.who))].join(', ');
const btn = ($, label, onclick, attrs = {}) => $('button', Object.assign({ type: 'button', class: 'small', onclick }, attrs), label);

function enterRow(t, $, l, redraw) {
  const xp = l.kind === 'xp', inp = $('input', { type: 'number', inputmode: 'numeric', min: xp ? '0' : '-10', max: xp ? '99999' : '99', 'aria-label': xp ? 'XP for the fight' : `The total ${l.who} rolled`, placeholder: xp ? 'XP' : 'Total', 'data-keep': 'chain:' + l.id });
  const go = () => { const n = Number(inp.value); if (inp.value === '' || !Number.isInteger(n)) { inp.focus(); return; } inp.value = ''; mem.enter = ''; applyLine(t, l.id, n); };
  inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') go(); });
  return $('div', { class: 'row chainenter' }, inp, btn($, 'OK', go, { class: 'small primary' }), btn($, 'Back', () => { mem.enter = ''; redraw(); }));
}
/** "3 more to do": the way to the whole list, or null when there is nothing else in it. */
export function moreButton(t, $) {
  if (!manual(t)) return null;
  const n = linesOf(t).filter(isOpen).length - 1;
  return n > 0 ? btn($, `${n} more to do`, () => openSheet('chain'), { 'data-chainmore': '' }) : null;
}
/** The card for the one place for questions. A held result has its own (allowpane.js). */
export function renderChain({ table: t, g, $ }) {
  if (!manual(t) || (g.res || []).some(r => r.st !== 'sent')) return [];
  const lines = linesOf(t), l = lines.find(x => x.state === 'due') || lines.find(x => x.state === 'waiting'); if (!l) return [];
  const redraw = () => t.emit('state'), running = applyingAll(t), wait = l.state === 'waiting';
  const more = moreButton(t, $) || btn($, 'The list', () => openSheet('chain'), { 'data-chainmore': '' });
  return [$('div', { class: 'card', 'data-chain': l.id, 'data-qk': 'chain', ...(wait && l.local === false ? { 'data-status': '' } : { 'data-pending': '' }) },
    $('p', { class: 'qline' }, `${words(l)}${wait ? '. Asked, waiting.' : ''}${couldNot(l.id) ? ' Could not roll: enter the number.' : ''}`),
    mem.enter === l.id ? enterRow(t, $, l, redraw) : $('div', { class: 'row' },
      canApply(l) ? btn($, 'Apply', () => applyLine(t, l.id), { class: 'small primary' }) : null,
      takesNumber(l) ? btn($, 'Enter', () => { mem.enter = l.id; redraw(); }) : null,
      running ? btn($, 'Stop', () => stopAll(t)) : null, more))];
}

const MARK = { done: ['✓', 'done'], due: ['●', 'now'], waiting: ['●', 'waiting'], would: ['○', 'would follow'] };
/** The whole list. */
export function chainSheet({ t, g, $ }) {
  const lines = linesOf(t), by = manual(t), redraw = () => t.emit('state');
  if (!lines.length) return [$('p', { class: 'muted' }, 'Nothing is waiting to happen. Lines appear here when something does.')];
  const depth = l => { let n = 0, x = l; while (x && x.from && n < 4) { x = lines.find(y => y.id === x.from); n++; } return n; };
  const who = waitingFor(lines), open = lines.some(isOpen);
  const row = l => {
    const [mark, say] = MARK[l.state], why = mem.why === l.id;
    const result = l.result || (l.state === 'waiting' ? 'asked, waiting' : l.state === 'done' ? 'applied' : '');
    return $('li', { class: 'chainline ' + l.state, 'data-line': l.id, 'data-state': l.state, style: `--d:${depth(l)}` },
      $('button', { type: 'button', class: 'chaintext', 'aria-expanded': String(why), title: 'Why?', onclick: () => { mem.why = why ? '' : l.id; redraw(); } }, $('span', { class: 'mk', role: 'img', 'aria-label': say }, mark), $('span', {}, words(l), result ? $('small', {}, ' ' + result) : null)),
      !by || l.state === 'done' ? null : mem.enter === l.id ? enterRow(t, $, l, redraw) : $('div', { class: 'row' },
        takesNumber(l) ? btn($, 'Enter', () => { mem.enter = l.id; redraw(); }) : null,
        btn($, 'Apply', () => applyLine(t, l.id), { class: isOpen(l) ? 'small primary' : 'small', ...(canApply(l) ? {} : { disabled: '' }) })),
      why ? $('p', { class: 'chainwhy' }, l.why) : null,
      couldNot(l.id) ? $('p', { class: 'chainwhy' }, 'Could not roll here: enter the number.') : null);
  };
  return [
    by && open ? $('div', { class: 'row chainhead' }, applyingAll(t) ? btn($, 'Stop', () => stopAll(t)) : btn($, 'Apply all', () => applyAll(t), { class: 'small primary' }), who ? $('span', { role: 'status' }, `Waiting for ${who}.`) : null) : null,
    by ? null : $('p', { class: 'muted' }, 'The game does these by itself. To do them yourself, choose Manual under “DM decisions”.'),
    $('ul', { class: 'chain' }, ...lines.map(row)),
    $('p', { class: 'muted' }, 'Tap a line to see why.')];
}
export const CHAIN_CSS = `
#tabledrawer ul.chain{list-style:none;margin:0;padding:0}
#tabledrawer .chainline{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:2px 0 2px calc(var(--d,0) * 14px);border-bottom:1px solid var(--gt-line)}
#tabledrawer .home .chainline>.chaintext{flex:1 1 170px;min-width:0;display:flex;gap:6px;align-items:baseline;text-align:left;min-height:44px;padding:4px 2px;background:none;border:0;color:inherit;font-size:15px}
#tabledrawer .chainline .mk{flex:none;width:1em}#tabledrawer .chainline small{font-size:14px;color:var(--gt-mut)}#tabledrawer .chainline.would{color:var(--gt-mut)}
#tabledrawer .chainline>.row{flex:0 0 auto;margin:0 0 0 auto;gap:4px}#tabledrawer .home .chainline button.small,#tabledrawer .home .chainhead button{min-height:44px;min-width:56px;font-size:15px}
#tabledrawer .chainwhy{flex:1 1 100%;margin:0 0 4px;font-size:14px}#tabledrawer .chainenter input{width:5.5em;min-height:44px;font-size:16px}
#tabledrawer .chainhead{align-items:center;gap:8px}`;
