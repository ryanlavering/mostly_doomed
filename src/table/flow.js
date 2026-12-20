/* PD-347: the action sequence graph of a D&D encounter, as data. Pure (no DOM, no imports) so it can move to lib/game_table with the rest of the table.
   It describes the game, not the screen: stages in order, the steps inside each stage, who may take a step, the table op that records it (null = not modelled yet), and where each step leads.
   The UI is judged against it: at any moment the controls a person needs should be the ones for the steps that are open to them (see docs/design/encounter-flow.md).
   Vocabulary follows docs/design/game-script-language.md: a step is a verb, a stage is a phase of the turn structure, `guard` is a condition, `then` is the transition.
   actor: 'dm' | 'player' (the owner of the acting character; a bot plays that seat when the character is flagged) | 'any' | 'system' (the reducer, on a state change)
   status: 'built' | 'partial' | 'manual' (the table does it by hand, outside the game state) | 'missing' */

export const STAGES = [
  {id: 'arrive', title: 'Arrive',        who: 'everyone', about: 'Open the app, pick Just me or a Table, join or create it.'},
  {id: 'party',  title: 'Assemble party', who: 'everyone', about: 'Characters on the table, who plays each (a person or a bot), who is DM.'},
  {id: 'scene',  title: 'Set the scene',  who: 'dm',       about: 'The map and everything on it: terrain, doors, monsters, NPCs, rewards, secrets.'},
  {id: 'explore', title: 'Explore',       who: 'everyone', about: 'Free movement and interaction until something forces initiative.'},
  {id: 'initiative', title: 'Initiative', who: 'dm',       about: 'A monster is in view: everyone rolls and the order is set.'},
  {id: 'combat', title: 'Combat',         who: 'everyone', about: 'Rounds of turns: move, action, bonus action, reaction, until one side is done.'},
  {id: 'after',  title: 'Aftermath',      who: 'everyone', about: 'The fight report, rewards, rest, then the next map or the end of the session.'},
];

