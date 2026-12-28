// The second edition's Heal, as a cleric of levels 1 to 4 has it (docs/design/second-edition.md, step 6; numbers: Player Core, see NOTICE.md): the healing font, four a day, each of the highest rank they can cast.
// One action: a touch. Two: 30 ft, and 8 more for each rank. Three: everybody within 30 ft, foes too. The undead are hurt by it instead (a basic Fortitude save), without the 8.
import { modOf, levelOf } from '../../sheetmath.js';

const cleric = ch => /^cleric$/i.test(String((ch && ch.class) || '').trim()), FONT = 4;
const rankOf = ch => Math.ceil(Math.min(levelOf(ch), 4) / 2);
/** What the sheet counts: [{id, name, max, recharge, summary}] (src/resources.js). */
export const pools = ch => cleric(ch) ? [{ id: 'font', name: 'Heal', max: FONT, recharge: 'long', summary: `Healing font: Heal, rank ${rankOf(ch)}, this many times a day.` }] : [];
/** For the table (kind `mend`, src/table/mend.js). `have`: the pools as they stand. */
export const powers = (ch, have) => have.filter(p => p.id === 'font').map(p => { const r = rankOf(ch), d = `${r}d8`; return {
  id: p.id, kind: 'mend', name: p.name, time: 'action', left: p.left, max: p.max, unit: '',
  ways: [{ acts: 1, range: 5, dice: d }, { acts: 2, range: 30, dice: `${d}+${8 * r}` }, { acts: 3, range: 30, dice: d, all: true }],
  harms: 'undead', harm: d, type: 'vitality', save: 'con', dc: 10 + modOf(ch, 'wis') + levelOf(ch) + 2, hint: `1 action: touch, ${d}. 2: 30 ft, ${d}+${8 * r}. 3: all within 30 ft, foes too, ${d}`,
}; });
