// The second edition's spells for levels 1 to 4 (docs/design/second-edition.md, step 6; numbers: Player Core, see NOTICE.md): those answered with a basic save, those that roll to hit, Force Barrage, which never misses, Fear and Bless.
// Simpler than the book: everybody of a class has the same spells, and any of them goes out of any slot of its rank or higher.
import { modOf, levelOf } from '../../sheetmath.js';

const KEY = { wizard: 'int', cleric: 'wis' }, SAVE = { con: 'Fortitude', dex: 'Reflex', wis: 'Will' }, SLOTS = [[2], [3], [3, 2], [3, 3]];
const clsOf = ch => String((ch && ch.class) || '').trim().toLowerCase(), levelIn = ch => Math.max(1, Math.min(levelOf(ch), 4));
/** Slots for each rank, 1 to 9. */
export const slots = ch => { const own = KEY[clsOf(ch)] ? SLOTS[levelIn(ch) - 1] : []; return Array.from({ length: 9 }, (_, i) => own[i] || 0); };
/* n d sides of damage at its own rank (a cantrip: at rank 1), `up` dice more for each rank above it. `only`: the one kind of creature it hurts. `many`: how many creatures at most. */
const S = (cls, name, level, n, sides, type, save, range, more = {}) => ({ cls, name, level, n, sides, type, save, range, up: 1, ...more });
const LIST = [
  S('wizard', 'Electric Arc', 0, 2, 4, 'electricity', 'dex', 30, { many: 2 }),
  S('wizard', 'Frostbite', 0, 2, 4, 'cold', 'con', 60),
  S('wizard', 'Telekinetic Projectile', 0, 2, 6, 'bludgeoning', '', 30, { hits: true }),
  S('wizard', 'Breathe Fire', 1, 2, 6, 'fire', 'dex', 0, { up: 2, shape: 'cone', size: 15 }),
  S('wizard', 'Force Barrage', 1, 1, 4, 'force', '', 120, { up: 0, darts: 3 }),
  S('wizard', 'Fear', 1, 0, 0, '', 'wis', 30, { up: 0, leaves: 'frightened' }),
  S('wizard', 'Acid Grip', 2, 2, 8, 'acid', 'dex', 120, { up: 0 }),
  S('cleric', 'Daze', 0, 1, 6, 'mental', 'wis', 60, { up: 0 }),
  S('cleric', 'Divine Lance', 0, 2, 4, 'spirit', '', 60, { hits: true }),
  S('cleric', 'Vitality Lash', 0, 2, 6, 'vitality', 'con', 30, { only: 'undead' }),
  S('cleric', 'Bless', 1, 0, 0, '', '', 0, { up: 0, aura: 15 }),
  S('cleric', 'Fear', 1, 0, 0, '', 'wis', 30, { up: 0, leaves: 'frightened' }),
  S('cleric', 'Noise Blast', 2, 2, 10, 'sonic', 'con', 30, { shape: 'sphere', size: 10 }),
];
const rankIn = ch => Math.ceil(levelIn(ch) / 2), idOf = s => 'pf2:' + s.name.toLowerCase().replace(/ /g, '-');
/** The spells that roll to hit, as rows of the sheet beside the weapons: `cast` = what the table has to know (src/hooks.js). They count as a Strike for the multiple attack penalty, and a critical hit doubles all. */
export function spellRows(ch, d20) {
  const cls = clsOf(ch), m = KEY[cls] ? modOf(ch, KEY[cls]) : 0, prof = levelOf(ch) + 2;
  return LIST.filter(s => s.cls === cls && s.hits).flatMap(s => { const n = s.n + (rankIn(ch) - 1) * s.up; return [
    { key: 'satk:' + idOf(s), kind: 'ATTACK', label: s.name + ' attack', tags: ['attack', 'spell', 'ranged'], ability: KEY[cls], bonus: m + prof, terms: d20, parts: [{ src: KEY[cls] === 'int' ? 'Intelligence' : 'Wisdom', value: m }, { src: `trained, level ${levelOf(ch)}`, value: prof }], notes: [], cast: { range: s.range, type: s.type, acts: 2 } },
    { key: 'sdmg:' + idOf(s), kind: 'DAMAGE', label: `${s.name} damage (${n}d${s.sides} ${s.type})`, tags: ['damage', 'spell', 'ranged'], ability: null, bonus: 0, terms: [{ count: n, sides: s.sides }], parts: [], notes: [], critAll: true }]; });
}
/** What can be cast, in the shape src/spellcast.js describes, plus `acts` (actions it takes) or `ways` ([{acts, dmg}], a choice of them). `left`: the slots left for each rank. */
export function spells(ch, left) {
  const cls = clsOf(ch), rank = rankIn(ch), dc = 10 + modOf(ch, KEY[cls]) + levelOf(ch) + 2;
  return LIST.filter(s => s.cls === cls && s.level <= rank).map(s => {
    const n = s.n + (s.level ? 0 : (rank - 1) * s.up);
    return { id: idOf(s), name: s.name, level: s.level, time: 'action', range: s.range, conc: false, ends: '', text: '', unit: 'rank', acts: s.darts ? 1 : 2, type: s.type,
      slots: s.level ? left.map((k, i) => k > 0 && i + 1 >= s.level ? i + 1 : 0).filter(Boolean) : [], ...(s.level && s.up ? { per: { n: s.up, sides: s.sides } } : {}),
      ...(s.aura ? { kind: 'boon', boon: 'blessing', many: 1, does: `+1 to attack rolls for you and every friend within ${s.aura} ft, for the fight` }
        : s.leaves ? { kind: 'save', leaves: s.leaves, save: s.save, saveName: SAVE[s.save], dc, does: 'frightened 2; 1 on a success, 3 and fleeing on a critical failure' }
        : s.hits ? { kind: 'attack', key: 'satk:' + idOf(s), dmg: `${n}d${s.sides}` } : s.darts ? { kind: 'sure', dmg: `1d${s.sides}+1`, ways: Array.from({ length: s.darts }, (_, i) => ({ acts: i + 1, dmg: `${i + 1}d${s.sides}+${i + 1}` })) }
        : { kind: s.shape ? 'area' : 'save', dmg: `${n}d${s.sides}`, half: true, save: s.save, saveName: SAVE[s.save], dc }),
      ...(s.shape ? { shape: s.shape, size: s.size } : {}), ...(s.many ? { many: s.many } : {}), ...(s.only ? { only: s.only } : {}) };
  });
}
