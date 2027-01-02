// Characters in the bag (spike, docs/design/characters-spike.md): the 5e sheet table, derived numbers, validation and generated sheet rolls.
// Pure: no DOM, no app state, no imports, so it runs in node and in the page. A character is stored as typed; every derived number is computed here and never saved.

import { DEFAULT_RULES } from './rulesets/default.js';
import { cleanPurse, purseEmpty } from './economy.js';
import { effectsOf, isStatic } from './effects.js';
import { armorRollEffects } from './armor.js';
import { bonusOf } from './magicitems.js';
import { itemRollEffects } from './magicitems.js';
import { hasFeature, grantsOf } from './rules.js';
import { grantedSpells } from './spellgrants.js';
import { wieldOf, weaponAbility, trainedWith, styleFx, martialDie } from './weapons.js';
import { ABILITIES as _ABILITIES, isInt, scoreOf as _scoreOf, abilityMod as _abilityMod, modOf as _modOf, profFor as _profFor, levelOf as _levelOf, profOf as _profOf } from './sheetmath.js';
/* the pure derived-number helpers live in sheetmath.js so effects.js can use them without an import cycle; src/ modules may not re-export, so these are thin declarations */
export const ABILITIES = _ABILITIES;
export const scoreOf = _scoreOf;
export const abilityMod = _abilityMod;
export const modOf = _modOf;
export const profFor = _profFor;
export const levelOf = _levelOf;
export const profOf = _profOf;
export const ABILITY_NAMES = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
export const ALIGNMENTS = ['lg', 'ng', 'cg', 'ln', 'n', 'cn', 'le', 'ne', 'ce'];   // grid order: law to chaos across, good to evil down
export const ALIGNMENT_NAMES = { lg: 'Lawful good', ng: 'Neutral good', cg: 'Chaotic good', ln: 'Lawful neutral', n: 'True neutral', cn: 'Chaotic neutral', le: 'Lawful evil', ne: 'Neutral evil', ce: 'Chaotic evil' };
export const ALIGNMENT_LINES = {
  lg: 'Does the right thing by the rules and by honour.', ng: 'Does the most good they can, rules or no rules.', cg: "Follows their conscience and doesn't much care what the rules say about it.",
  ln: 'Lives by a code, tradition or law, not by good or evil.', n: 'Keeps balance and stays out of causes.', cn: 'Free spirit who answers to nobody, for better or worse.',
  le: 'Uses order and rules to get what they want.', ne: 'Takes what they can; no loyalty beyond themselves.', ce: 'Destroys and takes on impulse; no limits.' };
import { cleanConds } from './dmkit.js';
import { PF2_SHEET } from './rulesets/pf2/sheet.js';
export const ITEM_TYPES = ['ranged', 'melee', 'twohand', 'shield', 'potion', 'jewelry', 'armor', 'helmet', 'gloves', 'pouch', 'scroll', 'food', 'tool', 'generic'];
export const HIT_DICE = [4, 6, 8, 10, 12];
export const LIMITS = { name: 80, text: 20000, itemNotes: 2000, items: 300, log: 1000, traits: 20, itemName: 80, churn: 200 };
// MD-21: the lines a fight writes by the hundred. Only the newest of these are kept; notes, levels, XP, coins, items and rests stay.
const CHURN = new Set(['roll', 'hp', 'cond', 'conc', 'death', 'slot', 'pool']);
export function trimLog(log) {
  let n = log.reduce((t, e) => t + (CHURN.has(e.type) ? 1 : 0), 0) - LIMITS.churn;
  return (n > 0 ? log.filter(e => !(CHURN.has(e.type) && n-- > 0)) : log).slice(-LIMITS.log);
}

const SKILLS_5E = { acrobatics: 'dex', 'animal handling': 'wis', arcana: 'int', athletics: 'str', deception: 'cha', history: 'int', insight: 'wis', intimidation: 'cha', investigation: 'int', medicine: 'wis',
  nature: 'int', perception: 'wis', performance: 'cha', persuasion: 'cha', religion: 'int', 'sleight of hand': 'dex', stealth: 'dex', survival: 'wis' };
// XP needed to reach level n+1 is XP_5E[n]; level 1 starts at 0 (5e SRD table).
const XP_5E = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
export const ASI_LEVELS_5E = [4, 8, 12, 16, 19];

/** The rule set of a character, or a table, that does not say (docs/design/rule-sets.md). */
export { DEFAULT_RULES };
export const rulesOf = x => (x && x.system) || DEFAULT_RULES;
export const SHEETS = { '5e': { name: 'Dungeons & Dragons 5e', abilities: ABILITIES, skills: SKILLS_5E, saves: ABILITIES, xp: XP_5E, maxLevel: 20, asiLevels: ASI_LEVELS_5E } };
/* Standard 5e class rules (owner 2026-12-11, "Standard rules" switch): hit die, the two saves the class fixes, and how many skills come from which list.
   skills:null means any skill. Background and species add a little more, so the rules allow BACKGROUND_EXTRA skills from outside the class list and one extra save. */
const ALLSK = null;
export const CLASS_RULES = {
  Barbarian: { die: 12, saves: ['str', 'con'], pick: 2, skills: ['animal handling', 'athletics', 'intimidation', 'nature', 'perception', 'survival'] },
  Bard: { die: 8, saves: ['dex', 'cha'], pick: 3, skills: ALLSK },
  Cleric: { die: 8, saves: ['wis', 'cha'], pick: 2, skills: ['history', 'insight', 'medicine', 'persuasion', 'religion'] },
  Druid: { die: 8, saves: ['int', 'wis'], pick: 2, skills: ['arcana', 'animal handling', 'insight', 'medicine', 'nature', 'perception', 'religion', 'survival'] },
  Fighter: { die: 10, saves: ['str', 'con'], pick: 2, skills: ['acrobatics', 'animal handling', 'athletics', 'history', 'insight', 'intimidation', 'perception', 'survival'] },
  Monk: { die: 8, saves: ['str', 'dex'], pick: 2, skills: ['acrobatics', 'athletics', 'history', 'insight', 'religion', 'stealth'] },
  Paladin: { die: 10, saves: ['wis', 'cha'], pick: 2, skills: ['athletics', 'insight', 'intimidation', 'medicine', 'persuasion', 'religion'] },
  Ranger: { die: 10, saves: ['str', 'dex'], pick: 3, skills: ['animal handling', 'athletics', 'insight', 'investigation', 'nature', 'perception', 'stealth', 'survival'] },
  Rogue: { die: 8, saves: ['dex', 'int'], pick: 4, skills: ['acrobatics', 'athletics', 'deception', 'insight', 'intimidation', 'investigation', 'perception', 'performance', 'persuasion', 'sleight of hand', 'stealth'] },
  Sorcerer: { die: 6, saves: ['con', 'cha'], pick: 2, skills: ['arcana', 'deception', 'insight', 'intimidation', 'persuasion', 'religion'] },
  Warlock: { die: 8, saves: ['wis', 'cha'], pick: 2, skills: ['arcana', 'deception', 'history', 'intimidation', 'investigation', 'nature', 'religion'] },
  Wizard: { die: 6, saves: ['int', 'wis'], pick: 2, skills: ['arcana', 'history', 'insight', 'investigation', 'medicine', 'religion'] },
  Artificer: { die: 8, saves: ['con', 'int'], pick: 2, skills: ['arcana', 'history', 'investigation', 'medicine', 'nature', 'perception', 'sleight of hand'] },
};
export const BACKGROUND_EXTRA = 2;
export const SAVE_EXTRA = 1;
/* Everything a rules system supplies lives on its SHEETS entry; the UI and the pure functions read it through sheetOf(ch), so another system (Pathfinder 2e, ...) is a new entry,
   not a rewrite. Keys: abilities, skills (name -> ability), saves, xp table, maxLevel, asiLevels, hitDice, hpAbility (the ability added to HP per level), classes (CLASS_RULES shape),
   species, backgrounds (suggestion lists, write-in always allowed), extraSkills / extraSaves (what a background or race may add outside the class rules). */
