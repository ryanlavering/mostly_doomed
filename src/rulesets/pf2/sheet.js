// The second edition's character (docs/design/second-edition.md, step 2): the SHEETS entry of src/characters.js. Attribute scores are kept as scores (18 is +4), so every sum of the sheet works as it is.
// Four classes, levels 1 to 4: what changes at level 5 (attributes, weapon training) is not here yet. No feats, no skill increases; the cleric's Heal is in heal.js, the other spells in spells.js. The numbers are Player Core's, see NOTICE.md.
import { modOf, levelOf } from '../../sheetmath.js';
import { handsOf, weaponRec } from '../../weapons.js';
import { weapon, armor, slowBy, KITS } from './gear.js';
import { pools } from './heal.js';
import { slots, spells, spellRows } from './spells.js';

const lc = s => String(s || '').trim().toLowerCase();
export const RANKS = ['untrained', 'trained', 'expert', 'master', 'legendary'];
/** hp and speed, the two attributes it raises, the one it lowers; two free ones where it fixes none. */
export const ANCESTRIES = {
  Dwarf: { hp: 10, speed: 20, up: ['con', 'wis'], down: 'cha' }, Elf: { hp: 6, speed: 30, up: ['dex', 'int'], down: 'con' }, Gnome: { hp: 8, speed: 25, up: ['con', 'cha'], down: 'str' },
  Goblin: { hp: 6, speed: 25, up: ['dex', 'cha'], down: 'wis' }, Halfling: { hp: 6, speed: 25, up: ['dex', 'wis'], down: 'str' }, Human: { hp: 8, speed: 25, up: [] }, Leshy: { hp: 8, speed: 25, up: ['con', 'wis'], down: 'int' }, Orc: { hp: 10, speed: 25, up: [] },
};
const SKILLS = { acrobatics: 'dex', arcana: 'int', athletics: 'str', crafting: 'int', deception: 'cha', diplomacy: 'cha', intimidation: 'cha', medicine: 'wis', nature: 'wis', occultism: 'int', perception: 'wis', performance: 'cha', religion: 'wis', society: 'int', stealth: 'dex', survival: 'wis', thievery: 'dex' };
const FREE = Object.keys(SKILLS).filter(s => s !== 'perception'), SAVES = ['con', 'dex', 'wis'];
/** Ranks at level 1: `per` Perception, `save` [Fortitude, Reflex, Will], `arms` {simple, martial}, `wear` the armor categories trained in. `later`: a save that gets better at level 3. `pick`: trained skills besides the class's own, to which Intelligence is added. */
const C = (hp, key, order, per, save, arms, wear, own, pick, more = {}) => ({ hp, key, order: order.split(' '), per, save, arms, wear, own, pick: pick + own.length, skills: FREE, saves: SAVES, ...more });
export const CLASSES = {
  Fighter: C(10, 'str', 'str con dex wis cha int', 2, [2, 2, 1], { simple: 2, martial: 2 }, ['light', 'medium', 'heavy'], ['athletics'], 3, { later: { wis: 2 } }),
  Rogue: C(8, 'dex', 'dex con wis cha int str', 2, [1, 2, 2], { simple: 1, martial: 1 }, ['light'], ['stealth', 'thievery'], 7),
  Cleric: C(8, 'wis', 'wis str con dex cha int', 1, [2, 1, 2], { simple: 1, martial: 0 }, ['light', 'medium'], ['religion'], 2),   // a warpriest
  Wizard: C(6, 'int', 'int dex con wis cha str', 1, [1, 1, 2], { simple: 1, martial: 0 }, [], ['arcana'], 2),
};
const classOf = ch => CLASSES[Object.keys(CLASSES).find(k => lc(k) === lc(ch && ch.class))] || null, ancestryOf = ch => ANCESTRIES[Object.keys(ANCESTRIES).find(k => lc(k) === lc(ch && ch.species))] || { hp: 8, speed: 25, up: [] };
/** Untrained adds nothing; each rank 2 more, and the level. */
export const rankBonus = (ch, r) => r ? levelOf(ch) + 2 * r : 0;
export const saveRank = (ch, ab) => { const c = classOf(ch); return !c ? 1 : Math.max(c.save[SAVES.indexOf(ab)] || 0, levelOf(ch) >= 3 && c.later && c.later[ab] || 0); };
export const perceptionRank = ch => { const c = classOf(ch); return c ? c.per : 1; };
export const classDc = ch => { const c = classOf(ch); return 10 + (c ? modOf(ch, c.key) : 0) + rankBonus(ch, 1); };

