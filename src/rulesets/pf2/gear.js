// The second edition's common weapons and armor (docs/design/second-edition.md; the numbers are Player Core's, see NOTICE.md). Pure, no imports.
// A weapon record has the shape of a pack's, so the hands and the map read it as they read 5e's: `properties` holds "two-handed", "reach", "range 60/120". What only these rules know is beside it: agile, finesse, deadly.
// Not counted yet: reloading takes no action, a die that grows in two hands, volley, sweep and the like; a shield counts while it is raised (turn.js), and Shield Block is not here yet.

const W = (name, category, damage, damageType, properties = '', more = {}) => ({ name, category, damage, damageType, properties, ...more });
const thrown = ft => `thrown (range ${ft}/${2 * ft})`, range = ft => `two-handed, range ${ft}/${2 * ft}`;   // two range steps: the second costs 2, as the table's long range does
const SM = 'Simple Melee', SR = 'Simple Ranged', MM = 'Martial Melee', MR = 'Martial Ranged', AF = { agile: true, finesse: true };
export const WEAPONS = [
  W('Club', SM, '1d6', 'bludgeoning', thrown(10)), W('Dagger', SM, '1d4', 'piercing', thrown(10), AF), W('Mace', SM, '1d6', 'bludgeoning'), W('Morningstar', SM, '1d6', 'bludgeoning'),
  W('Spear', SM, '1d6', 'piercing', thrown(20)), W('Staff', SM, '1d4', 'bludgeoning'), W('Crossbow', SR, '1d8', 'piercing', range(120) + ', loading'), W('Javelin', SR, '1d6', 'piercing', thrown(30), { hurled: true }),
  W('Battle Axe', MM, '1d8', 'slashing'), W('Greataxe', MM, '1d12', 'slashing', 'two-handed'), W('Greatsword', MM, '1d12', 'slashing', 'two-handed'), W('Hatchet', MM, '1d6', 'slashing', thrown(10), { agile: true }),
  W('Longsword', MM, '1d8', 'slashing'), W('Maul', MM, '1d12', 'bludgeoning', 'two-handed'), W('Rapier', MM, '1d6', 'piercing', '', { finesse: true, deadly: 8 }), W('Shortsword', MM, '1d6', 'piercing', '', AF),
  W('Warhammer', MM, '1d8', 'bludgeoning'), W('Glaive', MM, '1d8', 'slashing', 'two-handed, reach', { deadly: 8 }),
  W('Longbow', MR, '1d8', 'piercing', range(100), { deadly: 10 }), W('Shortbow', MR, '1d6', 'piercing', range(60), { deadly: 10 }),
];
/** ac: the item bonus; cap: the most Dexterity counts for; str: the Strength modifier that carries it with ease; slow: feet off the speed without it. */
const A = (name, category, ac, cap, str) => ({ name, category, ac, cap, str });
export const ARMOR = [
  A('Padded armor', 'light', 1, 3, 0), A('Leather armor', 'light', 1, 4, 0), A('Studded leather armor', 'light', 2, 3, 1), A('Chain shirt', 'light', 2, 3, 1),
  A('Hide armor', 'medium', 3, 2, 2), A('Scale mail', 'medium', 3, 2, 2), A('Chain mail', 'medium', 4, 1, 3), A('Breastplate', 'medium', 4, 1, 3),
  A('Splint mail', 'heavy', 5, 1, 3), A('Half plate', 'heavy', 5, 1, 3), A('Full plate', 'heavy', 6, 0, 4),
];
const plain = s => String(s || '').toLowerCase().replace(/\s*\+\s*\d\b/, '').trim(), find = (list, name) => list.find(x => plain(x.name) === plain(name)) || null;
export const weapon = name => find(WEAPONS, name);
export const armor = name => find(ARMOR, name);
/** What armor takes from the speed: medium 5 ft, heavy 10, each 5 less for whoever is strong enough. */
export const slowBy = (a, str) => !a ? 0 : Math.max(0, ({ light: 0, medium: 5, heavy: 10 })[a.category] - (str >= a.str ? 5 : 0));

/** What each class starts with: [name, type, equipped]. */
export const KITS = {
  fighter: [['Greatsword', 'twohand', true], ['Chain mail', 'armor', true], ['Shortbow', 'ranged', false]],
  rogue: [['Rapier', 'melee', true], ['Leather armor', 'armor', true], ['Shortbow', 'ranged', false], ['Dagger', 'melee', false]],
  cleric: [['Mace', 'melee', true], ['Steel shield', 'shield', true], ['Scale mail', 'armor', true], ['Javelin', 'ranged', false]],
  wizard: [['Staff', 'melee', true], ['Crossbow', 'ranged', false]],
};