Object.assign(SHEETS['5e'], {
  hitDice: HIT_DICE, hpAbility: 'con', classes: CLASS_RULES, extraSkills: BACKGROUND_EXTRA, extraSaves: SAVE_EXTRA,
  species: ['Aasimar', 'Dragonborn', 'Dwarf', 'Elf', 'Gnome', 'Goliath', 'Halfling', 'Human', 'Orc', 'Tiefling', 'Half-Elf', 'Half-Orc'],
  backgrounds: ['Acolyte', 'Artisan', 'Charlatan', 'Criminal', 'Entertainer', 'Farmer', 'Folk Hero', 'Guard', 'Guide', 'Hermit', 'Merchant', 'Noble', 'Outlander', 'Sage', 'Sailor', 'Scribe', 'Soldier', 'Urchin', 'Wayfarer'],
});
/** A deliberately tiny second rules system, for trying a mechanic in isolation (shown only with ?debug, see enableDebugSystems). Not meant to match any real game. */
export const TOY_SHEET = { name: 'Toy system (debug)', abilities: ['str', 'dex', 'con', 'int', 'wis', 'cha'], skills: { fixing: 'int', hiding: 'dex', hauling: 'str', noticing: 'wis' }, saves: ['dex', 'wis'], xp: [0, 100, 300, 600], maxLevel: 4, asiLevels: [],
  hitDice: [6], hpAbility: 'dex', hpPerLevel: 6,   // flat HP per level, no hit die to roll
  rankNames: ['untrained', 'trained', 'expert', 'master'], rankBonus: (ch, r) => r ? levelOf(ch) + 2 * r : 0,   // ranks 0-3; trained and up add level + 2 per rank, like Pathfinder 2e
  initiative: ch => ({ label: 'Initiative (Noticing)', ability: 'wis', bonus: skillBonus(ch, 'noticing') }),   // initiative rolls a skill, not Dex
  classes: { Tinker: { die: 6, saves: ['dex', 'wis'], pick: 1, skills: ['fixing', 'hiding'] } }, extraSkills: 0, extraSaves: 0, species: ['Gnome', 'Robot'], backgrounds: [] };
SHEETS.pf2 = PF2_SHEET;   // MD-117: known, but offered nowhere yet (`draft`)
export function enableDebugSystems() { SHEETS.toy = TOY_SHEET; }
/** The rules for a class name (any capitalisation), or null for a write-in class. */
export const classRules = (name, system = '5e') => { const sh = SHEETS[system] || SHEETS['5e'], tbl = sh.classes || {}, k = Object.keys(tbl).find(n => n.toLowerCase() === String(name || '').trim().toLowerCase()); return k ? { ...tbl[k], extraSkills: sh.extraSkills ?? 0, extraSaves: sh.extraSaves ?? 0 } : null; };
/** Check proficiencies against a class's rules. skills: {name: 1|2}, saves: [ab]. Returns counts and the problems as plain sentences (empty = fine). */
export function proficiencyReport(rules, skills, saves) {
  const picked = Object.keys(skills || {}).filter(k => skills[k]), inList = k => !rules.skills || rules.skills.includes(k);
  const outside = picked.filter(k => !inList(k)).length, xs = rules.extraSkills ?? BACKGROUND_EXTRA, xv = rules.extraSaves ?? SAVE_EXTRA, limit = rules.pick + xs, problems = [];
  if (outside > xs) problems.push(`${outside} skills are outside the class list (up to ${xs} can come from a background)`);
  if (picked.length > limit) problems.push(`${picked.length} skills chosen, ${limit} allowed (${rules.pick} from the class, ${xs} from a background)`);
  const extraSaves = (saves || []).filter(a => !rules.saves.includes(a)).length, missing = rules.saves.filter(a => !(saves || []).includes(a));
  if (missing.length) problems.push(`the class saves ${missing.join(' and ')} should be on`);
  if (extraSaves > xv) problems.push(`${extraSaves} extra saves (${xv} can come from a race or feat)`);
  return { picked: picked.length, outside, limit, extraSaves, problems };
}
const sheetOf = ch => SHEETS[(ch && ch.system) || '5e'] || SHEETS['5e'];

/* uses: a count, or null for durable (unlimited). A missing value reads as durable; a broken one reads as 0 so a damaged file never hands out unlimited use. */
const cleanUses = u => (u === undefined || u === null) ? null : isInt(u, 0, 9999) ? u : 0;

/* ---- derived numbers ---- */
/** Level that a total XP reaches. */
export function levelForXp(xp, system = '5e') { const t = sheetOf({ system }).xp; let l = 1; for (let i = 1; i < t.length; i++) if (xp >= t[i]) l = i + 1; return l; }
/** XP needed for the next level, or null at the top. */
export function xpForNext(ch) { const t = sheetOf(ch).xp, l = levelOf(ch); return l >= t.length ? null : t[l]; }
export const levelUpReady = ch => !!ch && !(ch.system && !SHEETS[ch.system]) && typeof ch.xp === 'number' && levelForXp(ch.xp, ch.system || '5e') > levelOf(ch);
/** A skill's proficiency rank: 0 = untrained; 5e has 1 = proficient, 2 = expertise; a system with more ranks lists them in rankNames (index = rank). */
export const rankMax = ch => ((sheetOf(ch).rankNames || ['', 'proficient', 'expert']).length - 1);
export const skillLevel = (ch, skill) => { const v = ch && ch.proficient && ch.proficient.skills && ch.proficient.skills[skill], own = Number.isInteger(v) && v > 0 ? Math.min(v, rankMax(ch)) : 0; const floor = sheetOf(ch).skillFloor; return Math.max(own, floor ? floor(ch, skill) : 0) || (ch && grantsOf(ch).skills.includes(skill) ? 1 : 0); };   /* slice 7: a feature or background can hand out the proficiency */
/** What a rank adds to a roll: the system's rankBonus(ch, rank), else rank times the proficiency bonus (5e). */
export const rankBonus = (ch, rank) => { const f = sheetOf(ch).rankBonus; return f ? f(ch, rank) : rank * profOf(ch); };
export const saveProficient = (ch, ab) => !!(ch && ((ch.proficient && Array.isArray(ch.proficient.saves) && ch.proficient.saves.includes(ab)) || grantsOf(ch).saves.includes(ab)));
export const skillBonus = (ch, skill) => modOf(ch, sheetOf(ch).skills[skill]) + rankBonus(ch, skillLevel(ch, skill));
export const saveBonus = (ch, ab) => modOf(ch, ab) + (sheetOf(ch).saveRank ? rankBonus(ch, sheetOf(ch).saveRank(ch, ab)) : saveProficient(ch, ab) ? rankBonus(ch, 1) : 0);
export const passivePerception = ch => 10 + skillBonus(ch, 'perception');
/** The initiative row of a system: 5e adds Dex; a system may roll a skill instead (initiative(ch) returns {label, ability, bonus}). */
export const initiativeRow = ch => { const f = sheetOf(ch).initiative; return f ? f(ch) : { label: 'Initiative', ability: 'dex', bonus: modOf(ch, 'dex') }; };
export const initiativeBonus = ch => initiativeRow(ch).bonus;

