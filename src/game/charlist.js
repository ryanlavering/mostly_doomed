// "My characters" on play.html (PD-476): New and Random, then a row per character with its class in the character's colour; the fallen come last.
import { el, button, icon, iconed, classGlyph } from './icons.js';
import { levelOf, levelUpReady, deathOf } from '../characters.js';
import { hexOf } from '../table/party.js';
import { deadTag, isGone } from '../table/dead.js';

/** `ctx`: {root, chars, open(id), add(), random(), system (a select, when there are several rules), sub(text)} */
export function drawList({ root, chars, open, add, random, system, sub }) {
  const t = window.__pdTable, g = t && t.active && t.view().ready ? t.view().game : null;
  const gone = c => deathOf(c).dead || (!!g && isGone(g, 'c:' + c.id));
  const seat = c => g && Object.values(g.cards).find(x => !x.away && x.card.cid === c.id);
  const fight = !!(g && g.enc && g.enc.phase === 'combat' && !g.enc.defeat);
  const fallen = chars.filter(gone).length;
  sub(fallen ? `${chars.length - fallen} living, ${fallen} fallen` : `${chars.length} living`);
  const top = el('div', 'lnew'), neu = iconed(button('gold', 'New', add), 'plus', 20), rnd = iconed(button('', 'Random', () => { rnd.disabled = true; random(); }), 'die', 20);
  top.append(neu, rnd);
  const row = c => {
    const dead = gone(c), s = seat(c), name = c.name + (dead ? deadTag(g, 'c:' + c.id, true) : ''), cur = dead ? 0 : c.hp ? c.hp.cur ?? c.hp.max : null;
    const b = button('ch-card' + (dead ? ' fallen' : ''), null, () => open(c.id)); b.dataset.id = c.id; b.dataset.key = 'char:' + c.id;
    const dot = el('span', 'cdot'); dot.innerHTML = icon(classGlyph(c.class, dead), 24); if (!dead) dot.style.background = (s && s.token && s.token.color) || hexOf(c.name);
    const who = el('span', 'cwho'); who.append(el('b', '', name), el('small', '', [c.species, c.class, levelOf(c)].filter(Boolean).join(' ')));
    const end = el('span', 'end', c.hp ? `${cur}/${c.hp.max}` : ''); end.append(el('small', '', dead ? '' : fight && s ? 'in a fight' : levelUpReady(c) ? 'level up' : ''));
    b.append(dot, who, end);
    return b;
  };
  const list = el('div', 'lrows'); list.append(...[...chars.filter(c => !gone(c)), ...chars.filter(gone)].map(row));
  if (!chars.length) list.append(el('p', 'ch-empty', 'No characters yet. Make one, or roll a random one.'));
  const bag = el('p', 'bagline'); bag.append(el('span', '', 'One bag for both games: these characters are in Pretty Dice too.')); iconed(bag, 'bag', 26);
  if (system) { system.classList.add('lsys'); }
  root.replaceChildren(top, ...(system ? [system] : []), list, bag);
}
