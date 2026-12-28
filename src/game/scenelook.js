// "Roll the scene" as play.html draws it (PD-476): the map that Begin will build on top, the name, a row per table, the party, Roll all and Begin at the foot. The controls are the pane's own, moved.
import { el, button, iconed, classGlyph } from './icons.js';
import { mapPicture } from './mapart.js';
import { sceneRolls } from '../table/scenepane.js';
import { sceneMap } from '../map/scenemap.js';
import { sceneLabel, rolled } from '../map/scenetables.js';
import { decode } from '../map/grid.js';
import { mulberry32 } from '../rand.js';
import { homeSheets } from '../table/sheets.js';
import { isGone } from '../table/dead.js';
import { fillParty, PARTY_SIZE } from '../table/party.js';

export const rng = rolls => rolls.seed ? mulberry32(rolls.seed) : Math.random;
let drawn = { key: '', html: '' };
export function picture(rolls) {
  const key = rolled(rolls) && rolls.seed ? JSON.stringify(rolls) : '';
  if (key !== drawn.key || !drawn.html) drawn = { key, html: mapPicture(key ? decode(sceneMap(rolls, rng(rolls)).enc) : null) };
  return drawn.html;
}
function member(c, editParty, gone) {   // gone: dead, and not coming along (MD-51)
  const hp = gone && c.card.hp ? { ...c.card.hp, cur: 0 } : c.card.hp, pct = hp && hp.max ? Math.max(0, Math.min(100, 100 * hp.cur / hp.max)) : 0;
  const b = button('smem', null, editParty), name = el('b'); name.append(el('span', '', String(c.card.name || '?').split(' ')[0]));
  if (gone) { iconed(name, 'skull', 17); b.dataset.gone = ''; b.style.opacity = '.6'; } else iconed(name, classGlyph(c.card.cls), 17);
  const bar = el('i', 'bar'), fill = el('i'); fill.style.width = pct + '%'; if (pct <= 50) fill.className = pct <= 25 ? 'low' : 'half'; bar.append(fill);
  b.append(name, bar, el('small', '', gone ? 'dead' : hp ? `${hp.cur}/${hp.max}` : ''));
  return b;
}
export function card(node, { t, g, editParty }) {
  if (!node.matches('[data-key="sceneroll"]')) return node;
  const rolls = sceneRolls(t), art = el('div', 'sart'); art.innerHTML = picture(rolls);
  const title = el('h1', 'gothic', rolled(rolls) ? sceneLabel(rolls) : node.querySelector('h2').textContent);
  const rows = [...node.querySelectorAll(':scope > .scenerow')], box = el('div', 'sbox'); box.append(...rows, ...node.querySelectorAll(':scope > .dialrow'));   // the danger slider sits under the rows; it has no die
  for (const r of rows) {
    for (const o of r.querySelectorAll('option')) if (o.value) o.textContent = o.textContent.replace(/^\d+ · /, '');
    const die = r.querySelector('button'); if (!die) continue; die.textContent = ''; iconed(die, 'die', 22);
  }
  const party = Object.values(g.cards).filter(c => !c.away), crew = el('div', 'sparty'); crew.append(...party.map(c => member(c, editParty, isGone(g, 'c:' + c.card.cid))));
  const picks = el('div', 'spicks');
  if (party.filter(c => !isGone(g, 'c:' + c.card.cid)).length < PARTY_SIZE) { const f = button('', `Fill the party to ${PARTY_SIZE}`, () => { f.disabled = true; fillParty(t).catch(e => console.warn('fill party', e)); }); f.dataset.fill = ''; picks.append(f); }
  const edit = button('', party.length ? 'Edit party' : 'Choose party', editParty); edit.dataset.editparty = '';
  picks.append(edit, button('', 'Open the table', homeSheets));
  const foot = el('div', 'sfoot'), all = node.querySelector('[data-rollall]'), begin = node.querySelector('[data-begin]');
  iconed(all, 'die', 20); begin.classList.remove('primary'); begin.classList.add('gold'); foot.append(all, begin);
  const words = node.querySelector('.scenewords'), rest = [...node.children].filter(n => n.tagName !== 'H2' && n !== words);
  node.replaceChildren(art, title, box, words, crew, picks, ...rest, foot);
  return node;
}