/* ---- stage 5: hit points and level-up (pure) ---- */
const conMod = ch => modOf(ch, sheetOf(ch).hpAbility || 'con');   // the ability a system adds to HP per level
const hitDiceOf = ch => sheetOf(ch).hitDice || HIT_DICE;
/** The fixed HP a level gives in a system without hit dice (a number, or by class), or 0. */
export const flatHpOf = ch => { const f = ch && sheetOf(ch).hpPerLevel; return (typeof f === 'function' ? f(ch) : f) || 0; };
const avgDie = d => Math.floor(d / 2) + 1;   // the 5e fixed hit-die value: d8 gives 5
/** What 5e would give for max HP: the first level takes the die maximum, every later level the average (or a roll), plus Con each level. null without a hit die. */
export function hpGuide(ch) {
  const flat = flatHpOf(ch), lv = levelOf(ch), c = conMod(ch);
  if (flat) { const once = sheetOf(ch).hpOnce ? sheetOf(ch).hpOnce(ch) : 0; return { first: once + flat + c, perLevel: flat + c, total: once + lv * Math.max(1, flat + c) }; }   // once: what the ancestry gives
  const d = ch && ch.hitDie; if (!hitDiceOf(ch).includes(d)) return null;
  return { first: d + c, perLevel: avgDie(d) + c, total: Math.max(1, d + c) + (lv - 1) * Math.max(1, avgDie(d) + c) };
}
/** Damage (n < 0) or healing (n > 0), or set an exact value. Current HP stays between 0 and max; temp HP is not modelled. Returns {ok, hp:{max,cur}, change} or {error}. */
export function changeHp(ch, kind, n) {
  if (!ch || !ch.hp) return { error: 'no hit points set' };
  if (!Number.isInteger(n) || n < 0 || n > 9999) return { error: 'amount must be a whole number, 0 or more' };
  const max = ch.hp.max, cur = ch.hp.cur ?? max;
  const next = kind === 'damage' ? cur - n : kind === 'heal' ? cur + n : kind === 'set' ? n : NaN;
  if (Number.isNaN(next)) return { error: 'kind must be damage, heal or set' };
  const to = Math.max(0, Math.min(max, next));
  return { ok: true, hp: { max, cur: to }, change: to - cur };
}
/* Death saves (5e SRD): at 0 HP a roll of 10+ is a success, under 10 a failure, a natural 1 two failures, a natural 20 brings you back at 1 HP. Three of either ends it (stable / dead). Damage at 0 HP adds a failure (a crit two) and breaks stability; any healing clears the tally. Stored as ch.death = {s, f, stable}, absent when empty. */
const clamp3 = v => Number.isInteger(v) ? Math.max(0, Math.min(3, v)) : 0;
export function deathOf(ch) { const d = (ch && ch.death) || {}, s = clamp3(d.s), f = clamp3(d.f); return { s, f, dead: f >= 3, stable: f < 3 && (s >= 3 || !!d.stable) }; }
export const atZeroHp = ch => !!(ch && ch.hp && (ch.hp.cur ?? ch.hp.max) === 0);
/** One death save. nat = the natural d20, total = the whole roll. Returns {death, outcome: success|fail|crit-fail|stable|dead|revive} or {error}. */
export function deathSave(ch, nat, total = nat) {
  const d = deathOf(ch); if (d.dead) return { error: 'already dead' }; if (d.stable) return { error: 'already stable' };
  if (nat === 20) return { death: { s: 0, f: 0, stable: false }, outcome: 'revive' };
  let { s, f } = d, outcome;
  if (nat === 1) { f += 2; outcome = 'crit-fail'; } else if (total >= 10) { s += 1; outcome = 'success'; } else { f += 1; outcome = 'fail'; }
  s = Math.min(3, s); f = Math.min(3, f); const stable = s >= 3 && f < 3;
  return { death: { s, f, stable }, outcome: f >= 3 ? 'dead' : stable ? 'stable' : outcome };
}
/** Damage taken while already at 0 HP: a failure (two for a crit), and a stable character is unstable again. */
export function deathDamage(ch, crit = false) { const d = deathOf(ch), f = Math.min(3, d.f + (crit ? 2 : 1)); return { s: d.s, f, stable: false }; }
export function deathText(d) { return d.dead ? 'dead' : d.stable ? 'stable' : `${d.s} ${d.s === 1 ? 'success' : 'successes'}, ${d.f} ${d.f === 1 ? 'failure' : 'failures'}`; }
/** Level up by one. roll = the number rolled on the hit die, or null/undefined for the fixed average. Returns {ok, character, gain, level, asi, usedAverage} or {error}.
 *  Gain is the die plus the Con modifier, never under 1. Ability score increases at 4/8/12/16/19 are flagged (asi:true) but not applied: the player chooses. The input is not changed. */
export function levelUp(ch, roll) {
  if (!ch) return { error: 'no character' };
  const sh0 = sheetOf(ch), flat = flatHpOf(ch);   // a system with a fixed HP per level has no hit die to roll
  const d = ch.hitDie; if (!flat && !hitDiceOf(ch).includes(d)) return { error: 'set a hit die first' };
  if (!ch.hp) return { error: 'set max HP first' };
  const lv = levelOf(ch), sh = sh0; if (lv >= sh.maxLevel) return { error: `already level ${sh.maxLevel}` };
  if (flat) { const gain = Math.max(1, flat + conMod(ch)), out = structuredClone(ch); out.level = lv + 1; out.hp = { max: ch.hp.max + gain, cur: (ch.hp.cur ?? ch.hp.max) + gain };
    return { ok: true, character: out, gain, level: lv + 1, asi: sh.asiLevels.includes(lv + 1), usedAverage: true, flat: true }; }
  const avg = roll === null || roll === undefined; if (!avg && !isInt(roll, 1, d)) return { error: `the roll must be 1 to ${d}` };
  const gain = Math.max(1, (avg ? avgDie(d) : roll) + conMod(ch)), out = structuredClone(ch);
  out.level = lv + 1; out.hp = { max: ch.hp.max + gain, cur: (ch.hp.cur ?? ch.hp.max) + gain };
  return { ok: true, character: out, gain, level: lv + 1, asi: sh.asiLevels.includes(lv + 1), usedAverage: avg };
}
/** Ability score increase: picks is {ability: points}, two points in all (+2 to one score or +1 to two). A base score never goes past 20. Returns {ok, character, changes} or {error}; the input is not changed. */
export function applyAsi(ch, picks) {
  const sh = sheetOf(ch), keys = Object.keys(picks || {}).filter(k => picks[k]);
  if (!keys.length || keys.some(k => !sh.abilities.includes(k))) return { error: 'pick an ability' };
  if (keys.some(k => !isInt(picks[k], 1, 2)) || keys.reduce((n, k) => n + picks[k], 0) !== 2) return { error: 'spend exactly 2 points: +2 to one score or +1 to two' };
  const out = structuredClone(ch); out.stats = { ...(out.stats || {}) };
  for (const k of keys) {
    const v = out.stats[k], base = (typeof v === 'number' ? v : v && typeof v === 'object' ? +v.base || 0 : 10);
    if (base + picks[k] > 20) return { error: `${k.toUpperCase()} cannot go past 20` };
    out.stats[k] = typeof v === 'object' && v ? { ...v, base: base + picks[k] } : base + picks[k];
  }
  return { ok: true, character: out, changes: keys.map(k => `${k.toUpperCase()} +${picks[k]}`) };
}
/** The value of a stat name used in a roll ("dex", "prof", "level"), or null when the name is not one of ours. */
export function statValue(ch, name) {
  if (ABILITIES.includes(name)) return modOf(ch, name);
  if (name === 'prof') return profOf(ch);
  if (name === 'level') return levelOf(ch);
  return null;
}
export const STAT_NAMES = [...ABILITIES, 'prof', 'level'];

/* ---- sheet rolls: generated, never stored ---- */
const fmtSigned = n => (n >= 0 ? '+' : '') + n;
export const signed = fmtSigned;
/** Rows the app builds from the stats. Each is one d20 plus a bonus; tags feed traits. Key is stable ("skill:stealth"). */
/** A weapon's damage row for the hand it was really used in (PD-370): the sheet guesses which of two light weapons is the off-hand one, the table knows. Any other row comes back unchanged. */
export function inHand(row, off) {
  const h = row && row.hand; if (!h || !h.mod || h.off === !!off) return row;
  const an = ABILITY_NAMES[row.ability] || row.ability;
  return off ? { ...row, hand: { ...h, off: true }, bonus: row.bonus - h.mod, parts: [{ src: 'Off-hand: no ability modifier', value: 0 }, ...row.parts.slice(1)], notes: [{ trait: 'weapon', name: 'Off-hand', text: 'Off-hand attack: the ability modifier is not added to damage' }, ...row.notes] }
    : { ...row, hand: { ...h, off: false }, label: row.label.replace(' (off-hand)', ''), bonus: row.bonus + h.mod, parts: [{ src: an + ' modifier', value: h.mod }, ...row.parts.slice(1)], notes: row.notes.filter(n => n.name !== 'Off-hand') };
}
export function sheetRolls(ch, ref = null) {
  const rows = [], sh = sheetOf(ch);
  { const i = initiativeRow(ch); rows.push({ key: 'init', kind: 'INIT', label: i.label, tags: ['check', 'initiative'], ability: i.ability, bonus: i.bonus }); }
  for (const [skill, ab] of Object.entries(sh.skills).sort((a, b) => a[0].localeCompare(b[0])))
    rows.push({ key: 'skill:' + skill, kind: 'SKILL', label: skill.replace(/\b\w/g, c => c.toUpperCase()), tags: skillLevel(ch, skill) ? ['check', 'skill'] : ['check', 'skill', 'untrained'], ability: ab, bonus: skillBonus(ch, skill) });
  for (const ab of sh.abilities || ABILITIES) rows.push({ key: 'ability:' + ab, kind: 'CHECK', label: (ABILITY_NAMES[ab] || ab) + ' check', tags: ['check'], ability: ab, bonus: modOf(ch, ab) });   // round 10: a plain ability check (Rage and the like work on these)
  for (const ab of sh.saves) rows.push({ key: 'save:' + ab, kind: 'SAVE', label: ((sh.saveNames || {})[ab] || ab[0].toUpperCase() + ab.slice(1)) + ' save', tags: ['save'], ability: ab, bonus: saveBonus(ch, ab) });
  if (atZeroHp(ch) && (ch.system || '5e') === '5e' && !deathOf(ch).dead && !deathOf(ch).stable) rows.push({ key: 'death', kind: 'SAVE', label: 'Death save', tags: ['save', 'death'], ability: null, bonus: 0 });   // only at 0 HP
  /* v5.0: static effects (Alert, Jack of All Trades...) are part of the number on the row, with a `parts` breakdown that answers "why"; resolveRoll skips them for sheet rows (roll.sheet). */
  const fx = effectsOf(ch).filter(isStatic);
  for (const r of rows) {
    const parts = [];
    if (r.ability) parts.push({ src: (ABILITY_NAMES[r.ability] || r.ability) + ' modifier', value: modOf(ch, r.ability) });
    const rest = r.bonus - (r.ability ? modOf(ch, r.ability) : 0); if (rest) parts.push({ src: r.kind === 'SAVE' ? 'Proficiency' : 'Proficiency / expertise', value: rest });
    for (const e of fx) {
      if (e.kind === 'bonus' && e.on.some(t => r.tags.includes(t)) && !e.when && e.amount) { r.bonus += e.amount; parts.push({ src: e.src, value: e.amount }); }
      else if (e.kind === 'prof' && e.what === 'untrained' && r.tags.includes('untrained') && (!e.when || (e.when.ability && Object.keys(e.when).length === 1 && e.when.ability.includes(r.ability)))) { const v = (e.round === 'up' ? Math.ceil : Math.floor)(profOf(ch) * e.rank); if (v) { r.bonus += v; parts.push({ src: e.src, value: v }); } }
    }
    r.parts = parts;
  }
  for (const r of rows) r.terms = [{ count: 1, sides: 20, ...(ch && ch.design ? { design: ch.design } : {}) }];
  if (ref && ch && (ch.system || '5e') === '5e') rows.push(...refRows(ch, ref));
  if (ch && sh.rows) return [...rows, ...sh.rows(ch, ref)];   // a system with weapons of its own
  if (ch) for (const r of rows) { const afx = [...(ref && ref.armor ? armorRollEffects(ch, ref, r.key) : []), ...itemRollEffects(ch, r.key)]; if (afx.length) r.fx = afx; }   /* v5.0 slice 4: stealth and training disadvantage ride with the row; main.js hands them to resolveRoll */
  return rows;
}

