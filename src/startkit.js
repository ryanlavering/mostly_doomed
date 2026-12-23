/* PD-444: what a new 5e character starts with. SRD 5.1 starting equipment, one sensible choice per class (the Artificer, not in the SRD, gets a plain equivalent): armor worn, the main weapon in hand, the rest carried.
   Casters also get cantrips and first-level spells, as many as their class allows. Pure: returns items and spells for a character that has a class and scores. */
import { modOf, spellLimits } from './characters.js';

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
// cantrips and first-level spells, the most useful first: the class limit cuts the lists
const SPELLS = {
  bard: [['Vicious Mockery', 'Light'], ['Healing Word', 'Cure Wounds', 'Faerie Fire', 'Thunderwave']],
  cleric: [['Sacred Flame', 'Guidance', 'Light'], ['Cure Wounds', 'Healing Word', 'Guiding Bolt', 'Bless', 'Shield of Faith']],
  druid: [['Produce Flame', 'Shillelagh'], ['Cure Wounds', 'Healing Word', 'Entangle', 'Faerie Fire', 'Thunderwave']],
  sorcerer: [['Fire Bolt', 'Ray of Frost', 'Light', 'Mage Hand'], ['Magic Missile', 'Shield']],
  warlock: [['Eldritch Blast', 'Chill Touch'], ['Hellish Rebuke', 'Charm Person']],
  wizard: [['Fire Bolt', 'Ray of Frost', 'Mage Hand'], ['Magic Missile', 'Shield', 'Mage Armor', 'Sleep', 'Burning Hands', 'Detect Magic']]
};
const keyOf = ch => (!ch || (ch.system && ch.system !== '5e')) ? '' : String(ch.class || '').trim().toLowerCase();
export const hasKit = ch => Object.hasOwn(KITS, keyOf(ch));
export function startItems(ch) {
  const k = keyOf(ch); if (!Object.hasOwn(KITS, k)) return [];
  return KITS[k](modOf(ch, 'dex') > modOf(ch, 'str')).map(([name, type, equipped], i) => ({ id: 'kit' + (i + 1), name, type, uses: null, equipped }));
}
export function startSpells(ch) {
  const k = keyOf(ch), lim = spellLimits(ch); if (!Object.hasOwn(SPELLS, k) || !lim) return [];
  const [cant, first] = SPELLS[k], book = k === 'wizard', ready = lim.known ?? lim.prepared ?? 0, id = n => 'sp-' + n.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return [...cant.slice(0, lim.cantrips || 0).map(name => ({ id: id(name), name, mode: 'known' })),
    ...(book ? first : first.slice(0, ready)).map((name, i) => ({ id: id(name), name, mode: book ? 'book' : lim.known !== undefined ? 'known' : 'class', ...(lim.known === undefined && i < ready ? { prepared: true } : {}) }))];
}
/** True for a character with a kit to give and no weapon, armor or shield of its own. */
export const needsKit = ch => hasKit(ch) && !(ch.items || []).some(i => ['melee', 'ranged', 'twohand', 'armor', 'shield'].includes(i.type));