/** How well they handle a weapon, and whether they are trained in an armor. */
export const armsRank = (ch, w) => { const c = classOf(ch); return c ? c.arms[/martial/i.test(w.category) ? 'martial' : 'simple'] : 1; };
export const wears = (ch, a) => { const c = classOf(ch); return !c || c.wear.includes(a.category); };

const wornArmor = ch => { const it = ((ch && ch.items) || []).find(i => i.type === 'armor' && i.equipped && armor(i.name)); return it ? { it, rec: armor(it.name) } : null; };
/** {ac, parts: [[words, number]]} */
export function acOf(ch) {
  const w = wornArmor(ch), c = classOf(ch), dex = modOf(ch, 'dex'), d = w ? Math.min(dex, w.rec.cap) : dex, r = rankBonus(ch, !w || wears(ch, w.rec) ? 1 : 0), plus = (w && w.it.bonus) || 0;
  const parts = [['base', 10], ['Dexterity', d], ['trained', r], ...(w ? [[w.it.name, w.rec.ac + plus]] : [])].filter(p => p[1]), ac = parts.reduce((n, p) => n + p[1], 0);
  return { ac: Number.isInteger(ch.ac) ? ch.ac : ac, typed: Number.isInteger(ch.ac), parts };
}
export const speedOf = ch => { const w = wornArmor(ch); return Math.max(5, ancestryOf(ch).speed - slowBy(w && w.rec, modOf(ch, 'str'))); };
/** The rules' own weapons in place of the pack's. */
export const refFor = ref => ({ ...(ref || {}), weapon });

/** The rows of the weapons in hand: an attack and its damage, criticals doubling all of it (`critAll`), a deadly one with a die more (`critAdd`). With empty hands: a fist. */
export function rows(ch, ref) {
  const out = [], c = classOf(ch), str = modOf(ch, 'str'), dex = modOf(ch, 'dex'), d20 = [{ count: 1, sides: 20, ...(ch.design ? { design: ch.design } : {}) }], R = refFor(ref);
  const add = (id, w, plus) => {
    const far = /ranged/i.test(w.category), fine = w.finesse && dex > str, ab = far ? 'dex' : fine ? 'dex' : 'str', m = modOf(ch, ab), rank = armsRank(ch, w), prof = rankBonus(ch, rank), tag = far ? 'ranged' : 'melee';
    const hurts = far ? (w.hurled ? str : 0) : fine && lc(ch.class) === 'rogue' ? dex : str, [n, sides] = w.damage.split('d').map(Number), item = plus ? [{ src: `+${plus} weapon`, value: plus }] : [];   // a rogue (thief) strikes as hard as they are quick
    out.push({ key: 'atk:' + id, kind: 'ATTACK', label: w.name + ' attack', tags: ['attack', tag], ability: ab, bonus: m + prof + plus, terms: d20, parts: [{ src: ab === 'dex' ? 'Dexterity' : 'Strength', value: m }, { src: rank ? `${RANKS[rank]}, level ${levelOf(ch)}` : 'untrained', value: prof }, ...item], notes: [], ...(w.agile ? { agile: true } : {}), ...(w.agile || w.finesse ? { fine: true } : {}) });
    out.push({ key: 'dmg:' + id, kind: 'DAMAGE', label: `${w.name} damage (${w.damage} ${w.damageType})`, tags: ['damage', tag], ability: hurts ? (far ? 'str' : ab === 'dex' && hurts === dex ? 'dex' : 'str') : null, bonus: hurts, terms: [{ count: n, sides }], parts: hurts ? [{ src: 'Attribute', value: hurts }] : [], notes: [], critAll: true, ...(w.deadly ? { critAdd: w.deadly } : {}) });
  };
  for (const h of handsOf(ch, R).held) if (h.kind === 'weapon') add(h.id, weaponRec(R, h.name) || h.rec, h.item.bonus || 0);
  if (!out.length) add('unarmed', { name: 'Fist', category: 'Simple Melee', damage: '1d4', damageType: 'bludgeoning', agile: true, finesse: true }, 0);
  return [...out, ...spellRows(ch, d20)];
}

