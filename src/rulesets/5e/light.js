// D&D 5e's light and darkness (MD-102, SRD 5.1 "Vision and Light"): what sheds light and how far, and who sees in the dark. Feet everywhere.
// The rules pack holds no senses for its monsters, so theirs come from here: by name where the SRD is particular, else by kind of creature.

/** What a character can have burning. `hand`: it takes one. `item`: what lighting it uses up, where that is counted (MD-108). `spell`: whoever knows it needs neither hand nor fuel; it asks for no concentration. */
export const LAMPS = {
  light: { name: 'the Light spell', bright: 20, dim: 20, lasts: 3600, spell: 'Light', says: 'casts Light' },
  torch: { name: 'a torch', bright: 20, dim: 20, lasts: 3600, hand: true, item: 'Torch', says: 'lights a torch' },
  belt: { name: 'a small lamp on the belt', bright: 5, dim: 5, lasts: 3600 * 6, says: 'lights a small lamp on the belt' },   // SRD: a "lamp" burns 6 hours; for whoever has both hands full
};
/** How many of them a character starts a game with, and what a bot buys up to. */
export const FUEL = 2;
/** What a creature without darkvision carries when it lives in the dark. */
export const FOE_LAMP = 'torch';

const FAR_EYES = /\b(drow|deep gnome|svirfneblin|duergar)\b/i, EYES = /\b(dwarf|elf|elven|gnome|orc|tiefling|goblin|hobgoblin|bugbear|kobold|aasimar|genasi|tabaxi|yuan-ti|gnoll|shifter|warlock's sight)\b/i;
/** How far a character sees in the dark, in feet, 0 = not at all. `features`: the names of what it has; `items`: what it wears. */
export function darkvision({ species = '', features = [], items = [] } = {}) {
  const own = FAR_EYES.test(species) || features.some(f => /superior darkvision/i.test(f)) ? 120 : EYES.test(species) || features.some(f => /^darkvision/i.test(f)) ? 60 : 0;
  return items.some(i => /goggles of night/i.test(i)) ? own + 60 : own;
}

const NAMED = [
  [0, /^(satyr|sprite|blink dog|awakened (shrub|tree)|treant|pegasus|nightmare|harpy|centaur|hippogriff|roc|winter wolf|lizardfolk|merfolk|(cloud|fire|frost|hill|storm) giant)$/i],
  [10, /^(constrictor snake|(giant )?poisonous snake|flying snake|giant constrictor snake|scorpion|swarm of (insects|poisonous snakes))$/i],
  [30, /^((giant )?(badger|frog|toad|lizard|crab|centipede|fire beetle)|rat|spider|octopus|swarm of rats|shrieker|violet fungus|grimlock)$/i],
  [60, /^((giant )?bat|swarm of bats|giant (rat|spider|wolf spider|scorpion|octopus|shark)|stirge|wererat|killer whale|swarm of quippers|quipper)$/i],
  [120, /^((giant )?owl|elf, drow|drow|duergar|gnome, deep.*|sahuagin|death dog|(adult|ancient|young) .* dragon)$/i],
];
const BY_KIND = { undead: 60, fiend: 120, aberration: 120, construct: 60, dragon: 60, elemental: 60, monstrosity: 60, ooze: 60, fey: 60, celestial: 120, giant: 60, plant: 60 };
/** The same for a monster. Beasts and people of no particular kin see nothing in the dark; blindsight counts as sight here. */
export function monsterSight(name, type = '') {
  const n = String(name || '').replace(/\s+\d+$/, '').trim(), hit = NAMED.find(([, re]) => re.test(n)); if (hit) return hit[0];
  const t = String(type || '').toLowerCase(), kind = t.replace(/\s*\(.*$/, '').trim();
  if (kind === 'humanoid') return /goblinoid|dwarf|elf|gnome|gnoll|orc|kobold/.test(t) || EYES.test(n) ? 60 : 0;
  return BY_KIND[kind] ?? 0;
}
/** Would it carry a light of its own? People do; beasts do not. */
export const carriesLight = (type, sight) => !sight && /^(humanoid|giant)/i.test(String(type || ''));
/** Attacks in the dark: who cannot see its target is hindered, who is not seen by it is helped. */
export const edges = ({ me, it, sees, seen }) => ({ adv: seen ? [] : [`${it} cannot see ${me} in the dark`], dis: sees ? [] : [`${me} cannot see ${it} in the dark`] });