/* Pack-backed rows (spike, DM kit packs): an equipped item named like a pack weapon gets attack and damage rows; an item named like a pack
 * spell (or "Scroll of <spell>") gets spell attack / damage rows. ref = { weapon(name), spell(name) } returning the pack record or null. */
const CAST_AB = { bard: 'cha', paladin: 'cha', sorcerer: 'cha', warlock: 'cha', cleric: 'wis', druid: 'wis', ranger: 'wis', wizard: 'int', artificer: 'int' };
/* Spell slots (SRD 5.1 class tables). Full casters, half casters (slots from level 2) and the Warlock's pact slots (all one level, back on a short rest). Third-casters are not in the SRD: type the slots in Edit. */
export const CASTER_KIND = { bard: 'full', cleric: 'full', druid: 'full', sorcerer: 'full', wizard: 'full', paladin: 'half', ranger: 'half', warlock: 'pact' };
const SLOTS_FULL = [[2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
const SLOTS_HALF = [[], [2], [3], [3], [4, 2], [4, 2], [4, 3], [4, 3], [4, 3, 2], [4, 3, 2], [4, 3, 3], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2]];
const PACT = [[1, 1], [2, 1], [2, 2], [2, 2], [2, 3], [2, 3], [2, 4], [2, 4], [2, 5], [2, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [4, 5], [4, 5], [4, 5], [4, 5]];   // [slots, their level] by character level
/* Movement (card .72): feet per turn. The species table is the SRD walking speed; a typed speed wins. Fly, swim and the like go in the free-text `moves` field. */
const SPECIES_SPEED = { human: 30, elf: 30, 'high elf': 30, 'wood elf': 35, dwarf: 25, 'hill dwarf': 25, 'mountain dwarf': 25, halfling: 25, 'lightfoot halfling': 25, 'stout halfling': 25, gnome: 25, 'half-elf': 30, 'half-orc': 30, tiefling: 30, dragonborn: 30 };
export const speedOf = ch => (ch && isInt(ch.speed, 0, 120)) ? ch.speed : ch && sheetOf(ch).speed ? sheetOf(ch).speed(ch) : (SPECIES_SPEED[String((ch && ch.species) || '').trim().toLowerCase()] ?? 30);
export const casterKind = ch => CASTER_KIND[String((ch && ch.class) || '').trim().toLowerCase()] || null;
/** Slots per spell level 1..9 (array of 9): what the class table gives, then anything typed in Edit (`slots.max`) on top. A sheet of other rules says its own (`slots`), or has none. */
export function slotMax(ch) {
  const own = ch && sheetOf(ch).slots, out = own ? own(ch) : Array(9).fill(0); if (!ch || (!own && ch.system && ch.system !== '5e')) return out;
  const k = own ? '' : casterKind(ch), L = Math.max(1, Math.min(20, levelOf(ch)));
  if (k === 'full') SLOTS_FULL[L - 1].forEach((n, i) => { out[i] = n; });
  else if (k === 'half') SLOTS_HALF[L - 1].forEach((n, i) => { out[i] = n; });
  else if (k === 'pact') { const [n, lv] = PACT[L - 1]; out[lv - 1] = n; }
  const o = ch.slots && ch.slots.max; if (o && typeof o === 'object') for (let i = 1; i <= 9; i++) if (isInt(o[i], 0, 9)) out[i - 1] = o[i];
  return out;
}
export const slotsUsed = ch => { const m = slotMax(ch), u = (ch && ch.slots && ch.slots.used) || {}; return m.map((n, i) => isInt(u[i + 1], 0, 9) ? Math.min(u[i + 1], n) : 0); };
export const slotsLeft = ch => { const m = slotMax(ch), u = slotsUsed(ch); return m.map((n, i) => n - u[i]); };
export const hasSlots = ch => slotMax(ch).some(n => n > 0);
/** The slot a spell of `level` would use: its own level if one is left, else the next level up that has one. null when none is left. */
export function slotFor(ch, level) { const l = slotsLeft(ch); for (let i = Math.max(1, level | 0); i <= 9; i++) if (l[i - 1] > 0) return i; return null; }
/** Hit dice: one per level, spent on a short rest. A long rest gives back half the total (at least one). */
export const hitDiceLeft = ch => Math.max(0, levelOf(ch) - (ch && isInt(ch.hdUsed, 0, 20) ? ch.hdUsed : 0));
/** The ability spells use for this character, and where it came from ('set' | 'class' | 'guess'); null when it cannot be told. */
export function castingAbility(ch) { if (ch && ch.castAbility) return { ab: ch.castAbility, from: 'set' }; const k = CAST_AB[String((ch && ch.class) || '').toLowerCase()]; return k ? { ab: k, from: 'class' } : null; }
const DICE = /(\d+)d(\d+)/;
const diceTerms = txt => { const m = DICE.exec(txt || ''); return m ? [{ count: +m[1], sides: +m[2] }] : null; };
/** "the damage increases by 1d6 for each slot level above 3rd": {dice, sides, n} or null. Applies to damage and healing rows. */
export function upcastOf(sp) { const m = /(\d+)d(\d+)\s+for each slot level above \d/.exec((sp && sp.higher) || ''); return m ? { n: +m[1], sides: +m[2] } : null; }
/* Cantrips known, spells known (known casters) or the prepared formula (prepared casters), SRD 5.1. Warnings only, never a block. */
const CANTRIPS = { bard: [[1, 2], [4, 3], [10, 4]], cleric: [[1, 3], [4, 4], [10, 5]], druid: [[1, 2], [4, 3], [10, 4]], sorcerer: [[1, 4], [4, 5], [10, 6]], warlock: [[1, 2], [4, 3], [10, 4]], wizard: [[1, 3], [4, 4], [10, 5]] };
const KNOWN = { bard: [4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 15, 16, 18, 19, 19, 20, 22, 22, 22], sorcerer: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 13, 14, 14, 15, 15, 15, 15], ranger: [0, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11], warlock: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15] };
const PREPARED = { cleric: ['wis', 1], druid: ['wis', 1], wizard: ['int', 1], paladin: ['cha', .5] };
/** {cantrips, known|prepared} for the class and level, or null for a non-caster. */
export function spellLimits(ch) {
  const k = String((ch && ch.class) || '').trim().toLowerCase(), L = levelOf(ch), out = {};
  if (CANTRIPS[k]) { let n = 0; for (const [at, v] of CANTRIPS[k]) if (L >= at) n = v; out.cantrips = n; }
  if (KNOWN[k]) out.known = KNOWN[k][Math.min(20, Math.max(1, L)) - 1];
  else if (PREPARED[k]) { const [ab, f] = PREPARED[k]; out.prepared = Math.max(1, modOf(ch, ab) + Math.floor(L * f)); }
  return Object.keys(out).length ? out : null;
}
/** What a level-up changes for a caster (PD-322): short plain lines for the level-up screen and the Spells tab, [] for a non-caster. Prompts only, nothing is blocked or changed: the owner adds and swaps on the Spells tab. */
export function levelSpellLines(ch) {
  if (!ch || (ch.system && ch.system !== '5e')) return [];
  const lim = spellLimits(ch), lv = levelOf(ch), nx = { ...ch, level: lv + 1 }, lim2 = spellLimits(nx), k = String(ch.class || '').trim().toLowerCase(), out = [];
  if (!lim2 && !hasSlots(nx)) return [];
  if (lim && lim2) {
    if (lim2.cantrips > (lim.cantrips || 0)) out.push(`+${lim2.cantrips - (lim.cantrips || 0)} cantrip (${lim2.cantrips} known)`);
    if (lim2.known !== undefined && lim.known !== undefined) {
      if (lim2.known > lim.known) out.push(`Spells known ${lim.known} → ${lim2.known}: learn ${lim2.known - lim.known} more`);
      if (k !== 'ranger' || lv >= 2) out.push('You may swap one known spell for another from the class list (Remove it, then Add the new one)');
    }
    if (lim2.prepared !== undefined && lim.prepared !== undefined && lim2.prepared !== lim.prepared) out.push(`Prepared spells ${lim.prepared} → ${lim2.prepared}`);
  }
  if (k === 'wizard') out.push('Add 2 spells to your spellbook (copy cost 50 gp and 2 hours per spell level)');
  const a = slotMax(ch), b = slotMax(nx), ord = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'], ch2 = [];
  for (let i = 0; i < 9; i++) if (b[i] !== a[i]) ch2.push(`${ord[i]} ${a[i]} → ${b[i]}`);
  if (ch2.length) out.push('Spell slots: ' + ch2.join(', '));
  return out;
}
/** The spell list: c.spells entries {id, name, mode: 'known'|'book'|'class'|'always', prepared?, src?}. `mode` is where the spell comes from; `prepared` says it is ready today (known and always are always ready; cantrips too). A plain string is read as a known spell. One entry per spell name. Spells carried as items (scrolls, wands, older sheets) are not here; sheetRolls resolves those from items, so nothing is migrated. */
export function spellEntries(ch) {
  const out = [], ids = new Set(), names = new Set();
  for (let e of (ch && Array.isArray(ch.spells) ? ch.spells : [])) {
    if (typeof e === 'string' && e.trim()) e = { id: 'sp-' + e.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), name: e };
    if (!e || typeof e !== 'object' || typeof e.name !== 'string' || !e.name.trim() || typeof e.id !== 'string' || !e.id) continue;
    const name = e.name.trim().slice(0, 60), nk = name.toLowerCase(), id = e.id.slice(0, 40);
    if (ids.has(id) || names.has(nk)) continue;
    ids.add(id); names.add(nk);
    const legacyPrepared = e.mode === 'prepared';   // draft-era value: a class-list spell that is prepared
    out.push({ id, name, mode: legacyPrepared ? 'class' : ['book', 'class', 'always'].includes(e.mode) ? e.mode : 'known', ...(e.prepared === true || legacyPrepared ? { prepared: true } : {}), ...(typeof e.src === 'string' && e.src ? { src: e.src.slice(0, 40) } : {}) });
  }
  return out;
}
/** The spell list as the sheet uses it: the stored entries plus the spells the subclass and species give (always prepared, not stored, not removable). */
export function listedSpells(ch) {
  const mine = spellEntries(ch), names = new Set(mine.map(e => e.name.toLowerCase()));
  return [...mine, ...grantedSpells(ch).filter(g => !names.has(g.name.toLowerCase()))];
}
/** An attack that rolls no damage dice (an unarmed strike, a blowgun): what a hit deals, on the row and in its notes. There is no damage row to roll, and a critical hit has no dice to double. */
const flatHit = (n, type, notes = []) => { const flat = Math.max(1, n); return { flat, notes: [...notes, { trait: 'weapon', name: 'Damage', text: `On a hit: ${flat}${type ? ' ' + type : ''} damage, no dice` }] }; };
function refRows(ch, ref) {
  const out = [], design = ch.design ? { design: ch.design } : {}, d20 = [{ count: 1, sides: 20, ...design }], wield = wieldOf(ch, ref);
  if (!wield.list.length || /^monk$/i.test(String(ch.class || '').trim())) {   // unarmed strike: shown when no weapon is equipped (and always for a Monk); always trained; a Monk uses the better of Str and Dex and the martial arts die
    const mk = /^monk$/i.test(String(ch.class || '').trim()), ab = mk && modOf(ch, 'dex') > modOf(ch, 'str') ? 'dex' : 'str', m = modOf(ch, ab), P = [{ src: (ABILITY_NAMES[ab] || ab) + ' modifier', value: m }];
    out.push({ key: 'atk:unarmed', kind: 'ATTACK', label: 'Unarmed strike attack', tags: ['attack', 'melee'], ability: ab, bonus: m + profOf(ch), terms: d20, parts: [...P, { src: 'Proficiency', value: profOf(ch) }], ...(mk ? { notes: [] } : flatHit(1 + m, 'bludgeoning')) });
    if (mk) out.push({ key: 'dmg:unarmed', kind: 'DAMAGE', label: `Unarmed strike damage (1d${martialDie(levelOf(ch))} Martial Arts)`, tags: ['damage', 'melee'], ability: ab, bonus: m, terms: [{ count: 1, sides: martialDie(levelOf(ch)) }], parts: P, notes: [] });
  }
  const listed = new Set(listedSpells(ch).map(e => e.name.toLowerCase()));
  const addSpell = (sid, sp, ownCharges, innate) => {
    const cab = ch.castAbility || CAST_AB[String(ch.class || '').toLowerCase()] || (sp.classes || []).map(c => CAST_AB[String(c).toLowerCase()]).find(Boolean) || 'int', cm = modOf(ch, cab) + profOf(ch);
    const dm = /(\d+d\d+)[^.]{0,40}?\bdamage\b/.exec(sp.text || '') || /\bdamage equal to (\d+d\d+) \+ your spellcasting ability modifier/.exec(String(sp.text || '').replace(/\s+/g, ' ')), own = !!dm && /^damage equal to/.test(dm[0]);   // MD-197: `own` = Spiritual Weapon adds the caster's modifier
   
    const lvl = isInt(sp.level, 1, 9) && !ownCharges && !innate ? sp.level : 0, hasAtk = /spell attack/i.test(sp.text || ''), hasSave = /saving throw/i.test(sp.text || '') && !hasAtk, castTag = (isCast) => innate && isCast ? { innate: { pool: innate.pool, name: sp.name, level: innate.level } } : lvl && isCast ? { spell: { name: sp.name, level: lvl, ...(sp.concentration ? { conc: true } : {}) } } : {};   // the roll that stands for casting spends a slot: the attack, else the damage
    if (/spell attack/i.test(sp.text || '')) out.push({ key: 'satk:' + sid, kind: 'ATTACK', label: `${sp.name} spell attack (${cab.toUpperCase()})`, tags: ['attack', 'spell'], ability: cab, bonus: cm, terms: d20, ...castTag(true) });
    if (/saving throw/i.test(sp.text || '') && !/spell attack/i.test(sp.text || '')) out.push({ key: 'sdc:' + sid, kind: 'DC', label: `${sp.name} save DC ${8 + cm} (${cab.toUpperCase()})`, tags: ['spell'], ability: cab, bonus: 0, terms: [], noRoll: true, dc: 8 + cm, ...castTag(true) });
    const uc = upcastOf(sp), ucRow = uc && lvl ? { uc: { name: sp.name, base: sp.level, ...uc } } : {}, empowered = hasFeature(ch, 'empowered-evocation') && /evocation/i.test(sp.school || '');
    if (dm) { const tiers = sp.level === 0 && !/^eldritch blast$/i.test(sp.name) ? 1 + (levelOf(ch) >= 5) + (levelOf(ch) >= 11) + (levelOf(ch) >= 17) : 1, dt0 = diceTerms(dm[1]), scaled0 = tiers > 1 ? dt0.map(t => ({ ...t, count: t.count * tiers })) : dt0, extra = innate && uc && innate.level > sp.level ? (innate.level - sp.level) * uc.n : 0, scaled = extra ? scaled0.map((t, i) => i ? t : { ...t, count: t.count + extra }) : scaled0;   // an innate spell cast above its own level adds the upcast dice   // cantrips add a die at levels 5, 11 and 17
      out.push({ key: 'sdmg:' + sid, kind: 'DAMAGE', label: `${sp.name} damage (${tiers > 1 || extra ? scaled[0].count + dm[1].slice(dm[1].indexOf('d')) : dm[1]})`, tags: ['damage', 'spell'], ability: cab, bonus: (own ? modOf(ch, cab) : 0) + (empowered ? modOf(ch, 'int') : 0), terms: scaled, ...(own ? { parts: [{ src: (ABILITY_NAMES[cab] || cab) + ' modifier', value: modOf(ch, cab) }] } : {}), ...(empowered ? { notes: [{ trait: 'empowered', name: 'Empowered Evocation', text: 'Empowered Evocation: + Intelligence modifier to the damage' }] } : {}), ...ucRow, ...castTag(!hasAtk && !hasSave) }); }
    const hm = /(\d+d\d+)\s*\+\s*your spellcasting ability modifier/.exec(sp.text || '');
    if (hm && /regains? a number of hit points/i.test(sp.text || '')) { const disciple = hasFeature(ch, 'disciple-of-life') && lvl ? 2 + sp.level : 0;
      out.push({ key: 'sheal:' + sid, kind: 'DAMAGE', label: `${sp.name} healing (${hm[1]})`, tags: ['heal', 'spell'], ability: cab, bonus: modOf(ch, cab) + disciple, terms: diceTerms(hm[1]), parts: [{ src: (ABILITY_NAMES[cab] || cab) + ' modifier', value: modOf(ch, cab) }, ...(disciple ? [{ src: 'Disciple of Life', value: disciple }] : [])], ...(disciple ? { notes: [{ trait: 'disciple', name: 'Disciple of Life', text: `Disciple of Life: +${disciple} healing` }] } : {}), ...ucRow, ...castTag(!hasAtk && !hasSave && !dm) }); }
  };
  for (const it of ch.items || []) {

    const base = String(it.name || '').replace(/^\s*(scroll|wand|staff) of\s+/i, '').trim();
    const wx = wield.list.find(x => x.it.id === it.id), w = wx ? wx.w : null;
    if (w) {
      const ab = weaponAbility(ch, wx), m = modOf(ch, ab), dt = diceTerms(w.damage), trained = trainedWith(ch, w), plus = bonusOf(it), isOff = wield.off === it.id, tag = wx.ranged ? 'ranged' : 'melee';
      const ctx = { ranged: wx.ranged, twoHanded: wx.twoRaw, lone: wield.others(it.id) === 0 };
      const notes = [], atkParts = [{ src: (ABILITY_NAMES[ab] || ab) + ' modifier', value: m }];
      let ab2 = m;
      if (trained) { atkParts.push({ src: 'Proficiency', value: profOf(ch) }); ab2 += profOf(ch); }
      else { notes.push({ trait: 'weapon', name: 'Not proficient', text: `Not proficient with ${w.name}: proficiency bonus not added` }); atkParts.push({ src: 'Not proficient', value: 0 }); }
      if (plus) { ab2 += plus; atkParts.push({ src: `+${plus} weapon`, value: plus }); }
      for (const f of styleFx(ch, 'attack', ctx)) if (f.kind === 'bonus') { ab2 += f.amount; atkParts.push({ src: f.src, value: f.amount }); notes.push({ trait: 'style', name: f.src, text: `${f.src}: ${f.amount > 0 ? '+' : ''}${f.amount} to this attack` }); }
      out.push({ key: 'atk:' + it.id, kind: 'ATTACK', label: w.name + ' attack', tags: ['attack', tag], ability: ab, bonus: ab2, terms: d20, parts: atkParts, notes, ...(!dt && /^\d+$/.test(String(w.damage || '').trim()) ? flatHit(+w.damage + m + plus, w.damageType, notes) : {}) });
      const dmgRow = (key, label, dice, c2, offhand) => {
        const terms = diceTerms(dice); if (!terms) return;
        let dm = m, parts = [{ src: (ABILITY_NAMES[ab] || ab) + ' modifier', value: m }]; const dn = [];
        if (offhand && m > 0 && !hasFeature(ch, 'style-twf')) { dm = 0; parts = [{ src: 'Off-hand: no ability modifier', value: 0 }]; dn.push({ trait: 'weapon', name: 'Off-hand', text: 'Off-hand attack: the ability modifier is not added to damage' }); }
        if (plus) { dm += plus; parts.push({ src: `+${plus} weapon`, value: plus }); }
        let rr = null, cdice = 0; const cnotes = [];
        for (const f of styleFx(ch, 'damage', c2)) { if (f.kind === 'critdice') { cdice += f.n; cnotes.push({ trait: 'crit', name: f.src, text: f.note || f.src }); } else if (f.kind === 'bonus') { dm += f.amount; parts.push({ src: f.src, value: f.amount }); dn.push({ trait: 'style', name: f.src, text: `${f.src}: ${f.amount > 0 ? '+' : ''}${f.amount} damage` }); } else if (f.kind === 'reroll') { rr = f; dn.push({ trait: 'style', name: f.src, text: `${f.src}: low damage dice are rerolled once` }); } }
        out.push({ key, kind: 'DAMAGE', label, hand: { off: !!offhand, mod: m > 0 && !hasFeature(ch, 'style-twf') ? m : 0 }, tags: ['damage', tag], ability: ab, bonus: dm, terms: rr ? terms.map(t => ({ ...t, reroll: rr.reroll })) : terms, parts, notes: dn, ...(cdice ? { critDice: cdice, critNotes: cnotes } : {}) });
      };
      if (dt) dmgRow('dmg:' + it.id, `${w.name}${isOff ? ' (off-hand)' : ''} damage (${w.damage}${w.damageType ? ' ' + w.damageType : ''})`, w.damage, ctx, isOff);
      if (wx.versatile && !wield.shield) dmgRow('dmg2:' + it.id, `${w.name} two-handed damage (${wx.versatile}${w.damageType ? ' ' + w.damageType : ''})`, wx.versatile, { ...ctx, twoHanded: true }, false);
      continue;
    }
    const sp = ['scroll', 'generic', 'tool', 'jewelry'].includes(it.type) || /^(scroll|wand|staff) of /i.test(it.name || '') ? ref.spell(base) : null;
    if (!sp) continue;
    const charged = /^(scroll|wand|staff) of /i.test(it.name || '');
    if (!charged && listed.has(String(sp.name).toLowerCase())) continue;   // the list entry carries this spell
    addSpell(it.id, sp, charged);
  }
  for (const e of listedSpells(ch)) { const sp = ref.spell(e.name); if (sp && (e.mode === 'known' || e.mode === 'always' || e.prepared || sp.level === 0)) addSpell(e.id, sp, false, e.innate); }   // list spells (c.spells) share the rows of item spells; row keys use the entry id; a spellbook spell has rows only when prepared (or a cantrip)
  return out;
}

