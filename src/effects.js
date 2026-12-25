// Rules as data (v5.0 slice 1, docs/design/v5-roll-features.md): a feature is {id, name, source, summary, note, requires?, toggle?, effects:[...]}.
// Effects are the only thing the code interprets, from a closed vocabulary; text is advisory. Pure: no DOM, no app state.
// Slice 1 builds the validator, the formula evaluator, the built-in features (the five hand-coded traits, ported) and effectsOf/isStatic.
import { levelOf, profOf, modOf, ABILITIES } from './sheetmath.js';
import { activeItems } from './magicitems.js';
import { RULES, featureIdsOf, classColsOf } from './rules.js';

export const KINDS = ['adv', 'dis', 'bonus', 'dice', 'prof', 'reroll', 'min', 'crit', 'ac', 'speed', 'pool', 'toggle', 'offer', 'row', 'resist', 'set', 'sense', 'note'];
export const GATES = ['level', 'class', 'subclass', 'species', 'subspecies', 'toggle', 'offer', 'armor', 'shield', 'weapon', 'ability', 'proficient', 'choice'];
const NEEDS_ON = ['adv', 'dis', 'bonus', 'dice', 'reroll', 'min'];   // kinds that aim at roll tags
const ARMOR = ['none', 'any', 'light', 'medium', 'heavy', 'not-heavy'];

/* ---- formulas: a tiny safe evaluator (no eval). Integers, str..cha modifiers, prof, level, classLevel, col.<name>, + - *, parentheses, floor(x/2), max(a,b), min(a,b). ---- */
const NAME = /^(?:str|dex|con|int|wis|cha|prof|level|classLevel|col\.[a-zA-Z0-9_]+)$/;
function tokenize(src) {
  const out = [], re = /\s*(\d+|[a-zA-Z_][a-zA-Z0-9_.]*|[-+*/(),])/y; let i = 0; const s = String(src);
  while (i < s.length) { re.lastIndex = i; const m = re.exec(s); if (!m) { if (/^\s*$/.test(s.slice(i))) break; throw new Error(`Unexpected "${s.slice(i).trim()[0]}"`); } out.push(m[1]); i = re.lastIndex; }
  return out;
}
export function evalFormula(src, ctx = {}) {
  const t = tokenize(src); let p = 0;
  const peek = () => t[p], next = () => t[p++];
  const expect = x => { if (next() !== x) throw new Error(`Expected "${x}"`); };
  function atom() {
    const x = next(); if (x === undefined) throw new Error('Unfinished formula');
    if (/^\d+$/.test(x)) return +x;
    if (x === '-') return -atom();
    if (x === '(') { const v = sum(); expect(')'); return v; }
    if (x === 'floor' || x === 'max' || x === 'min') {
      expect('('); const a = sum();
      if (x === 'floor') { expect('/'); const d = atom(); expect(')'); if (!d) throw new Error('Divide by zero'); return Math.floor(a / d); }
      expect(','); const b = sum(); expect(')'); return x === 'max' ? Math.max(a, b) : Math.min(a, b);
    }
    if (NAME.test(x)) { const v = ctx[x]; return Number.isFinite(v) ? v : 0; }
    throw new Error(`Unknown name "${x}"`);
  }
  function prod() { let v = atom(); while (peek() === '*') { next(); v *= atom(); } return v; }
  function sum() { let v = prod(); while (peek() === '+' || peek() === '-') { const o = next(); const r = prod(); v = o === '+' ? v + r : v - r; } return v; }
  const v = sum(); if (p < t.length) throw new Error(`Unexpected "${t[p]}"`); return v;
}
/** null when the formula parses and uses only allowed names, else the reason. */
export function checkFormula(src) { try { evalFormula(src, {}); return null; } catch (e) { return e.message; } }

