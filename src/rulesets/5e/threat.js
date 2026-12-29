// D&D 5e's `threat` (SRD 5.1): how big a fight a party can take, and what each foe counts for in it. `cr` is a number here (src/map/scene.js reads "1/4"). Pure, no imports (src/rulesets/table.js hands it to the game).

const MEDIUM_XP = {1: 50, 2: 100, 3: 150, 4: 250, 5: 500, 6: 600, 7: 750, 8: 1000, 9: 1100, 10: 1200};   // per-character medium encounter budget (SRD 5.1 thresholds)
const CR_XP = {0: 10, 0.125: 25, 0.25: 50, 0.5: 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400};
/** What the party can take on at medium difficulty. */
export const budget = levels => levels.reduce((n, l) => n + (MEDIUM_XP[Math.max(1, Math.min(10, l | 0))] || 50), 0);
/** What one foe counts for; `levels`: the party's (no matter in 5e). */
export const worth = cr => CR_XP[cr] ?? 0;
/** Groups count for more than the sum of their parts. */
export const crowd = n => n <= 1 ? 1 : n === 2 ? 1.5 : n <= 6 ? 2 : n <= 10 ? 2.5 : 3;
/** Is it a foe at all, and one that may lead? */
export const foe = cr => cr >= .125;
export const leads = cr => cr >= .5;
/** Does one of `top` lead others of `next` at most: twice the foe, and more than a pushover. */
export const heads = (top, next) => leads(top) && worth(top) >= 2 * worth(next);
/** Holding one's nerve when the leader falls: the save, its number, and how much harder with half of them down. */
export const MORALE = { save: 'wis', dc: 10, half: 2 };
/** What a creature does when it is hurt (SRD 5.1), by its name in the book, or null: `holds` = a save (DC `dc` + the damage) to stay at 1 hit point, never against a critical hit or `not`; `once` = the same without a die, against a blow of at most so much, once;
    `heals` = `n` hit points at the start of its turn, not after damage of the kinds in `not`; `sears` = who hits it in melee from within 5 ft takes that. */
const DEAD = { holds: { save: 'con', dc: 5, not: ['radiant'] } }, HOT = dmg => ({ sears: { dmg, type: 'fire' } });
const HARDY = { Zombie: DEAD, 'Ogre Zombie': DEAD, Boar: { once: 7 }, 'Giant Boar': { once: 10 }, Wereboar: { once: 14 }, Oni: { heals: { n: 10 } }, 'Shield Guardian': { heals: { n: 10 } }, Troll: { heals: { n: 10, not: ['acid', 'fire'] } }, Vampire: { heals: { n: 20, not: ['radiant'] } }, 'Vampire Spawn': { heals: { n: 10, not: ['radiant'] } },
  Azer: HOT('1d10'), Salamander: HOT('2d6'), Remorhaz: HOT('3d6'), 'Fire Elemental': HOT('1d10'), 'Black Pudding': { sears: { dmg: '1d8', type: 'acid' } } };
export const hardy = name => Object.hasOwn(HARDY, name) ? HARDY[name] : null;
/** What helps a creature with its saves (SRD 5.1), by its name in the book, or null: `magic` = advantage against spells (true, or only for these abilities); `against` = advantage against these conditions, 'poison' and 'turned';
    `sure` = so many times a day a failed save is a passed one. */
const MAGIC = { magic: true }, SURE = { sure: 3 }, HEADS = ['blinded', 'charmed', 'deafened', 'frightened', 'stunned', 'unconscious'];
const WARDS = { ...Object.fromEntries('Deva;Planetar;Solar;Balor;Glabrezu;Hezrou;Marilith;Nalfeshnee;Quasit;Vrock;Barbed Devil;Bearded Devil;Bone Devil;Chain Devil;Erinyes;Horned Devil;Ice Devil;Imp;Pit Fiend;Dryad;Clay Golem;Flesh Golem;Iron Golem;Stone Golem;Night Hag;Mummy Lord;Pseudodragon;Rakshasa;Satyr;Unicorn;Archmage'.split(';').map(n => [n, MAGIC])),
  ...Object.fromEntries(['Black', 'Blue', 'Green', 'Red', 'White', 'Brass', 'Bronze', 'Copper', 'Gold', 'Silver'].flatMap(c => [[`Adult ${c} Dragon`, SURE], [`Ancient ${c} Dragon`, SURE]])), Vampire: SURE, Lich: { sure: 3, against: ['turned'] }, Tarrasque: { magic: true, sure: 3 },
  'Gnome, Deep (Svirfneblin)': { magic: ['int', 'wis', 'cha'] }, Duergar: { magic: true, against: ['poison', 'charmed', 'paralyzed'] }, Drider: { against: ['charmed'] }, 'Elf, Drow': { against: ['charmed'] }, Ettin: { against: HEADS }, Hydra: { against: HEADS }, Ghast: { against: ['turned'] },
  Cultist: { against: ['charmed', 'frightened'] }, 'Cult Fanatic': { against: ['charmed', 'frightened'] }, Gladiator: { against: ['frightened'] }, Knight: { against: ['frightened'] } };