/** Steps in the order a table would meet them. `ops` are table reducer ops (src/table/pd-game.js, encounter.js); `ui` names the control that offers the step today (null = none). */
export const STEPS = [
  // arrive
  {id: 'enter',      stage: 'arrive', actor: 'any',    does: 'Choose Just me or a Table; join or create it', ops: [], status: 'built', then: ['share-char']},
  // party
  {id: 'share-char', stage: 'party', actor: 'player', does: 'Offer a character from my bag to the table', ops: ['g/share', 'g/unshare'], status: 'built', then: ['seat-char', 'claim-char']},
  {id: 'seat-char',  stage: 'party', actor: 'dm',     does: 'Add a shared or fresh character to the party; say whether a bot plays it', ops: ['g/seat', 'g/unseat', 'g/card', 'g/token'], status: 'built', then: ['pick-map']},
  {id: 'claim-char', stage: 'party', actor: 'player', does: 'Ask to take over a character another device holds', ops: ['g/claim', 'g/claimdone'], status: 'built', then: []},
  {id: 'bot-toggle', stage: 'party', actor: 'player', does: 'Hand a character to a bot, or take it back (AFK)', ops: ['g/autoplay'], status: 'built', then: [], any_time: true},
  {id: 'dm-role',    stage: 'party', actor: 'dm',     does: 'Hand the DM role to another member', ops: ['g/dm'], status: 'built', then: [], any_time: true},
  // scene
  {id: 'pick-map',   stage: 'scene', actor: 'dm',     does: 'Create, generate or load the map (terrain, doors, secrets)', ops: ['g/map'], status: 'built', then: ['populate']},
  {id: 'populate',   stage: 'scene', actor: 'dm',     does: 'Put monsters, NPCs and rewards on it, hidden or shown', ops: ['g/loot', 'g/token'], status: 'built', then: ['place-party']},
  {id: 'place-party', stage: 'scene', actor: 'dm',    does: 'Set where each character starts', ops: ['g/place', 'g/unplace'], status: 'built', then: ['rules', 'open-enc']},
  {id: 'rules',      stage: 'scene', actor: 'dm',     does: 'Choose movement rules (diagonals, who may move)', ops: ['g/mode'], status: 'built', then: ['open-enc', 'move-free']},
  {id: 'open-enc',   stage: 'scene', actor: 'dm',     does: 'Start the encounter: send the map to the players, open free movement', ops: ['g/enc'], status: 'built', then: ['queue-move']},
  // explore (phase 'free')
  {id: 'queue-move', stage: 'explore', actor: 'player', does: 'Queue a move for my character (retract it, or wait for release)', ops: ['g/queue', 'g/unqueue'], status: 'built', then: ['release-move', 'door', 'take-loot', 'search-loot']},
  {id: 'release-move', stage: 'explore', actor: 'dm',  does: 'Release queued moves one at a time (bots are released by the DM device)', ops: ['g/qgo'], status: 'built', then: ['reveal', 'monster-seen', 'queue-move']},
  {id: 'move-free',  stage: 'explore', actor: 'any',   does: 'Move without a queue (modes: any, turn, dm)', ops: ['g/move'], status: 'built', then: ['reveal', 'monster-seen', 'move-free']},
  {id: 'reveal',     stage: 'explore', actor: 'system', does: 'Cells come into view (sight) or the DM reveals them', ops: ['g/map'], status: 'built', then: ['monster-seen']},
  {id: 'door',       stage: 'explore', actor: 'player', does: 'Open, close, unlock or search at a door; the DM resolves', ops: ['g/dreq', 'g/dres'], status: 'built', then: ['reveal']},
  {id: 'take-loot',  stage: 'explore', actor: 'player', does: 'Take a reward or free a captive within reach', ops: ['g/take'], status: 'built', then: []},
  {id: 'ask-dm',     stage: 'explore', actor: 'player', does: 'Ask the DM for something that needs a ruling', ops: ['g/req', 'g/reqdone'], status: 'built', then: [], any_time: true},
  {id: 'check-roll', stage: 'explore', actor: 'any',    does: 'Roll a check or a secret roll', ops: ['g/roll'], status: 'built', then: [], any_time: true},
  {id: 'search-loot', stage: 'explore', actor: 'player', does: 'Search for hidden loot or hand-placed secrets', ops: [], status: 'missing', then: ['take-loot'], note: 'PD-345'},
  {id: 'monster-seen', stage: 'explore', actor: 'system', does: 'A monster comes into view: free movement stops', ops: [], status: 'built', then: ['surprise', 'roll-init'], guard: 'visibleMonsters(g).length > 0'},
  {id: 'surprise',   stage: 'initiative', actor: 'dm', does: 'Decide who is surprised', ops: [], status: 'missing', then: ['roll-init']},
  // initiative (phase 'rolling')
  {id: 'roll-init',  stage: 'initiative', actor: 'dm', does: 'Roll initiative for the party and the monsters in view', ops: ['g/init'], status: 'built', then: ['turn-start']},
  // combat (phase 'combat'); a turn is a loop over the order
  {id: 'turn-start', stage: 'combat', actor: 'system', does: 'The next living token in order is up (a new round when the order wraps)', ops: ['g/endturn'], status: 'built', then: ['turn-move', 'turn-action', 'turn-end']},
  {id: 'turn-move',  stage: 'combat', actor: 'player', does: 'Move up to speed; leaving reach offers opportunity attacks', ops: ['g/move'], status: 'built', then: ['opp-attack', 'turn-action']},
  {id: 'turn-action', stage: 'combat', actor: 'player', does: 'Spend the action (attack, cast, dash, disengage, dodge, help, hide, use)', ops: ['g/eact', 'g/act'], status: 'partial', then: ['apply-effect', 'area', 'turn-bonus'], note: 'the table tracks that it was spent, not which action; attack and cast go through the sheet'},
  {id: 'turn-bonus', stage: 'combat', actor: 'player', does: 'Spend the bonus action', ops: ['g/eact'], status: 'built', then: ['turn-end']},
  {id: 'opp-attack', stage: 'combat', actor: 'player', does: 'A reactor takes or passes an opportunity attack', ops: ['g/react'], status: 'built', then: []},
  {id: 'apply-effect', stage: 'combat', actor: 'any',   does: 'Damage, healing or a condition lands on a character', ops: ['g/fx', 'g/fxdone', 'g/proj'], status: 'built', then: ['down']},
  {id: 'area',       stage: 'combat', actor: 'any',    does: 'A spell area is placed; saves are rolled per target', ops: ['g/tpl', 'g/tplsave', 'g/tplclose'], status: 'built', then: ['apply-effect']},
  {id: 'down',       stage: 'combat', actor: 'dm',     does: 'Mark a token down or fled', ops: ['g/down'], status: 'built', then: ['death-saves', 'turn-end', 'fight-over']},
  {id: 'death-saves', stage: 'combat', actor: 'player', does: 'A character at 0 HP makes death saves', ops: [], status: 'missing', then: []},
  {id: 'turn-end',   stage: 'combat', actor: 'player', does: 'End the turn (a bot ends its own; the DM device plays monsters)', ops: ['g/endturn'], status: 'built', then: ['turn-start']},
  {id: 'fight-over', stage: 'combat', actor: 'system', does: 'Every foe in the order is down or fled: back to free movement with a report', ops: [], status: 'built', then: ['report']},
  // after
  {id: 'report',     stage: 'after', actor: 'system',  does: 'Show the fight report (rounds, foes, party down)', ops: [], status: 'built', then: ['take-loot', 'rest', 'next-map']},
  {id: 'rest',       stage: 'after', actor: 'any',     does: 'Short or long rest', ops: [], status: 'manual', then: ['next-map'], note: 'on the sheet'},
  {id: 'next-map',   stage: 'after', actor: 'dm',      does: 'Move the party to another saved map, or leave the map', ops: ['g/leave'], status: 'built', then: ['place-party']},
  {id: 'end-enc',    stage: 'after', actor: 'dm',      does: 'Stop the encounter (any time)', ops: ['g/enc'], status: 'built', then: [], any_time: true},
];

/** Every table op that should appear in some step (or in OPS_ELSEWHERE). The spec fails when a new op is added without a place in the flow. */
export const OPS_ELSEWHERE = [];

export const stageOf = id => STAGES.find(s => s.id === id);
export const stepsIn = stage => STEPS.filter(s => s.stage === stage);
export const opsInFlow = () => new Set([...STEPS.flatMap(s => s.ops), ...OPS_ELSEWHERE]);

/** Which stage the table is in, from the game state alone. Mirrors the phases of g.enc. */
export function stageNow(g) {
  if (!g.map) return Object.keys(g.cards || {}).length ? 'scene' : 'party';
  const e = g.enc;
  if (!e) return 'scene';
  if (e.phase === 'rolling') return 'initiative';
  if (e.phase === 'combat') return 'combat';
  return e.report ? 'after' : 'explore';
}

/** The steps open to this person right now: in the current stage, for their role, plus the any-time steps. `role` is 'dm' or 'player'. */
export function openSteps(g, role) {
  const st = stageNow(g);
  const mine = s => s.actor === 'any' || s.actor === role || (role === 'dm' && s.actor === 'player');   // the DM can act for any seat
  return STEPS.filter(s => s.status !== 'missing' && s.actor !== 'system' && (s.any_time || s.stage === st) && mine(s));
}