/* ---- validation ---- */
const isTagList = a => Array.isArray(a) && a.length > 0 && a.every(x => typeof x === 'string' && x);
export function validateEffect(e) {
  if (!e || typeof e !== 'object') return 'effect is not an object';
  if (!KINDS.includes(e.kind)) return `unknown kind "${e.kind}"`;
  if (NEEDS_ON.includes(e.kind) && !isTagList(e.on)) return `${e.kind} needs an "on" list of roll tags`;
  if (e.when !== undefined) {
    if (!e.when || typeof e.when !== 'object' || Array.isArray(e.when)) return 'when is not an object';
    for (const k of Object.keys(e.when)) if (!GATES.includes(k)) return `unknown gate "${k}"`;
    if (e.when.armor !== undefined && !ARMOR.includes(e.when.armor)) return `unknown armor gate "${e.when.armor}"`;
    if (e.when.ability !== undefined && !(Array.isArray(e.when.ability) && e.when.ability.every(a => ABILITIES.includes(a)))) return 'ability gate must list ability keys';
  }
  if ((e.kind === 'bonus' || e.kind === 'speed' && e.value !== undefined) && typeof e.value !== 'string') return `${e.kind} needs a formula string in "value"`;
  if (e.kind === 'bonus') { const bad = checkFormula(e.value); if (bad) return `bonus formula: ${bad}`; }
  if (e.kind === 'reroll' && e.die !== 'd20' && e.die !== 'damage') return 'reroll die must be d20 or damage';
  if (e.kind === 'reroll' && !/^(<=|>=|<|>)?\d+$/.test(String(e.at))) return 'reroll "at" must look like 1 or <=2';
  if (e.kind === 'prof' && ![0.5, 1, 2].includes(e.rank)) return 'prof rank must be 0.5, 1 or 2';
  if (e.kind === 'set' && !((e.what === 'skill' || e.what === 'save') && typeof e.value === 'string' && e.value)) return 'set needs what (skill or save) and a value';
  if (e.kind === 'min' && !(Number.isInteger(e.value) && e.value >= 2 && e.value <= 20)) return 'min needs an integer value 2 to 20';
  if (e.kind === 'prof' && e.round !== undefined && e.round !== 'up' && e.round !== 'down') return 'prof round must be up or down';
  if (e.kind === 'prof' && typeof e.what !== 'string') return 'prof needs "what"';
  if (e.kind === 'crit') { if (e.range === undefined && e.extra === undefined) return 'crit needs a range or extra dice'; if (e.range !== undefined && !(Number.isInteger(e.range) && e.range >= 2 && e.range <= 20)) return 'crit range must be 2 to 20'; if (e.extra !== undefined) { if (typeof e.extra !== 'string') return 'crit extra must be a formula string'; const bad = checkFormula(e.extra); if (bad) return `crit extra formula: ${bad}`; } }
  if (e.kind === 'offer' && (typeof e.id !== 'string' || !e.id || typeof e.label !== 'string' || !e.label)) return 'offer needs an id and a label';
  if (e.kind === 'toggle' && (typeof e.id !== 'string' || !e.id)) return 'toggle needs an id';
  if (e.kind === 'dice' && !/^d\d{1,3}$/.test(String(e.die))) return 'dice needs a die like d4';
  if (e.kind === 'dice' && e.count !== undefined) { if (typeof e.count !== 'string') return 'dice count must be a formula string'; const bad = checkFormula(e.count); if (bad) return `dice count formula: ${bad}`; }
  if (e.kind === 'ac') { if ((e.base === undefined) === (e.bonus === undefined)) return 'ac needs a base or a bonus formula'; const bad = checkFormula(e.base ?? e.bonus); if (bad) return `ac formula: ${bad}`; }
  if (e.when && e.when.weapon !== undefined && !['ranged', 'melee', 'one-handed', 'two-handed'].includes(e.when.weapon)) return `unknown weapon gate "${e.when.weapon}"`;
  if (e.when && e.when.shield !== undefined && !['none', 'any'].includes(e.when.shield)) return `unknown shield gate "${e.when.shield}"`;
  if (e.kind === 'toggle' && e.scope !== undefined && !['roll', 'turn', 'sticky'].includes(e.scope)) return 'toggle scope must be roll, turn or sticky';
  return null;
}
export function validateFeature(f) {
  if (!f || typeof f.id !== 'string' || !f.id) return 'feature needs an id';
  if (typeof f.name !== 'string' || !f.name) return `${f.id}: needs a name`;
  if (!Array.isArray(f.effects)) return `${f.id}: effects must be a list`;
  for (const [i, e] of f.effects.entries()) { const bad = validateEffect(e); if (bad) return `${f.id} effect ${i}: ${bad}`; }
  return null;
}