export const wards = name => Object.hasOwn(WARDS, name) ? WARDS[name] : null;
/** What a creature can do besides its attacks (SRD 5.1), by its name in the book, or null: `quick` = these take its bonus action; `sneak` = more damage once a turn, as a rogue's; `frenzy` = advantage in melee against whoever is wounded; `flyby` = leaves a reach without being struck at. */
const FRENZY = { frenzy: true }, FLYBY = { flyby: true };
const KNACKS = { Goblin: { quick: ['disengage'] }, Orc: { quick: ['dash'] }, Spy: { quick: ['dash', 'disengage'], sneak: '2d6' }, Assassin: { sneak: '4d6' }, Sahuagin: FRENZY, 'Giant Shark': FRENZY, 'Hunter Shark': FRENZY, Quipper: FRENZY, 'Swarm of Quippers': FRENZY, 'Flying Snake': FLYBY, Owl: FLYBY, 'Giant Owl': FLYBY };
export const knacks = name => Object.hasOwn(KNACKS, name) ? KNACKS[name] : null;
/** What a creature does to those who come near, without an action (SRD 5.1), by its name in the book, or null: a save (`save`, `dc`) for each foe within `r` feet at the start of that foe's turn, or with `own` of the creature's. A failed one leaves `cond`: until the start of its next turn (`brief`), with a new save each turn (`again`), or worse the second time (`then`; at once when missed by `fast`).
    `sight` = they must see each other. `spares` = a passed save, and the end of the effect, are good for the rest of the fight. */
const AURAS = { Ghast: { name: 'Stench', r: 5, save: 'con', dc: 10, cond: 'poisoned', brief: true, spares: true }, Hezrou: { name: 'Stench', r: 10, save: 'con', dc: 14, cond: 'poisoned', brief: true, spares: true }, 'Pit Fiend': { name: 'Fear Aura', r: 20, save: 'wis', dc: 21, cond: 'frightened', brief: true, spares: true, awake: true },
  'Sea Hag': { name: 'Horrific Appearance', r: 30, save: 'wis', dc: 11, cond: 'frightened', again: true, spares: true, sight: true }, Basilisk: { name: 'Petrifying Gaze', r: 30, save: 'con', dc: 12, cond: 'restrained', again: true, then: 'petrified', sight: true, awake: true },
  Medusa: { name: 'Petrifying Gaze', r: 30, save: 'con', dc: 14, cond: 'restrained', again: true, then: 'petrified', fast: 5, sight: true, awake: true },
  ...Object.fromEntries([['Black', 16, 19], ['Blue', 17, 20], ['Green', 16, 19], ['Red', 19, 21], ['White', 14, 16], ['Brass', 16, 18], ['Bronze', 17, 20], ['Copper', 16, 19], ['Gold', 21, 24], ['Silver', 18, 21]].flatMap(([c, a, b]) => [[`Adult ${c} Dragon`, a], [`Ancient ${c} Dragon`, b]]).concat([['Tarrasque', 17]])
    .map(([n, dc]) => [n, { name: 'Frightful Presence', r: 120, save: 'wis', dc, cond: 'frightened', again: true, spares: true, sight: true, awake: true, own: true }])) };
export const auras = name => Object.hasOwn(AURAS, name) ? AURAS[name] : null;
/** A boss keeps at least this much of the budget for its helpers. */
export const SPARE = 50;
/** What a fight of that worth brings each of n. */
export const each = (total, n) => total / n;
