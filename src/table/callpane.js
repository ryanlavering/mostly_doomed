/* MD-253, step 3: the sheet where somebody who knows the spell picks the shape of their familiar. */
import { rulesetOfTable } from '../rulesets/table.js';
import { resting, spiritOf } from './pets.js';
import { callWhy, callSpirit } from './petrun.js';
import { BEASTS } from '../map/beasts.js';
import { coinWords } from '../map/traders.js';
import { homeSheets } from './sheets.js';
import { capFirst } from './feats.js';

export function callSheet({ t, g, $, key }) {
  const why = key ? callWhy(g, key) : null, p = (s, a = {}) => $('p', a, s), F = rulesetOfTable(g).familiar, old = key && spiritOf(g, key); if (why === null) return [p('Nobody of yours can call a familiar now.')];
  return [p(`A spirit in the shape of an animal. It helps against one foe every round and looks for hidden doors with you. It never attacks, and when a foe hits it, it is gone until you call it again.${old ? ` ${old.name} will come back, in any shape you like.` : ''}`, { class: 'muted' }),
    p(`It costs ${coinWords(F.COST)}, and ${resting(g, key) ? 'you can do it while you rest' : 'takes over an hour'}.${why ? ' ' + why : ''}`),
    ...Object.entries(F.FORMS).map(([b, f]) => { const nm = capFirst(BEASTS[b].name); return $('div', { class: 'trow', 'data-form': b }, $('div', { class: 'tnm' }, nm, f.slips ? $('small', {}, 'Flies off before a foe can strike at it') : null), $('button', Object.assign({ type: 'button', 'aria-label': `Call ${BEASTS[b].name}`, onclick: () => { if (callSpirit(t, key, b) === '') homeSheets(); t.emit('state'); } }, why ? { disabled: '', title: why } : { class: 'primary' }), 'Call')); })];
}
