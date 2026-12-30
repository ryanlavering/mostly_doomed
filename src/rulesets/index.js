// Rule sets (docs/design/rule-sets.md): the game asks the character's rule set what to show; screens never name AC, Speed or spell slots themselves.
// A rule set answers:
//   dead(c)              true when the sheet says the character is dead
//   facts(c, packRef)    ordered [{id, label, short, value, head?: false, dom?}]: `short` is what a tile says, `label` what it means, head:false stays off the sheet's head
//   card(c, packRef)     {identity, facts, down, attack, pips: {label, groups: [{id, name, n, left}]} | null, conditions, progress, tags: [{text, due, act?: 'choices' | 'levelup'}], note}
//   publicCard(card)     {identity, facts, down, conditions}: only what the table's public card holds
//   powers(c)            optional: class features the table can use, [{id, kind, name, time, left, ...}] (5e/powers.js says the kinds)
//   forms(c, pool, info)  optional: the beasts a character can turn into (5e/shape.js)
//   heed(c)              optional: how likely a bot is to follow an order, 0..1
//   nerve(c)             optional: how a bot leans when the party votes to stand (above 0) or flee (below)
//   settle(c)            optional: what a bot decides where the sheet leaves a choice open: {patch, words} or null
//   stock(kind, level, rng, shop)   optional: what a trader keeps, [{name, type, cp, q}] (5e/wares.js); bed = a night at an inn in copper
//   shopping(c, trader, h)   optional: the next deal a bot makes there, or null (shopping.js)
//   priced(name), shop(q, max), carried(item)   optional: a price list of its own; an item as this set's sheets hold it (pf2/wares.js)
//   gear                 optional: how a found weapon or armor is judged where 5e's ways do not hold, {ac, trained, sneaks} (src/gear.js)
//   ref(packRef), defense(c)   optional: the pack with this set's own weapons in it; {ac, speed} for the table's card, by its own armor rules
//   head(c, packRef)     the sheet: {down, facts, progress, attacks: [{name, hit: {key, text}, dmg: {key, text} | null}], abilities: [{id, label, value}], advice: {armor, other}}
// progress is {value, label, text, ready, dom} or null. down is '' or the words for someone at 0 HP.
// At the table (table.js, by the table's g.rules: rulesetOfTable(g), or UNKNOWN_TABLE) a rule set also answers, in pure modules:
//   check                attacks, saves and checks: hits(total, ac, nat20, nat1), critHit, coverAc, twice (what helps is a second die) or edgeBonus (a number), crowds, attackDie, natural, critDice, closeCrit, meets(total, dc), save, outcome(total, dc, nat20, nat1) ({pass, deg}: 2 or -1 for a critical one), autoFails, takes(e, n, saved, deg, evasive), evades(who) (Evasion: who = {name} of a monster or {cls, level}) (5e/check.js)
//   turn                 what a turn holds: SPENDS, SAYS (its words on the controls), left(u) (what is left, in words), unspent, strikePenalty, strikesOn (one more Strike for another action), dashStrikes, freshMove, reach, MOVES (dash, disengage), moveCost, stanceCost, dodgeHinders, dodgeHelpsSave, reckless(cls, level) (may this hero attack recklessly), tightHurtsSave, coverSave, reactionBack, reactionSpent, reacts(who), reactsWithin, reactsSecret, standSpends, raises(who) (a shield), handCost (5e/turn.js)
//   down                 at 0 HP: fallen(dead, crit, wounds), critFalls, wounds(was, now, n), deathSave, getsUp, hurtDown, blowAtZero, massive, stable, savesNow, tends, tallyWords, saveName, saveMark, hurtWords, fateText, shortTally, MARKS (5e/down.js)
//   threat               how big a fight fits the party: budget(levels), worth(cr, levels), crowd(n), foe, leads, SPARE, each, hardy(name), wards(name) (what helps with saves), knacks(name) (what it does besides its attacks), auras(name) (what it does to those who come near), spells(name) (what it casts in a fight), offturn(name) (Parry, legendary actions), swallows(name) (whom it swallows, and what that does) (5e/threat.js)
//   conditions           LIST, INSIDE (those of whoever was swallowed), VALUED (those with a number), clean, nextTurn, toll(vals, what, ability) (what the numbers take off), turnStart(vals) (actions lost), edges and the rest (5e/conditions.js, pf2/conditions.js)
//   distance, rest, reward   the other table parts (5e/*.js; the ?debug toy has its own check, turn, down, conditions and distance in toy/)
// A set this version does not know: the table is shown and kept, the ops these decide change nothing (RULE_OPS in src/table/pd-game.js) and no bot plays.
import { SHEETS } from '../characters.js';
import five from './5e/facts.js';
import pf2 from './pf2/facts.js';
import toy from './toy/facts.js';

export { rulesetOfTable, TABLE_RULES, UNKNOWN_TABLE } from './table.js';

export const RULESETS = { '5e': five, pf2, toy };
/** A rule set this version does not know: the character is shown by name and HP, and never changed. */
export const UNKNOWN = {
  known: false,
  dead: () => false,
  facts: () => [],
  card: () => ({ identity: '', facts: [], down: '', attack: '', pips: null, conditions: [], progress: null, tags: [], note: 'Rules not known here' }),
  publicCard: () => ({ identity: '', facts: [], down: '', conditions: [], note: 'Rules not known here' }),
};
/** The rule set of a character (or anything with `system`); missing means 5e. */
export function rulesetOf(c) {
  const id = (c && c.system) || '5e';
  return Object.hasOwn(SHEETS, id) && Object.hasOwn(RULESETS, id) ? RULESETS[id] : UNKNOWN;
}