/* ---- creating and validating ---- */
export function newCharacter(name, system = '5e') {
  const stats = {}; for (const a of ABILITIES) stats[a] = { base: 10 };
  return { id: '', name: String(name || '').trim().slice(0, LIMITS.name) || 'New character', system, level: 1, xp: 0, stats, proficient: { skills: {}, saves: [] }, traits: [], items: [], log: [], alignment: '', backstory: '', notes: '' };
}
const clip = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';

function checkStat(v) {
  if (typeof v === 'number') return isInt(v, 1, 40);
  return !!v && typeof v === 'object' && isInt(v.base, 1, 40) && (v.bonus === undefined || isInt(v.bonus, -20, 20));
}
function checkItem(it) {
  if (!it || typeof it !== 'object' || typeof it.id !== 'string' || !it.id || typeof it.name !== 'string') return null;
  const out = { id: it.id.slice(0, 40), name: it.name.slice(0, LIMITS.itemName), type: ITEM_TYPES.includes(it.type) ? it.type : 'generic', uses: cleanUses(it.uses), equipped: !!it.equipped };
  if (typeof it.notes === 'string' && it.notes) out.notes = it.notes.slice(0, LIMITS.itemNotes);
  if (it.recharge === 'short' || it.recharge === 'long') out.recharge = it.recharge;   // comes back on a short or long rest, up to usesMax
  if (isInt(it.usesMax, 0, 999)) out.usesMax = it.usesMax;
  if (it.attuned === true) out.attuned = true;   // attunement to a magic item (at most 3 count)
  if (it.ability === 'str' || it.ability === 'dex') out.ability = it.ability;   // which ability a finesse weapon uses (the player's choice)
  if (isInt(it.bonus, 0, 3)) out.bonus = it.bonus;   // the +N of a magic weapon, armor or shield
  if (isInt(it.cost, 0, 1e9)) out.cost = it.cost;   // list price in copper (v5.0 economy): a sale pays half of it
  if (it.effect && typeof it.effect === 'object' && typeof it.effect.note === 'string') out.effect = { note: it.effect.note.slice(0, 200), turns: isInt(it.effect.turns, 1, 999) ? it.effect.turns : null };
  return out;
}

