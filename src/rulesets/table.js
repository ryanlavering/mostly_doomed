// The table's side of a rule set (docs/design/rule-sets.md): what the game at the table asks of the rules in g.rules. A leaf module, so src/table can import it
// without the sheet's chain; only pure parts hang on it. src/rulesets/index.js describes the members.
import * as check from './5e/check.js';
import * as turn from './5e/turn.js';
import * as down from './5e/down.js';
import * as conditions from './5e/conditions.js';
import * as distance from './5e/distance.js';
import * as rest from './5e/rest.js';
import * as reward from './5e/reward.js';
import * as light from './5e/light.js';
import * as threat from './5e/threat.js';
import * as familiar from './5e/familiar.js';
import * as toyCheck from './toy/check.js';
import * as toyTurn from './toy/turn.js';
import * as toyDown from './toy/down.js';
import * as toyConditions from './toy/conditions.js';
import * as toyDistance from './toy/distance.js';
import * as pf2Check from './pf2/check.js';
import * as pf2Turn from './pf2/turn.js';
import * as pf2Down from './pf2/down.js';
import * as pf2Conditions from './pf2/conditions.js';
import * as pf2Distance from './pf2/distance.js';
import * as pf2Rest from './pf2/rest.js';
import * as pf2Reward from './pf2/reward.js';
import * as pf2Threat from './pf2/threat.js';
import { DEFAULT_RULES } from './default.js';

const FIVE = { known: true, check, turn, down, conditions, distance, rest, reward, light, threat, familiar };
/** Rules without darkness: every place is lit. */
const LIT = { LAMPS: {}, FUEL: 0, FOE_LAMP: '', darkvision: () => 0, monsterSight: () => 0, carriesLight: () => false, edges: () => ({ adv: [], dis: [] }) };
/** Rules without familiars. */
const NO_SPIRIT = { SPELL: '', COST: 0, SECS: 0, FORMS: {} };
// The ?debug toy (step 3 of the design) has its own check, turn, down, conditions and distance; rest and reward it borrows from 5e.
const TOY = { known: true, check: toyCheck, turn: toyTurn, down: toyDown, conditions: toyConditions, distance: toyDistance, rest, reward, light: LIT, threat, familiar: NO_SPIRIT };
// The second edition (MD-114): New game offers it as a trial (MD-127); light is still 5e's.
const PF2 = { known: true, check: pf2Check, turn: pf2Turn, down: pf2Down, conditions: pf2Conditions, distance: pf2Distance, rest: pf2Rest, reward: pf2Reward, light, threat: pf2Threat, familiar: NO_SPIRIT };
export const TABLE_RULES = { '5e': FIVE, toy: TOY, pf2: PF2 };
/** Rules this version does not know: nothing hits, nothing is settled. */
export const UNKNOWN_TABLE = {
  known: false,
  check: { evades: () => false, crits: false, armour: false, critDice: e => String(e || ''), natural: () => ({ nat20: false, nat1: false }), attackDie: (adv, dis, die) => { const r = die(); return { n: r, r1: r, r2: r }; }, hits: () => false, critHit: () => false, twice: false, edgeBonus: () => 0, crowds: false, flanks: false, sneakDice: () => '', sneaks: () => false, coverAc: ac => ac, closeCrit: () => false, meets: () => false, save: () => ({ ok: false }), outcome: () => ({ pass: false }), autoFails: () => false, takes: () => 0 },
  turn: { SPENDS: [], SAYS: turn.SAYS, left: () => [], take: () => null, giveBack: cur => cur, strikePenalty: () => 0, strikesOn: () => false, dashStrikes: false, moveSpends: () => null, MOVES: {}, unspent: turn.unspent, freshMove: turn.freshMove, reach: speed => speed, moveCost: () => 'action', stanceCost: () => 'action', dodgeHinders: () => false, dodgeHelpsSave: () => false, reckless: () => false, tightHurtsSave: () => false, coverSave: () => 0, reactionBack: reacted => reacted, reactionSpent: () => false, reacts: () => false, reactsWithin: false, reactsSecret: false, standSpends: () => null, raises: () => 0, extraAttacks: () => 0, blows: () => ({ n: 0, keys: [] }), handCost: () => ({ ok: false, use: 'none', why: 'Rules not known here' }) },
  down: { fateText: down.fateText, shortTally: down.shortTally, MARKS: down.MARKS, wounds: () => 0, critFalls: false, fallen: down.fallen, fallWords: down.fallWords, getsUp: () => false, deathSave: x => x, hurtDown: x => x, blowAtZero: () => ({ n: 0, dead: false }), massive: () => false, stable: x => x, savesNow: () => false, tends: () => false, TEND_DC: 0, tallyWords: down.tallyWords, saveName: down.saveName, saveMark: down.saveMark, hurtWords: down.hurtWords },
  conditions: { LIST: [], INSIDE: [], VALUED: [], toll: () => 0, turnStart: () => null, clean: () => null, leaves: () => ({}), fromRider: () => ({}), onlyOne: () => false, spared: () => false, holds: () => true, nextTurn: c => c, helpless: () => '', failsSave: () => false, speedLost: () => 0, standFt: () => 0, dyingEdges: () => ({ adv: [], dis: [] }), edges: () => ({ adv: [], dis: [] }) },
  distance: { feet: () => Infinity, alternates: () => false, squeeze: () => null, step: () => null },
  rest: { KINDS: [], WORDS: rest.WORDS, treats: () => 0, TREAT_DC: 0, treatDice: () => null, botTreats: () => false, barred: () => '', wakes: () => false, spendsDice: () => false, diceOpen: () => false, botSpends: () => false, diceOk: () => false, diceWords: () => '', ends: t => t },
  reward: { COIN: 1, MAX: 0, valid: () => false, share: () => 0, sharers: () => [], foeXp: foes => ({ total: 0, unknown: [...foes] }), scenes: () => 0 },
  light: LIT, familiar: NO_SPIRIT,
  threat: { budget: () => 0, worth: () => 0, crowd: () => 1, foe: () => false, leads: () => false, heads: () => false, MORALE: null, hardy: () => null, wards: () => null, knacks: () => null, auras: () => null, webs: () => false, spells: () => null, offturn: () => null, swallows: () => null, SPARE: 0, each: () => 0 },
};
/** The rules of the table `g` (anything with `rules`); missing means 5e. */
export function rulesetOfTable(g) {
  const id = (g && g.rules) || DEFAULT_RULES;
  return Object.hasOwn(TABLE_RULES, id) ? TABLE_RULES[id] : UNKNOWN_TABLE;
}
