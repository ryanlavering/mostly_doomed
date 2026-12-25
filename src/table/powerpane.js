/* MD-28: the form a class feature opens when it asks for whom (Bardic Inspiration, Lay on Hands). Rules: src/table/powers.js. */
import { powerTargets } from './powers.js';
import { doPower, playTurn } from './botrun.js';
import { missing, healFirst } from './spellpane.js';
import { undoPoint } from './undo.js';
import { askFirst } from './allowpane.js';
import { nameOf } from './now.js';

export const needsWhom = p => ['die', 'touch', 'shape'].includes(p.kind);   // whom, or (MD-52) what to become
/** Use it, by hand: the DM's leave first where the table asks for it. */
export function usePower({ t, key, p, on, n, pd, isDM, note = () => {}, say = () => {} }) {
  const g = t.view().game;
  askFirst(t, { type: 'aid', key, text: `${nameOf(g, key)}: ${p.name}${on && on !== key ? (p.kind === 'shape' ? `, ${on}` : ` for ${nameOf(g, on)}`) : ''}` }, () => { undoPoint(t, 'power', p.name, key); if (p.kind === 'flurry') { playTurn(t, t.view().game, key, pd, { say: x => say(x), steps: [{ t: 'flurry' }] }); return; } const why = doPower(t, t.view().game, key, p, { on, n, pd, isDM, say }); if (why) note(why, true); t.emit('state'); });
}
/** `mem` is the strip's memory: {power: {id, on, n}}; `done` closes the palette. */
export function powerForm({ t, g, key, p, mem, pd, $, note, done, isDM, say }) {
  if (p.kind === 'shape') return shapeForm({ t, key, p, mem, pd, $, note, done, isDM, say });
  const list = powerTargets(g, key, p), pick = mem.power, touch = p.kind === 'touch', on = list.some(x => x.k === pick.on) ? pick.on : touch ? healFirst(g, list) : (list[0] || {}).k;
  const lost = k => missing(g, k), most = on ? Math.min(p.left, lost(on)) : 0, n = Math.max(1, Math.min(p.left, Number.isInteger(pick.n) ? pick.n : most || 1));
  const hold = { onpointerdown: ev => { ev.target.dataset.hold = Date.now(); }, onblur: ev => { delete ev.target.dataset.hold; } }, set = o => { mem.power = { ...pick, on, ...o }; t.emit('state'); };
  return $('div', { class: 'palgroup', 'data-group': 'power' }, $('b', {}, p.name), $('p', { class: 'muted', style: 'margin:2px 0 6px' }, `${p.hint}. ${p.left} of ${p.max}${p.unit ? ' ' + p.unit : ''} left.`),
    $('div', { class: 'arow' }, $('span', {}, 'On'), $('select', { 'aria-label': `${p.name} on`, ...hold, onchange: ev => { delete ev.target.dataset.hold; set({ on: ev.target.value, n: undefined }); } },
      ...list.map(x => $('option', Object.assign({ value: x.k }, x.k === on ? { selected: '' } : {}), x.k === key ? `yourself${touch && !lost(x.k) ? ', at full HP' : ''}` : `${nameOf(g, x.k)}${(g.dying || {})[x.k] ? ' (down)' : ''}, ${x.d} ft${touch && !lost(x.k) ? ', at full HP' : ''}`)))),
    touch ? $('div', { class: 'arow' }, $('span', {}, 'HP to give'), $('button', Object.assign({ class: 'small', 'aria-label': 'Less', onclick: () => set({ n: n - 1 }) }, n <= 1 ? { disabled: '' } : {}), '−'), $('b', { 'data-amount': '' }, String(n)), $('button', Object.assign({ class: 'small', 'aria-label': 'More', onclick: () => set({ n: n + 1 }) }, n >= p.left ? { disabled: '' } : {}), '+')) : null,
    $('div', { class: 'row' }, $('button', { class: 'small primary', onclick: () => { usePower({ t, key, p, on, n: touch ? n : 1, pd, isDM, note, say }); done(); } }, touch ? `Heal ${n} HP` : `Give the d${p.die}`), $('button', { class: 'small', onclick: done }, 'Cancel')));
}
/* MD-52: which beast: its numbers under the choice */
function shapeForm({ t, key, p, mem, pd, $, note, done, isDM, say }) {
  const list = pd.formsOf(key.slice(2)), f = list.find(x => x.name === mem.power.on) || list[0];
  const hold = { onpointerdown: ev => { ev.target.dataset.hold = Date.now(); }, onblur: ev => { delete ev.target.dataset.hold; } };
  return $('div', { class: 'palgroup', 'data-group': 'power' }, $('b', {}, p.name), $('p', { class: 'muted', style: 'margin:2px 0 6px' }, `${p.hint}. ${p.left} of ${p.max} left.`),
    f ? $('div', { class: 'arow' }, $('span', {}, 'Become'), $('select', { 'aria-label': 'Beast', ...hold, onchange: ev => { delete ev.target.dataset.hold; mem.power = { ...mem.power, on: ev.target.value }; t.emit('state'); } }, ...list.map(x => $('option', Object.assign({ value: x.name }, x === f ? { selected: '' } : {}), x.name)))) : $('p', {}, 'No beast you can take.'),
    f ? $('p', { 'data-beast': '' }, `${f.hp} HP · Armour ${f.ac} · Speed ${f.speed} ft · ${f.atk.map(a => `${a.name} +${a.toHit}, ${a.damage}`).join(' · ')}`) : null,
    $('div', { class: 'row' }, f ? $('button', { class: 'small primary', onclick: () => { usePower({ t, key, p, on: f.name, pd, isDM, note, say }); done(); } }, `Take the shape`) : null, $('button', { class: 'small', onclick: done }, 'Cancel')));
}