/**
 * Validate a character from a file. Returns {character, dropped:[reasons]} or null when it is unusable (no id).
 * Only invalid fields are removed; nothing is added or rewritten, so an older file round-trips unchanged and unknown fields survive.
 */
export function normalizeCharacter(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id) return null;
  const c = structuredClone(raw), dropped = [], label = typeof c.name === 'string' && c.name ? c.name : c.id, drop = (k, why) => { delete c[k]; dropped.push(`character ${label}: ${k} ${why}`); };
  if (typeof c.system === 'string' && c.system && !Object.hasOwn(SHEETS, c.system)) return { character: c, dropped };   // docs/design/rule-sets.md: rules this version does not know are kept as they are
  if (typeof c.name !== 'string' || !c.name.trim()) c.name = c.id; else c.name = c.name.slice(0, LIMITS.name);
  if ('system' in c && typeof c.system !== 'string') drop('system', 'must be text');
  else if (c.system && !SHEETS[c.system]) return { character: c, dropped };   // rules this version does not know: kept as written, nothing checked or changed (docs/design/rule-sets.md)
  if ('stats' in c) {
    if (!c.stats || typeof c.stats !== 'object' || Array.isArray(c.stats)) drop('stats', 'is not an object');
    else for (const [k, v] of Object.entries(c.stats)) if (!checkStat(v)) { delete c.stats[k]; dropped.push(`character ${label}: stat ${k} is not a valid score`); }
  }
  if ('level' in c && !isInt(c.level, 1, 20)) drop('level', 'must be 1 to 20');
  if ('xp' in c && !isInt(c.xp, 0, 10000000)) drop('xp', 'must be a whole number of 0 or more');
  if ('prof' in c && !isInt(c.prof, 0, 10)) drop('prof', 'must be 0 to 10');
  if ('ac' in c && !isInt(c.ac, 0, 40)) drop('ac', 'must be 0 to 40');
  if ('hitDie' in c && !HIT_DICE.includes(c.hitDie)) drop('hitDie', 'must be 4, 6, 8, 10 or 12');
  if ('hp' in c && !(c.hp && isInt(c.hp.max, 1, 9999) && (c.hp.cur === undefined || isInt(c.hp.cur, -9999, 9999)))) drop('hp', 'must be {max, cur}');
  if ('alignment' in c && c.alignment !== '' && !ALIGNMENTS.includes(c.alignment)) drop('alignment', 'is not one of the nine');
  if ('form' in c) { const f = c.form; if (!(f && typeof f === 'object' && typeof f.name === 'string' && isInt(f.hp, 1, 999) && isInt(f.max, 1, 999) && isInt(f.ac, 0, 40) && isInt(f.speed, 0, 200) && Array.isArray(f.atk))) drop('form', 'is not a beast form'); }   // MD-52: Wild Shape
  if ('class' in c && typeof c.class !== 'string') drop('class', 'must be text');
  else if (typeof c.class === 'string') c.class = c.class.slice(0, 40);
  if ('conditions' in c) { if (Array.isArray(c.conditions)) c.conditions = cleanConds(c.conditions); else drop('conditions', 'must be a list'); }   // Frightened, Poisoned... shown on the sheet and in the tracker
  if ('pools' in c) { const o = {}; if (c.pools && typeof c.pools === 'object' && !Array.isArray(c.pools)) { for (const [k, v] of Object.entries(c.pools)) if (typeof k === 'string' && k.length <= 30 && isInt(v, 1, 9999)) o[k] = v; if (Object.keys(o).length) c.pools = o; else delete c.pools; } else drop('pools', 'must be a set of counts'); }   /* v5.0 slice 8: class resources spent (maxima are derived from class and level) */
  if ('exhaustion' in c) { if (!isInt(c.exhaustion, 1, 6)) drop('exhaustion', 'must be 1 to 6'); else if (!(c.conditions || []).some(x => String(x).toLowerCase() === 'exhausted')) delete c.exhaustion; }   /* v5.0: exhaustion levels live beside the Exhausted condition */
  if ('slots' in c) { const sl = c.slots; if (!sl || typeof sl !== 'object' || Array.isArray(sl)) drop('slots', 'is not an object'); else { for (const f of ['max', 'used']) if (f in sl) { const o = sl[f]; if (!o || typeof o !== 'object' || Array.isArray(o)) { delete sl[f]; dropped.push(`character ${label}: slots.${f} is not an object`); } else for (const [k, v] of Object.entries(o)) if (!/^[1-9]$/.test(k) || !isInt(v, 0, 9)) { delete o[k]; dropped.push(`character ${label}: slots.${f}.${k} is not 0 to 9`); } } } }
  if ('death' in c) { const d = c.death; if (!d || typeof d !== 'object' || Array.isArray(d)) drop('death', 'is not an object'); else { const s0 = clamp3(d.s), f0 = clamp3(d.f); if (!s0 && !f0 && !d.stable) delete c.death; else c.death = { s: s0, f: f0, stable: !!d.stable && f0 < 3 }; } }
  if ('speed' in c && !isInt(c.speed, 0, 120)) drop('speed', 'must be 0 to 120 feet');
  if ('moves' in c && (typeof c.moves !== 'string' || c.moves.length > 120)) drop('moves', 'must be text of at most 120 characters');
  if ('purse' in c) { const p = c.purse; if (!p || typeof p !== 'object' || Array.isArray(p)) drop('purse', 'is not an object'); else { const q = cleanPurse(p); if (purseEmpty(q)) delete c.purse; else c.purse = q; } }   // coins (v5.0 economy); absent = no coins
  if ('hdUsed' in c && !isInt(c.hdUsed, 0, 20)) drop('hdUsed', 'must be 0 to 20');
  if ('castAbility' in c && c.castAbility !== '' && c.castAbility !== undefined && !ABILITIES.includes(c.castAbility)) drop('castAbility', 'must be one of the six abilities');   // PD-142.14.15: which ability spell attacks and save DCs use; empty = from the class
  if ('active' in c) { if (c.active && typeof c.active === 'object' && !Array.isArray(c.active)) { const o = {}; for (const [k, v] of Object.entries(c.active)) if (v === true && typeof k === 'string' && k.length <= 40) o[k] = true; c.active = o; } else drop('active', 'must be a set of switches'); }   // PD-142.14.52: adv, dis and the situational traits that are switched on
  if ('freeform' in c && typeof c.freeform !== 'boolean') drop('freeform', 'must be true or false');   // true = the Standard rules switch is off for this character
  if ('terrain' in c) { if (typeof c.terrain !== 'string') drop('terrain', 'must be text'); else c.terrain = c.terrain.slice(0, 20); }
  if ('subclass' in c) { if (typeof c.subclass !== 'string') drop('subclass', 'must be text'); else c.subclass = c.subclass.slice(0, 40); }
  for (const k of ['species', 'background']) { if (k in c && typeof c[k] !== 'string') drop(k, 'must be text'); else if (typeof c[k] === 'string') c[k] = c[k].slice(0, 40); }   // pick-or-type text, no rules yet
  if ('design' in c && typeof c.design !== 'string') drop('design', 'must be a design id');
  if ('proficient' in c) {
    const p = c.proficient;
    if (!p || typeof p !== 'object') drop('proficient', 'is not an object');
    else {
      const sk = {}, sh = sheetOf(c);
      if (p.skills && typeof p.skills === 'object') for (const [k, v] of Object.entries(p.skills)) { if (k in sh.skills && Number.isInteger(v) && v >= 0 && v <= (sh.rankNames ? sh.rankNames.length - 1 : 2)) sk[k] = v; else dropped.push(`character ${label}: skill ${k} is not valid`); }
      c.proficient = { skills: sk, saves: Array.isArray(p.saves) ? [...new Set(p.saves.filter(a => ABILITIES.includes(a)))] : [] };
    }
  }
  if ('traits' in c) { if (Array.isArray(c.traits)) c.traits = [...new Set(c.traits.filter(t => typeof t === 'string' && t))].slice(0, LIMITS.traits); else drop('traits', 'must be a list'); }
  if ('spells' in c) { if (Array.isArray(c.spells)) { c.spells = spellEntries(c).slice(0, 200); if (!c.spells.length) delete c.spells; } else drop('spells', 'must be a list'); }   // v5.0 spell list; see docs/design/spell-list.md
  if ('items' in c) {
    if (!Array.isArray(c.items)) drop('items', 'must be a list');
    else { const ids = new Set(), out = []; for (const it of c.items.slice(0, LIMITS.items)) { const ok = checkItem(it); if (!ok || ids.has(ok.id)) { dropped.push(`character ${label}: an item was not valid`); continue; } ids.add(ok.id); out.push(ok); } c.items = out; }
  }
  if ('log' in c) {
    if (!Array.isArray(c.log)) drop('log', 'must be a list');
    else c.log = c.log.filter(e => e && typeof e === 'object' && typeof e.type === 'string' && typeof e.text === 'string').slice(-LIMITS.log);
  }
  for (const k of ['backstory', 'notes']) if (k in c) { if (typeof c[k] === 'string') c[k] = clip(c[k], LIMITS.text); else drop(k, 'must be text'); }
  return { character: c, dropped };
}

