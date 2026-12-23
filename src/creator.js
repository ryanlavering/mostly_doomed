/* Character creation helpers (pure): starting scores (roll with a leaning, standard array, point buy), leanings, and random picks for every option.
   Everything takes a seeded rng() returning [0,1) so `?seed=N` reproduces a quick character. Rules-system data (classes, species, backgrounds) comes from the SHEETS entry. */
import { startItems, startSpells } from './startkit.js';
import { SHEETS, ALIGNMENTS, classRules, newCharacter, hpGuide, modOf, levelUp, applyAsi } from './characters.js';
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
export const POINT_BUY = { budget: 27, min: 8, max: 15, cost: { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 } };
/** Total point-buy cost of a {ability: score} set, or null when any score is outside 8..15. */
export function pointBuyCost(scores) { let n = 0; for (const v of Object.values(scores)) { if (!(v in POINT_BUY.cost)) return null; n += POINT_BUY.cost[v]; } return n; }
export const pointBuyOk = scores => { const n = pointBuyCost(scores); return n !== null && n <= POINT_BUY.budget; };
/** Leanings: a plain-data bias, never a hidden weighting. abilities: -1 against, 0 neutral, 1 favoured (sets the dice rule); align {law, good} -1..1 shifts the alignment pick;
 *  skills and classes are favoured picks. 'balanced' is no bias at all. */
