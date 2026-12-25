// The table's side of a rule set (docs/design/rule-sets.md): what the game at the table asks of the rules in g.rules. A leaf module, so src/table can import it
// without the sheet's chain; only pure parts hang on it. src/rulesets/index.js describes the members.
import * as check from './5e/check.js';
import * as turn from './5e/turn.js';
import * as down from './5e/down.js';
import * as conditions from './5e/conditions.js';
import * as distance from './5e/distance.js';
import * as rest from './5e/rest.js';
import * as reward from './5e/reward.js';
import { DEFAULT_RULES } from './default.js';

const FIVE = { known: true, check, turn, down, conditions, distance, rest, reward };
/** A set with no table parts of its own yet borrows 5e's (the ?debug toy, until step 3 of the design). */
export const TABLE_RULES = { '5e': FIVE, toy: FIVE };
/** Rules this version does not know: nothing hits, nothing is settled. */
export const UNKNOWN_TABLE = {
  known: false,
  check: { critDice: e => String(e || ''), natural: () => ({ nat20: false, nat1: false }), attackDie: (adv, dis, die) => { const r = die(); return { n: r, r1: r, r2: r }; }, hits: () => false, closeCrit: () => false, meets: () => false, save: () => ({ ok: false }), autoFails: () => false, takes: () => 0 },
  turn: { SPENDS: [], MOVES: {}, unspent: turn.unspent, freshMove: turn.freshMove, reach: speed => speed, moveCost: () => 'action', stanceCost: () => 'action', dodgeHinders: () => false, dodgeHelpsSave: () => false, reactionBack: reacted => reacted, reactionSpent: () => false, handCost: () => ({ ok: false, use: 'none', why: 'Rules not known here' }) },
  down: { fallen: down.fallen, getsUp: () => false, deathSave: x => x, hurtDown: x => x, blowAtZero: () => ({ n: 0, dead: false }), massive: () => false, stable: x => x, savesNow: () => false, tends: () => false, tallyWords: down.tallyWords },
  conditions: { LIST: [], clean: () => null, fromRider: () => ({}), onlyOne: () => false, holds: () => true, nextTurn: c => c, helpless: () => '', failsSave: () => false, speedLost: () => 0, standFt: () => 0, dyingEdges: () => ({ adv: [], dis: [] }), edges: () => ({ adv: [], dis: [] }) },
  distance: { feet: () => Infinity, alternates: () => false, step: () => null },
  rest: { KINDS: [], barred: () => '', wakes: () => false, spendsDice: () => false, diceOpen: () => false, botSpends: () => false, diceOk: () => false, diceWords: () => '', ends: t => t },
  reward: { MAX: 0, valid: () => false, share: () => 0, sharers: () => [], foeXp: foes => ({ total: 0, unknown: [...foes] }), scenes: () => 0 },
};
/** The rules of the table `g` (anything with `rules`); missing means 5e. */
export function rulesetOfTable(g) {
  const id = (g && g.rules) || DEFAULT_RULES;
  return Object.hasOwn(TABLE_RULES, id) ? TABLE_RULES[id] : UNKNOWN_TABLE;
}
