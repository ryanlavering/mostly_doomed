/* MD-251: the choice of a story map, on every screen (saga.js). Whoever has a character says so for it; in Full auto the bots settle it, and a tie goes to whoever watches, for ten seconds. */
import { choiceOf, countOf, askedOf, choiceTie, decideIt, tossIt } from './saga.js';
import { playsItself, decides } from './decide.js';
import { tieOn, tieLine, tieRow } from './tiebreak.js';

export function renderChoice({ t, g, me, isDM, $ }) {
  const c = choiceOf(g); if (!c) return null; const n = countOf(g), mine = askedOf(t, g, me), said = mine.length && c.votes[mine[0]], so = c.opts.filter(o => n.counts[o.id]).map(o => `${o.label} ${n.counts[o.id]}`).join(', '), all = isDM && !mine.length && (decides(t) || playsItself(t));
  const say = v => () => { if (all) decideIt(t, g, v); else for (const k of mine) t.submit('g/pick', { id: c.id, key: k, v }); }, tie = all && playsItself(t) && !n.open && n.best.length > 1 && tieOn();
  return $('div', { class: 'card', 'data-qk': 'saga:' + c.id, 'data-choice': c.id, ...(mine.length || isDM ? {} : { 'data-status': '' }) }, $('p', { class: 'qline' }, c.q), $('div', { class: 'st', role: 'status' }, tie ? `A tie: you decide. ${so}.` : so ? `So far: ${so}.` : 'The party talks it over.'),
    tie ? tieLine($, choiceTie(g, c), 'a coin decides.') : null,
    tie ? tieRow($, t, choiceTie(g, c), [...c.opts.map(o => [o.label, say(o.id)]), ['Toss a coin', () => tossIt(t, g), true]])
      : mine.length || all && !playsItself(t) ? $('div', { class: 'row' }, ...c.opts.map(o => $('button', { type: 'button', class: said === o.id ? 'primary' : '', 'data-pick': o.id, 'aria-pressed': String(said === o.id), onclick: say(o.id) }, o.label))) : null,
    isDM && !playsItself(t) && !all && n.open < Object.keys(c.votes).length + n.open ? $('div', { class: 'row' }, $('button', { type: 'button', class: 'small', title: 'Wait for nobody else', onclick: () => tossIt(t, g) }, 'Count now')) : null);
}