export const LEANINGS = {
  balanced: { label: 'Balanced', abilities: {}, align: { law: 0, good: 0 }, skills: [], classes: [] },
  brute: { label: 'Brute', abilities: { str: 1, con: 1, int: -1 }, align: { law: 0, good: 0 }, skills: ['athletics', 'intimidation'], classes: ['Barbarian', 'Fighter'] },
  sneak: { label: 'Sneak', abilities: { dex: 1, int: 1, str: -1 }, align: { law: -1, good: -1 }, skills: ['stealth', 'sleight of hand', 'deception'], classes: ['Rogue', 'Ranger'] },
  scholar: { label: 'Scholar', abilities: { int: 1, wis: 1, str: -1 }, align: { law: 1, good: 0 }, skills: ['arcana', 'history', 'investigation'], classes: ['Wizard', 'Cleric'] },
  paladin: { label: 'Paladin', abilities: { str: 1, cha: 1, dex: -1 }, align: { law: 1, good: 1 }, skills: ['persuasion', 'religion', 'insight'], classes: ['Paladin', 'Cleric'] },
  charmer: { label: 'Charmer', abilities: { cha: 1, dex: 1, str: -1 }, align: { law: -1, good: 0 }, skills: ['persuasion', 'performance', 'deception'], classes: ['Bard', 'Sorcerer', 'Warlock'] },
  goblin: { label: 'Goblin', abilities: { dex: 1, con: 1, wis: -1, cha: -1 }, align: { law: -1, good: -1 }, skills: ['stealth', 'survival'], classes: ['Rogue', 'Druid'] }
};
/** The dice rule for an ability: favoured 5d6 keep best 3, neutral 4d6 keep best 3, against 3d6 straight. */
export function diceRule(lean, ab) {
  const v = (lean && lean.abilities && lean.abilities[ab]) || 0;
  return v > 0 ? { count: 5, keep: 3, notation: '5d6kh3', text: '5d6, keep the best 3' } : v < 0 ? { count: 3, keep: 3, notation: '3d6', text: '3d6' } : { count: 4, keep: 3, notation: '4d6kh3', text: '4d6, keep the best 3' };
}
/** Roll one score with a rule: {dice, kept, total}. */
export function rollScore(rng, rule) {
  const dice = Array.from({ length: rule.count }, () => 1 + Math.floor(rng() * 6)), kept = [...dice].sort((a, b) => b - a).slice(0, rule.keep);
  return { dice, kept, total: kept.reduce((a, b) => a + b, 0) };
}
/** Six scores for a leaning: {ab: {dice, kept, total, rule}}. */
export function quickScores(rng, lean, abilities) { const out = {}; for (const ab of abilities) { const rule = diceRule(lean, ab); out[ab] = { ...rollScore(rng, rule), rule: rule.notation }; } return out; }
const wpick = (rng, items, weight) => { const w = items.map(weight), sum = w.reduce((a, b) => a + b, 0); let r = rng() * sum; for (let i = 0; i < items.length; i++) { r -= w[i]; if (r < 0) return items[i]; } return items.at(-1); };
/** One of the nine alignments; the leaning shifts the odds but every square stays possible. */
export function pickAlignment(rng, lean) {
  const { law = 0, good = 0 } = (lean && lean.align) || {};
  return wpick(rng, ALIGNMENTS, a => { const i = ALIGNMENTS.indexOf(a), col = i % 3, row = Math.floor(i / 3);   // col 0 lawful .. 2 chaotic; row 0 good .. 2 evil
    const l = col === 0 ? law : col === 2 ? -law : 0, g = row === 0 ? good : row === 2 ? -good : 0; return Math.max(.25, 1 + 1.5 * l + 1.5 * g); });
}
const NAME_A = ['Vex', 'Bram', 'Tilda', 'Orrin', 'Mabel', 'Grix', 'Pip', 'Sorrel', 'Dunstan', 'Ysolde', 'Fennick', 'Hob', 'Marrow', 'Quill', 'Zeb', 'Ottoline', 'Brannoch', 'Wick', 'Thessaly', 'Garrick', 'Nim', 'Odalys', 'Rook', 'Sable', 'Tamsin'];
const NAME_B = ['of the Long Hall', 'Underbridge', 'Thistlewick', 'Ashgrove', 'Copperkettle', 'Nine-Fingers', 'the Unlikely', 'Bramblefoot', 'Quickstep', 'Greywater', 'Oddsock', 'Mudlark', 'the Thorough', 'Hollowell', 'Lanternjaw', 'Pennywhistle'];
/** A made-up name: a first name, usually with a family or by-name. */
export function randomName(rng) { const a = NAME_A[Math.floor(rng() * NAME_A.length)]; return rng() < .75 ? `${a} ${NAME_B[Math.floor(rng() * NAME_B.length)]}` : a; }
export const randomOf = (rng, list) => list.length ? list[Math.floor(rng() * list.length)] : '';
/** A random pick for one option of a system: kind is 'species' | 'background' | 'class'. A leaning favours its classes (three times the odds). */
export function randomOption(rng, kind, system = '5e', lean) {
  const sh = SHEETS[system] || SHEETS['5e'];
  if (kind === 'class') { const all = Object.keys(sh.classes || {}), fav = (lean && lean.classes) || []; return all.length ? wpick(rng, all, k => fav.includes(k) ? 3 : 1) : ''; }
  return randomOf(rng, sh[kind === 'species' ? 'species' : 'backgrounds'] || []);
}
/** Skills a class may take, chosen at random (favoured skills first); respects the class pick count. Returns {skill: 1}. */
export function pickSkills(rng, lean, rules, skillNames) {
  const pool = (rules && rules.skills) || skillNames, n = rules ? rules.pick : 2, fav = ((lean && lean.skills) || []).filter(s => pool.includes(s)), out = {};
  while (Object.keys(out).length < Math.min(n, pool.length)) { const k = Object.keys(out).length < fav.length && rng() < .8 ? randomOf(rng, fav.filter(s => !out[s])) || randomOf(rng, pool.filter(s => !out[s])) : randomOf(rng, pool.filter(s => !out[s])); out[k] = 1; }
  return out;
}
/** Give a standard array out by what the leaning favours: favoured abilities first, against last, ties in sheet order. */
export function arrayByLeaning(lean, abilities) {
  const order = [...abilities].sort((a, b) => ((lean && lean.abilities && lean.abilities[b]) || 0) - ((lean && lean.abilities && lean.abilities[a]) || 0)), out = {};
  order.forEach((ab, i) => { out[ab] = STANDARD_ARRAY[i]; }); return out;
}
/* PD-451: where each class puts the standard array, best first */
const CLASS_ORDER = { Barbarian: 'str con dex wis cha int', Bard: 'cha dex con wis int str', Cleric: 'wis con str dex cha int', Druid: 'wis con dex int cha str', Fighter: 'str con dex wis cha int', Monk: 'dex wis con str int cha', Paladin: 'str cha con wis dex int', Ranger: 'dex wis con str int cha', Rogue: 'dex con int wis cha str', Sorcerer: 'cha con dex wis int str', Warlock: 'cha con dex wis int str', Wizard: 'int con dex wis cha str', Artificer: 'int con dex wis cha str' };
/** The standard array laid out for a class, or null for a class we have no order for. */
export const arrayForClass = cls => CLASS_ORDER[cls] ? Object.fromEntries(CLASS_ORDER[cls].split(' ').map((ab, i) => [ab, STANDARD_ARRAY[i]])) : null;
/** A level-1 patch raised to `level`: average hit points, ability score increases on the class's first abilities, and the XP that level starts at. */
function raise(patch, system, level) {
  const sh = SHEETS[system] || SHEETS['5e'], order = (CLASS_ORDER[patch.class] || sh.abilities.join(' ')).split(' ');
  let ch = { ...newCharacter('x', system), ...structuredClone(patch) };
  for (let l = 1; l < Math.min(level, sh.maxLevel); l++) {
    const up = levelUp(ch); if (!up.ok) break; ch = up.character;
    if (!up.asi) continue;
    for (const [i, a] of order.entries()) { const b = order[i + 1], r = applyAsi(ch, { [a]: 2 }), r2 = r.ok || !b ? r : applyAsi(ch, { [a]: 1, [b]: 1 }); if (r2.ok) { ch = r2.character; break; } }
  }
  return { ...patch, level: ch.level, hp: ch.hp, stats: ch.stats, xp: sh.xp[ch.level - 1] };
}
/** A whole character patch (what Edit would hold) from random picks, ready for charOps.edit. scores: {ab: number} or null for a leaning roll. */
export function quickCharacter(rng, { system = '5e', leaning = 'balanced', name, scores, alignment = true, skills = true, gear = true, spells = true, species, background, class: cls0, level = 1 } = {}) {
  const sh = SHEETS[system] || SHEETS['5e'], lean = LEANINGS[leaning] || LEANINGS.balanced, cls = cls0 || randomOption(rng, 'class', system, lean), rules = classRules(cls, system);
  const rolled = scores ? null : quickScores(rng, lean, sh.abilities), base = scores || Object.fromEntries(sh.abilities.map(a => [a, rolled[a].total]));
  const patch = { name: name || randomName(rng), species: species ?? randomOption(rng, 'species', system), background: background ?? randomOption(rng, 'background', system), class: cls,
    stats: Object.fromEntries(sh.abilities.map(a => [a, { base: base[a] }])), proficient: { skills: skills ? pickSkills(rng, lean, rules, Object.keys(sh.skills)) : {}, saves: rules ? [...rules.saves] : [] }, level: 1, xp: 0 };
  if (rules) patch.hitDie = rules.die; if (alignment) patch.alignment = pickAlignment(rng, lean);
  let probe = { ...newCharacter('x', system), ...patch }; const g = hpGuide(probe); if (g) patch.hp = { max: g.first, cur: g.first };
  if (level > 1 && g) Object.assign(patch, raise(patch, system, level));   // PD-451
  probe = { ...newCharacter('x', system), ...patch };
  if (gear) { const items = startItems(probe); if (items.length) patch.items = items; }   // PD-444: nobody starts bare-handed
  if (spells) { const list = startSpells(probe); if (list.length) patch.spells = list; }
  return { patch, rolled };
}
