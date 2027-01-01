/* PD-444: what a new 5e character starts with. SRD 5.1 starting equipment, one sensible choice per class (the Artificer, not in the SRD, gets a plain equivalent): armor worn, the main weapon in hand, the rest carried.
   Casters also get cantrips and first-level spells, as many as their class allows. Pure: returns items and spells for a character that has a class and scores. */
import { modOf, spellLimits, slotMax, spellEntries, listedSpells } from './characters.js';

// [name, type, equipped?]
const W = (name, on = false) => [name, 'melee', on], B = (name, on = false) => [name, 'ranged', on], A = name => [name, 'armor', true], SHIELD = ['Shield', 'shield', true];
const KITS = {
  barbarian: () => [['Greataxe', 'twohand', true], W('Handaxe'), W('Handaxe'), W('Javelin')],
  bard: () => [W('Rapier', true), W('Dagger'), A('Leather')],
  cleric: () => [W('Mace', true), SHIELD, A('Scale mail'), B('Crossbow, light')],
  druid: () => [W('Scimitar', true), SHIELD, A('Leather')],
  fighter: dexy => dexy ? [W('Rapier', true), SHIELD, A('Leather'), B('Longbow')] : [W('Longsword', true), SHIELD, A('Chain mail'), B('Crossbow, light')],
  monk: () => [W('Shortsword', true), B('Dart')],
  paladin: () => [W('Longsword', true), SHIELD, A('Chain mail'), W('Javelin')],
  ranger: () => [B('Longbow', true), W('Shortsword'), W('Shortsword'), A('Scale mail')],
  rogue: () => [W('Rapier', true), B('Shortbow'), W('Dagger'), W('Dagger'), A('Leather')],
  sorcerer: () => [W('Dagger', true), W('Dagger'), B('Crossbow, light')],
  warlock: () => [W('Dagger', true), W('Dagger'), A('Leather'), B('Crossbow, light')],
  wizard: () => [W('Quarterstaff', true), W('Dagger')],
  artificer: () => [W('Mace', true), A('Scale mail'), B('Crossbow, light')]
};
// cantrips and first-level spells, the most useful first: the class limit cuts the lists; then what a bot learns later, by the slot it takes (MD-203)
const SPELLS = {
  bard: [['Vicious Mockery', 'Light'], ['Healing Word', 'Cure Wounds', 'Faerie Fire', 'Thunderwave'], [[2, 'Shatter'], [2, 'Hold Person']]],
  cleric: [['Sacred Flame', 'Guidance', 'Light'], ['Cure Wounds', 'Healing Word', 'Guiding Bolt', 'Bless', 'Shield of Faith'], [[2, 'Hold Person'], [2, 'Spiritual Weapon'], [3, 'Spirit Guardians'], [3, 'Mass Healing Word']]],
  paladin: [[], ['Divine Favor', 'Shield of Faith', 'Cure Wounds']],
  ranger: [[], ['Hunter’s Mark', 'Cure Wounds']],
  druid: [['Produce Flame', 'Shillelagh'], ['Cure Wounds', 'Healing Word', 'Thunderwave', 'Entangle', 'Faerie Fire'], [[2, 'Hold Person']]],
  sorcerer: [['Fire Bolt', 'Ray of Frost', 'Light', 'Mage Hand'], ['Magic Missile', 'Shield', 'Burning Hands'], [[2, 'Shatter'], [3, 'Fireball']]],
  warlock: [['Eldritch Blast', 'Chill Touch'], ['Hellish Rebuke', 'Charm Person'], [[2, 'Shatter'], [3, 'Fireball']]],
  wizard: [['Fire Bolt', 'Ray of Frost', 'Mage Hand'], ['Magic Missile', 'Shield', 'Burning Hands', 'Sleep', 'Mage Armor', 'Find Familiar'], [[2, 'Web'], [2, 'Shatter'], [3, 'Fireball']]]
};
const keyOf = ch => (!ch || (ch.system && ch.system !== '5e')) ? '' : String(ch.class || '').trim().toLowerCase();
export const hasKit = ch => Object.hasOwn(KITS, keyOf(ch));
export function startItems(ch) {
  const k = keyOf(ch); if (!Object.hasOwn(KITS, k)) return [];
  return KITS[k](modOf(ch, 'dex') > modOf(ch, 'str')).map(([name, type, equipped], i) => ({ id: 'kit' + (i + 1), name, type, uses: null, equipped }));
}
/** MD-203: what a bot has still room for on its spell list, of the spells it knows how to use: entries to add, [] for none. A wizard writes them in the book and prepares them. */
export function moreSpells(ch) {
  const k = keyOf(ch), lim = spellLimits(ch), top = slotMax(ch).findLastIndex(n => n > 0) + 1; if (!Object.hasOwn(SPELLS, k) || !lim || !top) return [];
  const [cant, first, later = []] = SPELLS[k], known = lim.known !== undefined, low = n => n.toLowerCase(), had = new Set(listedSpells(ch).map(e => low(e.name))), tricks = new Set(Object.values(SPELLS).flatMap(s => s[0]).map(low));
  const room = (lim.known ?? lim.prepared ?? 0) - spellEntries(ch).filter(e => (known || e.prepared) && !tricks.has(low(e.name))).length;
  return [...later.filter(([lv]) => lv <= top).reverse().map(([, n]) => n), ...first].filter(n => !had.has(low(n))).slice(0, Math.max(0, room)).map(name => ({ id: idOf(name), name, mode: known ? 'known' : k === 'wizard' ? 'book' : 'class', ...(known ? {} : { prepared: true }) }));
}
const idOf = n => 'sp-' + n.toLowerCase().replace(/[^a-z0-9]+/g, '-');
export function startSpells(ch) {
  const k = keyOf(ch), lim = spellLimits(ch); if (!Object.hasOwn(SPELLS, k) || !lim) return [];
  const [cant, first] = SPELLS[k], book = k === 'wizard', ready = lim.known ?? lim.prepared ?? 0, id = idOf;
  if (!cant.length) return moreSpells(ch);   // no cantrips: nothing at all before the first slot
  const list = [...cant.slice(0, lim.cantrips || 0).map(name => ({ id: id(name), name, mode: 'known' })),
    ...(book ? first : first.slice(0, ready)).map((name, i) => ({ id: id(name), name, mode: book ? 'book' : lim.known !== undefined ? 'known' : 'class', ...(lim.known === undefined && i < ready ? { prepared: true } : {}) }))];
  return [...list, ...moreSpells({ ...ch, spells: list })];
}
/** True for a character with a kit to give and no weapon, armor or shield of its own. */
export const needsKit = ch => hasKit(ch) && !(ch.items || []).some(i => ['melee', 'ranged', 'twohand', 'armor', 'shield'].includes(i.type));