/** The bag-wide item library (previously used items): [{name,type,uses,notes}], deduped by name, capped. */
export function normalizeItemLibrary(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set(), out = [];
  for (const e of raw) { if (!e || typeof e.name !== 'string' || !e.name.trim()) continue; const k = e.name.trim().toLowerCase(); if (seen.has(k)) continue; seen.add(k);
    out.push({ name: e.name.trim().slice(0, LIMITS.itemName), type: ITEM_TYPES.includes(e.type) ? e.type : 'generic', uses: cleanUses(e.uses), ...(typeof e.notes === 'string' && e.notes ? { notes: e.notes.slice(0, LIMITS.itemNotes) } : {}) }); if (out.length >= 300) break; }
  return out;
}

/** Remember an item in the bag-wide library: returns a new list, deduped by name (case blind), newest first, capped at 300. */
export function libraryAdd(lib, item) {
  if (!item || typeof item.name !== 'string' || !item.name.trim()) return lib || [];
  const k = item.name.trim().toLowerCase(), e = { name: item.name.trim().slice(0, LIMITS.itemName), type: ITEM_TYPES.includes(item.type) ? item.type : 'generic', uses: cleanUses(item.uses), ...(item.notes ? { notes: String(item.notes).slice(0, LIMITS.itemNotes) } : {}) };
  return [e, ...(lib || []).filter(x => x.name.trim().toLowerCase() !== k)].slice(0, 300);
}
/** Library entries whose name contains the text (case blind); at most `max`. An empty text matches nothing. */
/** A small built-in starter list so item search works in a new bag (PD-142.14.4.1.10); the bag's own library entries come first. */
export const STARTER_ITEMS = [
  { name: 'Healing potion', type: 'potion', uses: 1, notes: 'Heals 2d4+2 HP.' }, { name: 'Antitoxin', type: 'potion', uses: 1, notes: 'Advantage on saves against poison for 1 hour.' },
  { name: 'Torch', type: 'tool', uses: 1, notes: 'Burns for 1 hour.' }, { name: 'Rope (50 ft)', type: 'tool', uses: null, notes: '' }, { name: "Thieves' tools", type: 'tool', uses: null, notes: '' },
  { name: 'Shortsword', type: 'melee', uses: null, notes: '1d6 piercing, finesse, light.' }, { name: 'Longsword', type: 'melee', uses: null, notes: '1d8 slashing, versatile (1d10).' },
  { name: 'Dagger', type: 'melee', uses: null, notes: '1d4 piercing, finesse, light, thrown.' }, { name: 'Shortbow', type: 'ranged', uses: null, notes: '1d6 piercing, range 80/320.' },
  { name: 'Arrows (20)', type: 'generic', uses: 20, notes: '' }, { name: 'Shield', type: 'shield', uses: null, notes: '+2 AC.' }, { name: 'Leather armor', type: 'armor', uses: null, notes: 'AC 11 + Dex.' },
  { name: 'Chain mail', type: 'armor', uses: null, notes: 'AC 16.' }, { name: 'Spellbook', type: 'generic', uses: null, notes: '' }, { name: 'Scroll', type: 'scroll', uses: 1, notes: '' },
  { name: 'Rations (1 day)', type: 'food', uses: 1, notes: '' }, { name: 'Wand', type: 'generic', uses: 3, notes: '' }, { name: 'Gold pieces', type: 'pouch', uses: null, notes: '' },
];
export function librarySearch(lib, text, max = 6) { const t = String(text || '').trim().toLowerCase(); if (!t) return []; const own = (lib || []).filter(e => e.name.toLowerCase().includes(t)), seen = new Set(own.map(e => e.name.toLowerCase())); return [...own, ...STARTER_ITEMS.filter(e => e.name.toLowerCase().includes(t) && !seen.has(e.name.toLowerCase()))].slice(0, max); }
/** Use one charge of an item: {ok, item} or {error}. Durable items (uses null) are never used up. */
/** What changed between two versions of the Notes text (PD-321 Diary): the common start and end are skipped; `add` is the first snippet of what went in, `del` the first snippet of what came out (each cut to 40 characters with an ellipsis). `text` is the plain log line. Null when nothing changed. */
export function diaryDiff(before, after) {
  const a = String(before || ''), b = String(after || ''); if (a === b) return null;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const snip = t => { t = t.replace(/\s+/g, ' ').trim(); return t.length > 40 ? t.slice(0, 40).trimEnd() + '…' : t; };
  const add = snip(b.slice(i, b.length - j)), del = snip(a.slice(i, a.length - j));
  if (!add && !del) return { add: '', del: '', text: 'Diary: edited' };
  return { add, del, text: 'Diary:' + (add ? ` "${add}"` : '') + (del ? ` struck "${del}"` : '') };
}
/** What the healing potions of the SRD give, by name: for one found with no notes on it. */
const POTIONS = { '': [2, 2], greater: [4, 4], superior: [8, 8], supreme: [10, 20] };
/** Healing dice in an item's notes ("Heals 2d4+2 HP"), else those its name stands for (a potion of greater healing), as {n,d,mod}, or null. */
export function healingDice(item) { const m = item && /\bheals?\s+(\d+)d(\d+)\s*([+-]\s*\d+)?/i.exec(item.notes || ''), nm = String((item && item.name) || ''), p = !m && /potion/i.test(nm) && !/\bheals?\b/i.test(item.notes || '') && /\b(?:(greater|superior|supreme) )?healing\b/i.exec(nm); if (p) { const [n, mod] = POTIONS[(p[1] || '').toLowerCase()]; return { n, d: 4, mod }; } return m ? { n: Math.min(+m[1], 50), d: Math.max(+m[2], 1), mod: m[3] ? +m[3].replace(/\s+/g, '') : 0 } : null; }
/** MD-288 (owner, 2027-01-01: "Used up items (like spent healing potions) should disappear"): nothing is left of it. What comes back on a rest, and wands, staffs and rods, stay. */
export const usedUp = it => !!it && it.uses === 0 && !it.recharge && !/\b(wand|staff|rod)\b/i.test(it.name || '');
/** `items` with one use of `id` gone, and the thing itself with its last. */
export const lessOne = (items, id) => (items || []).map(i => i.id === id && i.uses > 0 ? { ...i, uses: i.uses - 1 } : i).filter(i => i.id !== id || !usedUp(i));
export function useItem(item) { if (!item || item.uses === null || item.uses === undefined) return { error: 'this item is durable' }; if (item.uses <= 0) return { error: 'no uses left' }; return { ok: true, item: { ...item, uses: item.uses - 1 } }; }

/** Traits a species brings with it under the standard rules (PD-142.14.5: Pip typed Halfling and never got Lucky). */
export const SPECIES_TRAITS = { halfling: ['halfling-lucky'] };
export const traitsForSpecies = species => SPECIES_TRAITS[String(species || '').trim().toLowerCase()] || [];
