// "My characters" on play.html (PD-476): New and Random, then a card per character (charcard.js); the fallen come last.
import { el, button, iconed } from './icons.js';
import { rulesetOf } from '../rulesets/index.js';
import { isGone } from '../table/dead.js';
import { charCard } from './charcard.js';

/** `ctx`: {root, chars, packRef, open(id), add(), random(), system (a select, when there are several rules), sub(text)} */
export function drawList({ root, chars, packRef, open, add, random, system, sub }) {
  const t = window.__pdTable, g = t && t.active && t.view().ready ? t.view().game : null;
  const gone = c => rulesetOf(c).dead(c) || (!!g && isGone(g, 'c:' + c.id));
  const seated = c => !!g && Object.values(g.cards).some(x => !x.away && x.card.cid === c.id);
  const fight = !!(g && g.enc && g.enc.phase === 'combat' && !g.enc.defeat);
  const fallen = chars.filter(gone).length, size = chars.length - fallen > 4 ? 'small' : 'full';   // a long list is one line and a bar each
  sub(fallen ? `${chars.length - fallen} living, ${fallen} fallen` : `${chars.length} living`);
  const top = el('div', 'lnew'), neu = iconed(button('gold', 'New', add), 'plus', 20), rnd = iconed(button('', 'Random', () => { rnd.disabled = true; random(); }), 'die', 20);
  top.append(neu, rnd);
  const card = c => {
    const n = charCard(c, { size, packRef, open: () => open(c.id), tags: !gone(c) && seated(c) ? [fight ? 'In a fight' : 'In the party'] : [] });
    n.classList.add('ch-card'); n.dataset.id = c.id; n.dataset.key = 'char:' + c.id;
    return n;
  };
  const list = el('div', 'lrows'); list.append(...[...chars.filter(c => !gone(c)), ...chars.filter(gone)].map(card));
  if (!chars.length) list.append(el('p', 'ch-empty', 'No characters yet. Make one, or roll a random one.'));
  if (system) { system.classList.add('lsys'); }
  root.replaceChildren(top, ...(system ? [system] : []), list);
}
