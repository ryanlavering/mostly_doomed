/* MD-185: a DM who plays the monsters by hand is asked, as somebody's turn ends, whether a legendary monster acts now (offturn.js says what it can do). The bots wait for the answer (botrun.js tickBots keeps the question in state.legAsk); a person's turn does not. */
import { legendChoices } from './offturn.js';
import { layLegend } from './castrun.js';
import { foesOf } from './bots.js';
import { meOf, playTurn } from './botrun.js';
import { nameOf } from './now.js';
import { kindOf } from './spells.js';

/** The cards, one for each monster that can act. `state`: the one tickBots keeps; `opts`: as for an opportunity attack ({own, say}). */
export function legendCards({ t, g, pd, state, $, opts }) {
  const ask = state && state.legAsk; if (!ask) return [];
  const done = () => { state.legAsk = null; t.emit('state'); };
  /** Spent first, so a second tap does nothing. */
  const act = (key, c, target) => { if (!t.submit('g/legend', { key, cost: c.cost, ...(c.area ? { name: c.area.name } : {}) })) return; state.legAsk = null; if (c.area) layLegend(t, { key, area: c.area, on: target ? [target] : c.on }); else playTurn(t, t.view().game, key, pd, { ...opts, steps: [{ t: 'attack', target, attack: c.at.key, at: c.at }], reaction: true, legend: true }); t.emit('state'); };
  return legendChoices(g, ask.ended, m => meOf(g, m, pd).attacks, foesOf, m => kindOf(pd, m)).map(({ key, left, list }) => $('div', { class: 'card', 'data-pending': '', 'data-legend': key, 'data-qk': 'legend:' + key }, $('h2', {}, `${nameOf(g, key)}: legendary action?`), $('p', { class: 'muted' }, `${nameOf(g, ask.ended)}'s turn is over. ${left} left until its own turn.`),
    ...list.map(c => { const name = c.area ? c.area.name : String(c.at.label).replace(/\s*\(.*\)$/, ''), one = !c.area || c.area.picks === 1, cost = c.cost > 1 ? ` (${c.cost})` : '';
      return $('div', { class: 'row' }, ...(one ? [$('span', { class: 'who' }, name + cost), ...c.on.slice(0, 4).map(k => $('button', { class: 'small', 'aria-label': `${name} on ${nameOf(g, k)}`, onclick: () => act(key, c, k) }, nameOf(g, k)))] : [$('button', { class: 'small', onclick: () => act(key, c) }, name + cost), $('span', { class: 'muted' }, c.on.map(k => nameOf(g, k)).join(', '))])); }),
    $('div', { class: 'row' }, $('button', { class: 'small', onclick: done }, 'Not now'))));
}
