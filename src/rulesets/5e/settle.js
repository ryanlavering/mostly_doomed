/* What a bot decides for its own sheet, where the class leaves a choice (rules.js choicesDue): the subclass, a fighting style that suits what it carries, Expertise in what the class lives by, the spells there is room for.
   settle(c) -> {patch, words} for charOps.edit, or null when nothing is open. A person's own character is never settled for them. */
import { choicesDue, subclassesFor } from '../../rules.js';
import { TRAITS, traitFits } from '../../traits.js';
import { moreSpells } from '../../startkit.js';
import { modOf, SHEETS } from '../../characters.js';

const LIVES_BY = { rogue: ['stealth', 'perception', 'sleight of hand', 'acrobatics'], bard: ['persuasion', 'performance', 'deception', 'perception'] };
function style(c) {
  const on = (c.items || []).filter(i => i.equipped), has = t => on.some(i => i.type === t);
  const want = has('ranged') ? 'archery' : has('twohand') ? 'gwf' : on.filter(i => i.type === 'melee').length > 1 ? 'twf' : has('melee') ? 'dueling' : 'defense';
  const fits = Object.keys(TRAITS).filter(id => /^style-/.test(id) && traitFits(TRAITS[id], c));
  return fits.includes('style-' + want) ? 'style-' + want : fits.includes('style-defense') ? 'style-defense' : fits[0];
}
export function settle(c) {
  const patch = {}, words = [];
  for (const due of choicesDue(c)) {
    if (due.id === 'subclass') { const s = subclassesFor(c.class)[0]; if (s) { patch.subclass = s.name; words.push(s.name); } }
    else if (due.id === 'fighting-style') { const id = style(c); if (id) { patch.traits = [...(c.traits || []), id]; words.push(TRAITS[id].name); } }
    else if (due.id === 'expertise') {
      const skills = { ...((c.proficient && c.proficient.skills) || {}) }, of = SHEETS['5e'].skills, first = LIVES_BY[String(c.class).toLowerCase()] || [], rank = s => first.includes(s) ? first.length - first.indexOf(s) : 0;
      const open = Object.keys(skills).filter(s => skills[s] === 1).sort((a, b) => rank(b) - rank(a) || modOf(c, of[b]) - modOf(c, of[a])).slice(0, due.n);
      if (open.length) { for (const s of open) skills[s] = 2; patch.proficient = { ...c.proficient, skills }; words.push(`Expertise in ${open.join(' and ')}`); }
    }
  }
  const learn = moreSpells({ ...c, ...patch }); if (learn.length) { patch.spells = [...(c.spells || []), ...learn]; words.push(learn.map(s => s.name).join(', ')); }   // MD-203
  return words.length ? { patch, words: words.join(', ') } : null;
}
