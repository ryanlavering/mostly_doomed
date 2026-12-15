// Rules as data (v5.0 slice 1, docs/design/v5-roll-features.md): a feature is {id, name, source, summary, note, requires?, toggle?, effects:[...]}.
// Effects are the only thing the code interprets, from a closed vocabulary; text is advisory. Pure: no DOM, no app state.
// Slice 1 builds the validator, the formula evaluator, the built-in features (the five hand-coded traits, ported) and effectsOf/isStatic.
import { levelOf, profOf, modOf, ABILITIES } from './characters.js';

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
  if (e.kind === 'prof' && typeof e.what !== 'string') return 'prof needs "what"';
  if (e.kind === 'toggle' && (typeof e.id !== 'string' || !e.id)) return 'toggle needs an id';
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
    effects: [{ kind: 'toggle', id: 'rage', label: 'Rage', scope: 'sticky' }, { kind: 'adv', on: ['check', 'save'], when: { toggle: 'rage', ability: ['str'] } }] },
  alert: { id: 'alert', name: 'Alert', source: 'House (not SRD 5.1)', summary: 'Feat: +5 to initiative.', note: 'Alert: +5 to initiative',
    effects: [{ kind: 'bonus', on: ['initiative'], value: '5' }] },
  'jack-of-all-trades': { id: 'jack-of-all-trades', name: 'Jack of All Trades', source: 'Bard', requires: { class: 'bard' }, summary: 'Bard: add half your proficiency bonus (rounded down) to any skill check you are not proficient in.', note: 'Jack of All Trades: half proficiency added',
    effects: [{ kind: 'prof', what: 'untrained', rank: 0.5 }] },
};

/** Formula context for a character: ability modifiers, prof, level (class columns arrive with the class tables). */
export function ctxOf(ch) { const c = { prof: profOf(ch), level: levelOf(ch), classLevel: levelOf(ch) }; for (const a of ABILITIES) c[a] = modOf(ch, a); return c; }

/** A static effect depends on nothing the player switches (no toggle or offer gate): it is part of the sheet number. Everything else is applied in resolveRoll. */
export const isStatic = e => !(e.when && (e.when.toggle !== undefined || e.when.offer !== undefined)) && e.kind !== 'adv' && e.kind !== 'dis' && e.kind !== 'reroll' && e.kind !== 'dice' && e.kind !== 'min';

/** The effects of a character: its features' effects, each tagged with where it came from, with formulas evaluated. `table` defaults to the built-in features. */
export function effectsOf(ch, table = FEATURES) {
  const out = [], ctx = ch ? ctxOf(ch) : {};
  for (const id of (ch && ch.traits) || []) {
    const f = table[id]; if (!f) continue;
    for (const e of f.effects) {
      const x = { ...e, src: f.name, featureId: id, note: f.note };
      if (e.kind === 'bonus') { try { x.amount = evalFormula(e.value, ctx); } catch { continue; } }
      out.push(x);
    }
  }
  return out;
}