/* ---- the built-in features: the five hand-coded traits, as data (behaviour identical to the old TRAITS table) ---- */
export const FEATURES = {
  'halfling-lucky': { id: 'halfling-lucky', name: 'Halfling Lucky', source: 'Species', requires: { species: 'halfling' }, summary: 'When you roll a 1 on a d20 for an attack, check or save, reroll the die and use the new roll.', note: 'Lucky: a natural 1 is rerolled',
    effects: [{ kind: 'reroll', on: ['attack', 'check', 'save'], die: 'd20', at: '1' }] },
  'feral-instinct': { id: 'feral-instinct', name: 'Feral Instinct', source: 'Barbarian', requires: { class: 'barbarian' }, summary: 'Barbarian: you have advantage on initiative rolls.', note: 'Feral Instinct: advantage on initiative',
    effects: [{ kind: 'adv', on: ['initiative'] }] },
  rage: { id: 'rage', name: 'Rage', source: 'Barbarian', requires: { class: 'barbarian' }, toggle: true, summary: 'Barbarian, while raging (switch it on in the sheet): advantage on Strength checks and Strength saving throws.', note: 'Rage: advantage on Strength',
    effects: [{ kind: 'toggle', id: 'rage', label: 'Rage', scope: 'sticky' }, { kind: 'adv', on: ['check', 'save'], when: { toggle: 'rage', ability: ['str'] } },
      { kind: 'bonus', on: ['damage'], value: '2+min(1,floor(level/9))+min(1,floor(level/16))', when: { toggle: 'rage', ability: ['str'] }, note: 'Rage: bonus damage with a Strength weapon' }] },
  'reckless-attack': { id: 'reckless-attack', name: 'Reckless Attack', source: 'Barbarian', requires: { class: 'barbarian' }, toggle: true, summary: 'Barbarian: advantage on your Strength melee attacks this turn; attacks against you have advantage until your next turn. Clears when the tracker moves on.', note: 'Reckless Attack: advantage on Strength attacks (attacks against you have advantage)',
    effects: [{ kind: 'toggle', id: 'reckless-attack', label: 'Reckless', scope: 'turn' }, { kind: 'adv', on: ['attack'], when: { toggle: 'reckless-attack', ability: ['str'] } }] },
  'unarmored-defense-barbarian': { id: 'unarmored-defense-barbarian', name: 'Unarmored Defense (Barbarian)', source: 'Barbarian', requires: { class: 'barbarian' }, summary: 'Barbarian, wearing no armor: AC is 10 + Dexterity + Constitution (a shield still counts).', note: 'Unarmored Defense: 10 + Dex + Con',
    effects: [{ kind: 'ac', base: '10+dex+con', when: { armor: 'none' } }] },
  'unarmored-defense-monk': { id: 'unarmored-defense-monk', name: 'Unarmored Defense (Monk)', source: 'Monk', requires: { class: 'monk' }, summary: 'Monk, wearing no armor and no shield: AC is 10 + Dexterity + Wisdom.', note: 'Unarmored Defense: 10 + Dex + Wis',
    effects: [{ kind: 'ac', base: '10+dex+wis', when: { armor: 'none', shield: 'none' } }] },
  'style-archery': { id: 'style-archery', name: 'Fighting Style: Archery', source: 'Fighting style', requires: { class: ['fighter', 'ranger'] }, summary: 'You gain +2 to attack rolls you make with ranged weapons.', note: 'Archery: +2 to ranged attacks',
    effects: [{ kind: 'bonus', on: ['attack'], value: '2', when: { weapon: 'ranged' } }] },
  'style-defense': { id: 'style-defense', name: 'Fighting Style: Defense', source: 'Fighting style', requires: { class: ['fighter', 'paladin', 'ranger'] }, summary: 'While you are wearing armor, you gain +1 to AC.', note: 'Defense: +1 AC in armor',
    effects: [{ kind: 'ac', bonus: '1', when: { armor: 'any' } }] },
  'style-dueling': { id: 'style-dueling', name: 'Fighting Style: Dueling', source: 'Fighting style', requires: { class: ['fighter', 'paladin', 'ranger'] }, summary: 'When you wield a melee weapon in one hand and no other weapons, you gain +2 to damage rolls with it.', note: 'Dueling: +2 damage',
    effects: [{ kind: 'bonus', on: ['damage'], value: '2', when: { weapon: 'one-handed' } }] },
  'style-gwf': { id: 'style-gwf', name: 'Fighting Style: Great Weapon Fighting', source: 'Fighting style', requires: { class: ['fighter', 'paladin'] }, summary: 'When you roll a 1 or 2 on a damage die with a two-handed melee weapon, you can reroll the die and must use the new roll.', note: 'Great Weapon Fighting: reroll 1s and 2s',
    effects: [{ kind: 'reroll', on: ['damage'], die: 'damage', at: '<=2', when: { weapon: 'two-handed' } }] },
  'style-protection': { id: 'style-protection', name: 'Fighting Style: Protection', source: 'Fighting style', requires: { class: ['fighter', 'paladin'] }, summary: 'With a shield, use your reaction to impose disadvantage on an attack against a creature next to you.', note: 'Protection: a reaction on an ally\'s attack',
    effects: [{ kind: 'note', text: 'Reaction: impose disadvantage on an attack against an adjacent ally (you need a shield).' }] },
  'style-twf': { id: 'style-twf', name: 'Fighting Style: Two-Weapon Fighting', source: 'Fighting style', requires: { class: ['fighter', 'ranger'] }, summary: 'When you fight with two weapons, you add your ability modifier to the damage of the second attack.', note: 'Two-Weapon Fighting: off-hand keeps the modifier',
    effects: [{ kind: 'note', text: 'Off-hand damage keeps your ability modifier.' }] },
  'disciple-of-life': { id: 'disciple-of-life', name: 'Disciple of Life', source: 'Cleric (Life domain)', requires: { class: 'cleric' }, summary: 'Healing spells you cast with a spell slot restore an extra 2 + the spell\'s level hit points.', note: 'Disciple of Life: extra healing',
    effects: [{ kind: 'note', text: 'Healing rows add 2 + the spell level.' }] },
  'empowered-evocation': { id: 'empowered-evocation', name: 'Empowered Evocation', source: 'Wizard (Evocation)', requires: { class: 'wizard' }, summary: 'Add your Intelligence modifier to one damage roll of any wizard evocation spell you cast.', note: 'Empowered Evocation: + Int to damage',
    effects: [{ kind: 'note', text: 'Evocation damage rows add your Intelligence modifier (apply it to one roll per spell).' }] },
  alert: { id: 'alert', name: 'Alert', source: 'House (not SRD 5.1)', summary: 'Feat: +5 to initiative.', note: 'Alert: +5 to initiative',
    effects: [{ kind: 'bonus', on: ['initiative'], value: '5' }] },
  'jack-of-all-trades': { id: 'jack-of-all-trades', name: 'Jack of All Trades', source: 'Bard', requires: { class: 'bard' }, summary: 'Bard: add half your proficiency bonus (rounded down) to any skill check you are not proficient in.', note: 'Jack of All Trades: half proficiency added',
    effects: [{ kind: 'prof', what: 'untrained', rank: 0.5 }] },
};

