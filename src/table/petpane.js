/* MD-298 (owner, 2027-01-02): the animals and familiars of the party to be seen and named: on the card of their hero, and all of them on a page of the menu. */
import { petsOf, petOf, spiritOf, petAbout, petReady, petName } from './pets.js';
import { BEASTS } from '../map/beasts.js';
import { picFor, drawPic } from '../map/tokenpic.js';
import { FOE_DISC } from '../map/emoji.js';
import { isMine } from './owners.js';

let naming = '';
const cap = s => s.charAt(0).toUpperCase() + s.slice(1), entry = (g, key) => Object.values(g.cards || {}).find(c => c.card && 'c:' + c.card.cid === key);
function face($, p) {
  const c = $('canvas', { width: '88', height: '88', 'aria-hidden': 'true', style: `flex:none;width:44px;height:44px;border-radius:50%;border:2px solid ${p.spirit ? '#9fd0ff' : '#e8e2d0'};background:${FOE_DISC}${p.away ? ';opacity:.45' : ''}` }), kind = BEASTS[p.beast].pic || p.beast;
  const draw = () => { const x = c.getContext('2d'); x.clearRect(0, 0, 88, 88); const em = picFor('m:' + kind, kind, '', '', draw); if (em) drawPic(x, em, 44, 44, 88); }; draw(); return c;
}
/** One of them: its picture, its name, what it does, and a way to give it another name for whoever plays its hero. */
function petRow(t, g, p, { me, isDM, $, whose = false }) {
  const c = entry(g, p.of), mine = !!c && (isDM || isMine(g, me, c)), kind = BEASTS[p.beast].name.replace(/^an? /, ''), ready = petReady(g, p), again = () => t.emit('state');
  const row = $('div', { 'data-pet': p.id, style: 'padding:8px 0;border-top:1px solid #ffffff1f' },
    $('div', { style: 'display:flex;gap:10px;align-items:center' }, face($, p),
      $('div', { style: 'flex:1;min-width:0;overflow-wrap:anywhere' }, $('b', {}, p.name || cap(kind)), ` · ${p.spirit ? 'familiar, ' : ''}${kind}${whose && c ? ` of ${c.card.name}` : ''}`),
      mine && naming !== p.id ? $('button', { class: 'small', style: 'min-height:44px', 'aria-label': `Rename ${petName(p)}`, onclick: () => { naming = p.id; again(); } }, 'Rename') : null),
    $('p', { class: 'muted', style: 'margin:4px 0 0' }, petAbout(p) + (ready ? ' ' + ready : '')));
  if (mine && naming === p.id) {
    const inp = $('input', { type: 'text', maxlength: '24', 'aria-label': 'New name', 'data-keep': 'petname', value: p.name || '', style: 'flex:1;min-width:0;min-height:44px;margin:0;font-size:16px' }), save = () => { const name = inp.value.trim(); naming = ''; if (!name || name === p.name || !t.submit('g/pet', { act: 'name', id: p.id, name })) again(); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') save(); }); row.append($('div', { class: 'row', style: 'flex-wrap:nowrap' }, inp, $('button', { class: 'small primary', style: 'min-height:44px', onclick: save }, 'Save'), $('button', { class: 'small', style: 'min-height:44px', onclick: () => { naming = ''; again(); } }, 'Cancel')));
  }
  return row;
}
/** For the card of `key`, or null when nobody goes with them. */
export function petRows(t, g, key, o) { const l = [petOf(g, key), spiritOf(g, key)].filter(Boolean); return l.length ? o.$('div', { 'data-pets': '' }, ...l.map(p => petRow(t, g, p, o))) : null; }
/** The page in the menu. */
export function petSheet(o) {
  const l = petsOf(o.g); return l.length ? [o.$('div', { class: 'card' }, ...l.map(p => petRow(o.t, o.g, p, { ...o, whose: true })))] : [o.$('p', { class: 'muted' }, 'Nobody has an animal yet. Win one over, buy one at a market, or call a familiar.')];
}