const BACKGROUNDS = { Acolyte: ['int', 'wis'], Artisan: ['str', 'int'], Criminal: ['dex', 'int'], Farmhand: ['con', 'wis'], Gambler: ['dex', 'cha'], Guard: ['str', 'cha'], Hunter: ['dex', 'wis'], Merchant: ['int', 'cha'], Noble: ['int', 'cha'], Sailor: ['str', 'dex'], Scholar: ['int', 'wis'], Scout: ['dex', 'wis'], Warrior: ['str', 'con'] };
/** The six scores of a new character, spent as a player of that class would: ancestry, background, class, then four free ones. No attribute is raised twice in the same step. {ability: score} */
export function quickScores(cls, species, background) {
  const c = CLASSES[cls] || CLASSES.Fighter, a = ancestryOf({ species }), n = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }, first = (skip, from = c.order) => from.find(x => !skip.includes(x));
  const step = (fixed, free) => { const did = [...fixed]; while (free--) did.push(first(did)); for (const x of did) n[x]++; };
  step(a.up, a.up.length ? 1 : 2); if (a.down) n[a.down]--;
  const b = BACKGROUNDS[background]; step(b ? [first([], c.order.filter(x => b.includes(x)))] : [], b ? 1 : 2);
  n[c.key]++; step([], 4);
  return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, 10 + 2 * v]));
}

export const PF2_SHEET = {
  name: 'Second edition rules', trial: 'An early trial. Three actions a turn, levels 1 to 4. Clerics heal; clerics and wizards have a few spells each, rogues their Sneak Attack. No feats yet, and few class features.',   // MD-127
  abilities: ['str', 'dex', 'con', 'int', 'wis', 'cha'], skills: SKILLS, saves: SAVES, saveNames: { con: 'Fortitude', dex: 'Reflex', wis: 'Will' }, xp: [0, 1000, 2000, 3000], maxLevel: 4, asiLevels: [],
  hitDice: [], hpAbility: 'con', hpPerLevel: ch => (classOf(ch) || { hp: 8 }).hp, hpOnce: ch => ancestryOf(ch).hp,
  rankNames: RANKS, rankBonus, saveRank, skillFloor: (ch, skill) => skill === 'perception' ? perceptionRank(ch) : 0,
  initiative: ch => ({ label: 'Initiative (Perception)', ability: 'wis', bonus: modOf(ch, 'wis') + rankBonus(ch, perceptionRank(ch)) }),
  speed: speedOf, rows, quickScores, pools, slots, spells, noAlignment: true,
  /** The class's own skills first; as many more as the class gives, and one for each point of Intelligence. */
  skillRules: (rules, int) => ({ ...rules, pick: rules.pick + Math.max(0, int) }), ownSkills: cls => [...(CLASSES[cls] || { own: [] }).own, ...(cls === 'Cleric' ? ['medicine'] : [])],   // a quick cleric can treat wounds (MD-153)
  /** A night gives back the Constitution modifier (at least 1) for each level, not everything. */
  nightHp: ch => Math.max(1, modOf(ch, 'con')) * levelOf(ch),
  rests: { long: ['Night\'s rest', 'A night: spell slots, the healing font, and hit points: your Constitution modifier (at least 1) for each level.'], short: ['An hour\'s rest', 'An hour: time for somebody trained in Medicine to treat wounds. Nothing on the sheet comes back by itself.'] },
  kit: ch => (KITS[lc(ch.class)] || []).map(([name, type, equipped], i) => ({ id: 'kit' + (i + 1), name, type, uses: null, equipped })),
  classes: CLASSES,
  extraSkills: 2, extraSaves: 0, species: Object.keys(ANCESTRIES), backgrounds: Object.keys(BACKGROUNDS),
};