/* Switches anyone can receive from someone else's spell (no feature needed): they sit on every sheet, inert until switched on. Bless and Bane last while concentration holds (sticky); Guidance is used up by the next check (roll). */
export const UNIVERSAL = {
  bless: { id: 'bless', name: 'Bless', source: 'Spell (cast on you)', toggle: true, summary: 'Bless: add 1d4 to your attack rolls and saving throws while it lasts.', note: 'Bless: +1d4',
    effects: [{ kind: 'toggle', id: 'bless', label: 'Bless', scope: 'sticky' }, { kind: 'dice', on: ['attack', 'save'], die: 'd4', sign: 1, when: { toggle: 'bless' } }] },
  bane: { id: 'bane', name: 'Bane', source: 'Spell (cast on you)', toggle: true, summary: 'Bane: subtract 1d4 from your attack rolls and saving throws while it lasts.', note: 'Bane: -1d4',
    effects: [{ kind: 'toggle', id: 'bane', label: 'Bane', scope: 'sticky' }, { kind: 'dice', on: ['attack', 'save'], die: 'd4', sign: -1, when: { toggle: 'bane' } }] },
  'mage-armor': { id: 'mage-armor', name: 'Mage Armor', source: 'Spell (cast on you)', toggle: true, summary: 'Mage Armor: with no armor on, your AC is 13 + Dexterity for 8 hours.', note: 'Mage Armor: 13 + Dex',
    effects: [{ kind: 'toggle', id: 'mage-armor', label: 'Mage Armor', scope: 'sticky' }, { kind: 'ac', base: '13+dex', when: { toggle: 'mage-armor', armor: 'none' } }] },
  guidance: { id: 'guidance', name: 'Guidance', source: 'Spell (cast on you)', toggle: true, summary: 'Guidance: add 1d4 to one ability check; used up by the next check.', note: 'Guidance: +1d4',
    effects: [{ kind: 'toggle', id: 'guidance', label: 'Guidance', scope: 'roll' }, { kind: 'dice', on: ['check'], die: 'd4', sign: 1, when: { toggle: 'guidance' } }] },
};

