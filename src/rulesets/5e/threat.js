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
/** The spells a creature fights with (SRD 5.1), by its name in the book, or null: {dc, hit, slots: {level: how many}, list}. A spell: `kind` 'attack' (rolls to hit), 'save' (one target), 'sure' (cannot miss) or 'area'; `level` 0 = at will; `day` = so many times a day, without a slot; `up` = dice more for each level of the slot above its own; `conc` = one at a time, lost to a failed save when it is hurt.
    Only what counts in a fight and the table can play. Cantrips have the dice of the caster's level (of its challenge rating where the book gives none). Flame Strike is fire for the whole of its damage here, though half of it is radiant. */
const one = (name, level, range, dmg, type, more = {}) => ({ name, kind: 'attack', level, range, dmg, type, ...more }), save = (name, level, range, by, more) => ({ name, kind: 'save', level, range, save: by, ...more }), area = (name, level, range, shape, size, by, dmg, type, more = {}) => ({ name, kind: 'area', level, range, shape, size, save: by, dmg, type, half: true, ...more });
const flame = n => save('Sacred Flame', 0, 60, 'dex', { dmg: `${n}d8`, type: 'radiant' }), bolt = n => one('Fire Bolt', 0, 120, `${n}d10`, 'fire'), frost = n => one('Ray of Frost', 0, 60, `${n}d8`, 'cold'), HOLD = save('Hold Person', 2, 60, 'wis', { cond: 'paralyzed', again: true, conc: true }), GUIDING = one('Guiding Bolt', 1, 120, '4d6', 'radiant', { up: 1 });
const MISSILE = { name: 'Magic Missile', kind: 'sure', level: 1, range: 120, dmg: '3d4+3', type: 'force', up: 1, plus: 1 }, WAVE = area('Thunderwave', 1, 0, 'cube', 15, 'con', '2d8', 'thunder', { up: 1 }), FIREBALL = area('Fireball', 3, 150, 'sphere', 20, 'dex', '8d6', 'fire', { up: 1 }), LIGHTNING = area('Lightning Bolt', 3, 0, 'line', 100, 'dex', '8d6', 'lightning', { up: 1, w: 5 });
const COLD = area('Cone of Cold', 5, 0, 'cone', 60, 'con', '8d8', 'cold', { up: 1 }), STRIKE = area('Flame Strike', 5, 60, 'sphere', 10, 'dex', '8d6', 'fire'), BLIGHT = save('Blight', 4, 30, 'con', { dmg: '8d8', type: 'necrotic', half: true, up: 1 }), will = s => ({ ...s, level: 0, up: 0 }), day = (s, n) => ({ ...s, up: 0, day: n });
const SPELLS = { Acolyte: { dc: 12, hit: 4, list: [flame(1)] }, 'Cult Fanatic': { dc: 11, hit: 3, slots: { 1: 4, 2: 3 }, list: [flame(1), one('Inflict Wounds', 1, 5, '3d10', 'necrotic', { touch: true, up: 1 }), HOLD] }, Priest: { dc: 13, hit: 5, slots: { 1: 4, 2: 3, 3: 2 }, list: [flame(2), GUIDING] },
  Druid: { dc: 12, hit: 4, slots: { 1: 4, 2: 3 }, list: [one('Produce Flame', 0, 30, '1d8', 'fire'), WAVE] }, 'Green Hag': { dc: 12, list: [save('Vicious Mockery', 0, 60, 'wis', { dmg: '1d4', type: 'psychic' })] }, 'Night Hag': { dc: 14, hit: 6, list: [will(MISSILE)] }, Oni: { dc: 13, list: [day(COLD, 1)] },
  Mage: { dc: 14, hit: 6, slots: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 }, list: [bolt(2), MISSILE, FIREBALL, COLD] }, Archmage: { dc: 17, hit: 9, slots: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3 }, list: [bolt(4), MISSILE, LIGHTNING, COLD] },
  'Spirit Naga': { dc: 14, hit: 6, slots: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 }, list: [frost(2), HOLD, LIGHTNING, BLIGHT] }, 'Guardian Naga': { dc: 16, hit: 8, slots: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 }, list: [flame(3), HOLD, STRIKE] }, Androsphinx: { dc: 18, hit: 10, slots: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 }, list: [flame(3), STRIKE] },
  'Mummy Lord': { dc: 17, hit: 9, slots: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 }, list: [flame(2), GUIDING, HOLD, save('Harm', 6, 60, 'con', { dmg: '14d6', type: 'necrotic', half: true })] }, Djinni: { dc: 17, hit: 9, list: [will(WAVE)] }, Planetar: { dc: 20, list: [day(STRIKE, 3)] }, 'Pit Fiend': { dc: 21, list: [will(FIREBALL)] },
  Lich: { dc: 20, hit: 12, slots: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 1, 7: 1 }, list: [frost(4), MISSILE, WAVE, FIREBALL, BLIGHT, save('Disintegrate', 6, 60, 'dex', { dmg: '10d6+40', type: 'force' }), save('Finger of Death', 7, 60, 'con', { dmg: '7d8+30', type: 'necrotic', half: true })] } };
export const spells = name => Object.hasOwn(SPELLS, name) ? SPELLS[name] : null;
/** What a creature does when it is not its turn (SRD 5.1), by its name in the book, or null: `parry` = so much more armour against one melee attack, with its reaction, where that makes a hit a miss; `legend` = {n, at: [[attack, cost]]}: so many legendary actions between two of its turns, one at the end of another creature's turn.
    Of the legendary actions only the attacks are here, the ones to be preferred first; the tarrasque's Chomp costs two and does less than two claws. */
const LEGEND = (...at) => ({ legend: { n: 3, at } }), TAIL = LEGEND(['Tail', 1]);
const OFFTURN = { 'Bandit Captain': { parry: 2 }, Noble: { parry: 2 }, Knight: { parry: 2 }, Gladiator: { parry: 3 }, Erinyes: { parry: 4 }, Marilith: { parry: 5 }, Aboleth: TAIL, Androsphinx: LEGEND(['Claw', 1]), Gynosphinx: LEGEND(['Claw', 1]), Kraken: LEGEND(['Tentacle', 1]), Lich: LEGEND(['Paralyzing Touch', 2]), 'Mummy Lord': LEGEND(['Rotting Fist', 1]), Tarrasque: LEGEND(['Claw', 1], ['Tail', 1]), Unicorn: LEGEND(['Hooves', 1]), Vampire: LEGEND(['Unarmed Strike', 1]),
  ...Object.fromEntries(['Black', 'Blue', 'Green', 'Red', 'White', 'Brass', 'Bronze', 'Copper', 'Gold', 'Silver'].flatMap(c => [[`Adult ${c} Dragon`, TAIL], [`Ancient ${c} Dragon`, TAIL]])) };
export const offturn = name => Object.hasOwn(OFFTURN, name) ? OFFTURN[name] : null;
/** A boss keeps at least this much of the budget for its helpers. */
export const SPARE = 50;
/** What a fight of that worth brings each of n. */
export const each = (total, n) => total / n;