/* MD-52: switches a feature of one's own puts on at the table (the pool is spent there). On no sheet until it is on. */
const HELD = {
  'sacred-weapon': { id: 'sacred-weapon', name: 'Sacred Weapon', note: 'Sacred Weapon: + Charisma to hit', effects: [{ kind: 'toggle', id: 'sacred-weapon', label: 'Sacred Weapon', scope: 'sticky' }, { kind: 'bonus', on: ['attack'], value: 'max(1,cha)', when: { toggle: 'sacred-weapon', unspelled: true } }] },
};

/** Formula context for a character: ability modifiers, prof, level (class columns arrive with the class tables). */
export function ctxOf(ch) { const c = { prof: profOf(ch), level: levelOf(ch), classLevel: levelOf(ch) }; for (const a of ABILITIES) c[a] = modOf(ch, a); for (const [k, v] of Object.entries(classColsOf(ch))) c['col.' + k] = v; return c; }

/** A static effect depends on nothing the player switches (no toggle or offer gate): it is part of the sheet number. Everything else is applied in resolveRoll. */
export const isStatic = e => !(e.when && (e.when.toggle !== undefined || e.when.offer !== undefined)) && e.kind !== 'adv' && e.kind !== 'dis' && e.kind !== 'reroll' && e.kind !== 'dice' && e.kind !== 'min';

/** The effects of a character: its features' effects, each tagged with where it came from, with formulas evaluated. `table` defaults to the built-in features. */
export function effectsOf(ch, table = FEATURES) {
  const out = [], ctx = ch ? ctxOf(ch) : {};
  // pack features the character has by class, level, subclass, species, background and feats (rules.js); a hand-picked trait with the same meaning wins
  const picked = ch ? ch.traits || [] : [], derived = ch ? featureIdsOf(ch).filter(id => !(id === 'lucky' && picked.includes('halfling-lucky'))) : [];
  const packFx = id => { const f = RULES.features[id]; return f && Array.isArray(f.effects) && f.effects.length ? { name: f.name, note: '', effects: f.effects } : null; };
  const feats = (ch ? [...new Set([...Object.keys(UNIVERSAL), ...picked, ...derived, ...Object.keys(HELD).filter(id => (ch.active || {})[id])])] : []).map(id => [id, table[id] || UNIVERSAL[id] || HELD[id] || packFx(id)]);
  if (ch) for (const { it, m } of activeItems(ch)) feats.push(['item:' + it.id, { name: it.name, note: `${it.name}: ${m.note}`, effects: m.effects }]);   // magic items count like features while they are equipped (and attuned)
  for (const [id, f] of feats) {
    if (!f) continue;
    for (const e of f.effects) {
      const x = { ...e, src: f.name, featureId: id, note: e.note || f.note };
      if (e.kind === 'dice' && e.count !== undefined) { try { x.n = Math.max(0, evalFormula(e.count, ctx)); } catch { continue; } }
      if (e.kind === 'crit' && e.extra !== undefined) { try { x.n = Math.max(0, evalFormula(e.extra, ctx)); } catch { continue; } }
      if (e.kind === 'bonus') { try { x.amount = evalFormula(e.value, ctx); } catch { continue; } }
      out.push(x);
    }
  }
  return out;
}
