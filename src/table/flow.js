/* PD-347: the action sequence graph of a D&D encounter, as data. Pure (no DOM, no imports) so it can move to lib/game_table with the rest of the table.
   It describes the game, not the screen: stages in order, the steps inside each stage, who may take a step, the table op that records it ([] = none), and where each step leads.
   The UI is judged against it: at any moment the controls a person needs are the ones for the steps that are open to them (docs/design/encounter-flow.md, encounter-ui-design.md).
   Vocabulary follows docs/design/game-script-language.md: a step is a verb, a stage is a phase of the turn structure, `guard` is a condition, `then` is the transition.
   actor:    'dm' | 'player' (the owner of the acting character; a bot plays a flagged seat) | 'any' | 'system' (the reducer, or an automation on the DM or holding device)
   fallback: 'dm' on a system step: the DM can do it by hand when the automation is off or stuck.
   also:     stage ids where the step is open besides its own (explore controls stay usable in the aftermath, doors work in combat).
   status:   'built' | 'partial' | 'manual' (done outside the game state) | 'missing' */

export const STAGES = [
  {id: 'party',  title: 'Assemble party', who: 'everyone', about: 'Open the app, pick Just me or a Table, bring characters, say who plays each (a person or a bot).'},
  {id: 'scene',  title: 'Set the scene',  who: 'dm',       about: 'The map and everything on it: party, monsters, NPCs, rewards, secrets, then Start.'},
  {id: 'explore', title: 'Explore',       who: 'everyone', about: 'Free movement and interaction until something forces initiative.'},
  {id: 'initiative', title: 'Initiative', who: 'everyone', about: 'A monster is in view: each human rolls their own, bots and monsters are rolled for, then the order is set.'},
  {id: 'combat', title: 'Combat',         who: 'everyone', about: 'Rounds of turns: move, action, bonus action, reaction, until one side is done.'},
  {id: 'after',  title: 'Aftermath',      who: 'everyone', about: 'The fight report, rewards, rest, then the next map. Exploring stays open.'},
];

/** Steps in the order a table would meet them. `ops` are table reducer ops (src/table/pd-game.js, encounter.js). */
export const STEPS = [
  // party (arriving is part of it: the person is at the table or about to be)
  {id: 'enter',       stage: 'party', actor: 'any',    does: 'Choose Just me or a Table; join or create it', ops: [], status: 'built', then: ['game-rules', 'bring-char', 'share-char']},
  {id: 'bring-char',  stage: 'party', actor: 'player', does: 'Publish my own character card and token to the table', ops: ['g/card', 'g/token'], status: 'built', then: ['place-party']},
  {id: 'game-rules',  stage: 'party', actor: 'system', does: 'A new game records its rule set, once, before anybody is in it', ops: ['g/rules'], status: 'built', then: []},
  {id: 'share-char',  stage: 'party', actor: 'player', does: 'Offer a character from my bag so the DM or a bot seat can use it', ops: ['g/share', 'g/unshare'], status: 'built', then: ['seat-char', 'claim-char']},
  {id: 'seat-char',   stage: 'party', actor: 'dm',     does: 'Add a shared or fresh character to the party; say whether a bot plays it', ops: ['g/seat', 'g/unseat'], status: 'built', then: ['pick-map']},
  {id: 'own-table',   stage: 'party', actor: 'system', does: 'Say that this table runs itself and takes guests (a Just me game with others here)', ops: ['g/own'], status: 'built', then: [], any_time: true},
  {id: 'guest-sit',   stage: 'party', actor: 'player', does: 'A guest takes over a hero a bot plays', ops: ['g/sit'], status: 'built', then: [], any_time: true},
  {id: 'guest-stand', stage: 'party', actor: 'player', does: 'Give a guest\'s hero back to the bots (on leaving, or when the guest is gone)', ops: ['g/stand'], status: 'built', then: [], any_time: true},
  {id: 'claim-char',  stage: 'party', actor: 'player', does: 'Ask to take over a character another device holds', ops: ['g/claim', 'g/claimdone'], status: 'built', then: []},
  // scene
  {id: 'pick-map',    stage: 'scene', actor: 'dm',     does: 'Create, generate or load the map (terrain, doors, secrets)', ops: ['g/map'], status: 'built', note: 'PD-458: map edit mode (Edit map / Build a map); the players get it at Done', then: ['place-party']},
  {id: 'place-party', stage: 'scene', actor: 'dm',     does: 'Set where each character starts', ops: ['g/place', 'g/unplace'], status: 'built', then: ['newcomer', 'populate', 'rules', 'allow-rules', 'open-enc']},
  {id: 'populate',    stage: 'scene', actor: 'dm',     does: 'Put monsters, NPCs and rewards on the map, hidden or shown (needs a placed character)', ops: ['g/loot', 'g/token', 'g/unloot'], status: 'built', then: ['rules', 'open-enc'], note: 'Populate again removes what an earlier one placed, revealed or not (design mode: sight reveals are provisional)'},
  {id: 'rules',       stage: 'scene', actor: 'dm',     does: 'Choose movement rules (diagonals, who may move)', ops: ['g/mode'], status: 'built', then: ['open-enc', 'move-free']},
  {id: 'lamp', stage: 'explore', actor: 'player', does: 'Light a torch, a lamp or the Light spell in a dark place; bots do it by themselves', ops: ['g/lamp'], status: 'built', then: ['reveal-sight', 'monster-seen'], also: ['combat', 'after'], note: 'MD-102; in a fight it is the action'},
  {id: 'move-free',   stage: 'scene', actor: 'any',    does: 'Move without a queue (modes: any, turn, dm)', ops: ['g/move'], status: 'built', then: ['reveal-sight', 'monster-seen'], also: ['explore', 'after'], note: 'players: only with no encounter; in mode turn the guard is the legacy tracker\'s active row'},
  {id: 'open-enc',    stage: 'scene', actor: 'dm',     does: 'Start the encounter: send the map to the players, open free movement', ops: ['g/enc'], status: 'built', then: ['lamp', 'queue-move', 'order', 'declare']},
  // explore (phase 'free')
  {id: 'queue-move',  stage: 'explore', actor: 'player', does: 'Queue a move for my character (retract it, or wait for release)', ops: ['g/queue', 'g/unqueue'], status: 'built', then: ['release-move', 'door', 'take-loot', 'search-body', 'examine', 'event-log', 'search-loot'], also: ['after']},
  {id: 'declare',     stage: 'explore', actor: 'player', does: 'Tell the DM what I am about to do, when the DM wants to be asked; take it back', ops: ['g/decl', 'g/declx'], status: 'built', then: ['answer-decl'], also: ['combat', 'after'], note: 'PD-425: nothing is rolled or spent before the answer'},
  {id: 'answer-decl', stage: 'explore', actor: 'dm', does: 'Allow, hold or deny what a player is about to do; no answer allows it when the countdown ends', ops: ['g/declans'], status: 'built', then: ['door', 'take-loot', 'queue-move'], also: ['combat', 'after']},
  {id: 'send-result', stage: 'combat', actor: 'dm', does: 'See what the dice gave before the players do, and send it as it is or changed', ops: ['g/res', 'g/reshold', 'g/resend', 'g/resdone'], status: 'built', then: ['apply-effect', 'turn-end'], note: 'PD-425: rolled in a fight; no answer sends it when the countdown ends'},
  {id: 'allow-rules', stage: 'scene', actor: 'dm', does: 'Choose which kinds of action the DM is asked about, and the countdown', ops: ['g/allowset'], status: 'built', then: ['open-enc'], also: ['explore', 'combat', 'after']},
  {id: 'release-move', stage: 'explore', actor: 'dm',   does: 'Release queued moves one at a time', ops: ['g/qgo', 'g/idle'], status: 'built', then: ['reveal-sight', 'reveal-manual', 'monster-seen', 'queue-move', 'door', 'take-loot', 'examine', 'end-enc'], also: ['after'], note: 'a bot\'s queued move is released by the DM device'},
  {id: 'reveal-sight', stage: 'explore', actor: 'system', does: 'Cells come into view by line of sight (DM device setting)', ops: ['g/map'], status: 'built', then: ['monster-seen', 'join-init', 'feat-seen'], also: ['after'], guard: 'Reveal by sight is on'},
  {id: 'reveal-manual', stage: 'explore', actor: 'dm', does: 'Reveal or hide cells and tokens by hand', ops: ['g/place'], status: 'built', then: ['monster-seen'], also: ['after', 'combat']},
  {id: 'door',        stage: 'explore', actor: 'player', does: 'Open, close, unlock or search at a door (bots ask too)', ops: ['g/dreq'], status: 'built', then: ['door-resolve'], also: ['combat', 'after']},
  {id: 'door-resolve', stage: 'explore', actor: 'system', does: 'The DM device settles the request (d20 against a fixed number) and logs it', ops: ['g/dres'], status: 'built', then: ['reveal-sight'], also: ['combat', 'after']},
  {id: 'take-loot',   stage: 'explore', actor: 'player', does: 'Take a reward or free a captive within reach', ops: ['g/take', 'g/loot'], status: 'built', then: ['chest-open'], also: ['combat', 'after']},
  {id: 'feat-seen',   stage: 'explore', actor: 'system', does: 'A thing in the room (an altar, a well) comes into view: its mark, its name and its sentence', ops: ['g/feats'], status: 'built', then: ['look-feat', 'provoke', 'patron', 'herd', 'trade'], also: ['combat', 'after'], guard: 'The house rule has them on'},
  {id: 'look-feat',   stage: 'explore', actor: 'player', does: 'Look a thing in the room over from next to it, once each (the action in a fight)', ops: ['g/featlook'], status: 'built', then: ['feat-told', 'patron', 'saga'], also: ['combat', 'after']},
  {id: 'feat-told',   stage: 'explore', actor: 'system', does: 'The DM device says what the look showed: a sentence, a small prize, a hidden door, or nothing more to see', ops: ['g/feattold'], status: 'built', then: [], also: ['combat', 'after']},
  {id: 'provoke',     stage: 'explore', actor: 'player', does: 'Start a fight with a guest of a tavern who has done nothing yet', ops: ['g/provoke'], status: 'built', then: ['patron'], also: ['after']},
  {id: 'patron',      stage: 'explore', actor: 'system', does: 'A crowded, insulted or attacked guest says so, or gets up with the whole crew: then they are monsters on the board', ops: ['g/patron'], status: 'built', then: ['monster-seen'], also: ['after']},
  {id: 'herd',        stage: 'explore', actor: 'system', does: 'An animal gets out of somebody\'s way, or runs off', ops: ['g/herd'], status: 'built', then: [], also: ['combat', 'after'], note: 'MD-253; house rule'},
  {id: 'trade',       stage: 'explore', actor: 'player', does: 'Buy from or sell to a trader next to you, or pay an inn for the night (a long rest for everybody); never in a fight', ops: ['g/trade'], status: 'built', then: ['rest'], also: ['after']},
  {id: 'search-body', stage: 'explore', actor: 'player', does: 'Search the body of a fallen monster from on or next to it, once (the action in a fight)', ops: ['g/search'], status: 'built', then: ['body-found'], also: ['combat', 'after']},
  {id: 'chest-open',  stage: 'explore', actor: 'system', does: 'The DM device says what an opened chest held; now and then the chest is a mimic, and the fight begins', ops: ['g/chest'], status: 'built', then: ['monster-seen'], also: ['combat', 'after'], note: 'MD-175; house rule'},
  {id: 'body-found',  stage: 'explore', actor: 'system', does: 'The DM device rolls what the body held; it goes to the searcher; in a place the party comes back to, the bodies lie as they lay', ops: ['g/searched', 'g/bodies'], status: 'built', then: [], also: ['combat', 'after']},
  {id: 'examine',     stage: 'explore', actor: 'player', does: 'Look over a captive or reward within reach (asks the DM what it takes to learn about it)', ops: ['g/exam'], status: 'built', then: ['request-check'], also: ['combat', 'after']},
  {id: 'request-check', stage: 'explore', actor: 'dm',   does: 'Call for a skill check (Perception, Investigation, Medicine, Insight, Survival) with a DC', ops: ['g/check', 'g/try'], status: 'built', then: ['answer-check'], also: ['combat', 'after']},
  {id: 'answer-check', stage: 'explore', actor: 'player', does: 'Roll the check; the DC decides pass or fail (a failed look leaves its condition unknown)', ops: ['g/checkres'], status: 'built', then: ['reveal-fact', 'take-loot'], also: ['combat', 'after']},
  {id: 'reveal-fact', stage: 'explore', actor: 'dm',     does: 'Tell the table what a passed look showed, or dismiss a failed one', ops: ['g/know', 'g/exdone'], status: 'built', then: ['take-loot'], also: ['combat', 'after']},
  {id: 'event-log',   stage: 'explore', actor: 'system', does: 'Show the last few lines of what the bots and monsters did (attacks, heals)', ops: ['g/elog'], status: 'built', then: [], also: ['combat', 'after']},
  {id: 'search-loot', stage: 'explore', actor: 'player', does: 'Search for hidden loot or hand-placed secrets', ops: [], status: 'missing', then: ['take-loot'], also: ['after'], note: 'PD-345'},
  {id: 'monster-seen', stage: 'explore', actor: 'system', does: 'A monster comes into view: free movement stops', ops: [], status: 'built', then: ['surprise', 'roll-init', 'auto-init'], guard: 'visibleMonsters(g).length > 0'},
  {id: 'end-enc',     stage: 'explore', actor: 'dm',     does: 'Stop the encounter and go back to setting the scene on the same map', ops: ['g/enc'], status: 'built', then: [], also: ['after']},
  // initiative (phase 'rolling')
  {id: 'surprise',    stage: 'initiative', actor: 'dm',     does: 'Decide who is surprised', ops: [], status: 'missing', then: ['roll-init', 'auto-init']},
  {id: 'roll-init',   stage: 'initiative', actor: 'player', does: 'Roll my own character\'s initiative', ops: ['g/init'], status: 'partial', then: ['turn-start'], note: 'owner decision 2026-12-20 (W8): humans roll their own; today the DM device submits one g/init for everyone'},
  {id: 'auto-init',   stage: 'initiative', actor: 'system', fallback: 'dm', does: 'Roll for bots and monsters; the DM can roll for anyone who is away', ops: [], status: 'built', then: ['turn-start'], note: 'today: for everyone, as soon as the phase flips to rolling'},
  // combat (phase 'combat'); a turn is a loop over the order
  {id: 'turn-start',  stage: 'combat', actor: 'system', does: 'The next living token in order is up (a new round when the order wraps)', ops: [], status: 'built', then: ['lamp', 'unstep', 'order', 'turn-move', 'turn-action', 'turn-hands', 'turn-bonus', 'other', 'turn-end', 'bot-turn', 'ready-go', 'join-init', 'end-fight'], note: 'entered by g/endturn or g/down'},
  {id: 'turn-move',   stage: 'combat', actor: 'player', does: 'Move up to speed; leaving reach offers opportunity attacks', ops: ['g/move'], status: 'built', then: ['opp-attack', 'turn-action', 'turn-end']},
  {id: 'turn-action', stage: 'combat', actor: 'player', does: 'Spend the action (attack, cast, dash, disengage, dodge, escape a grapple, help, hide, use)', ops: ['g/eact', 'g/act', 'g/stance', 'g/struck', 'g/rider', 'g/cast', 'g/power', 'g/boon', 'g/strike'], status: 'partial', then: ['rescue', 'send-result', 'apply-effect', 'area', 'turn-bonus', 'turn-move', 'turn-end'], note: 'the table tracks that it was spent, not which one; g/act (dash, disengage) spends it; attack and cast go through the sheet; g/stance is Dodge, Help, Hide and Ready (stance.js), g/struck uses up a Help or a hiding place; a mark set by hand (g/eact hand) can be taken back with undo on the same turn'},
  {id: 'turn-hands', stage: 'combat', actor: 'player', does: 'Draw, stow or drop a weapon or shield (one draw or stow a turn is free, the next uses the action; a shield uses the action; dropping is free)', ops: ['g/hand'], status: 'built', then: ['turn-action', 'turn-move', 'turn-end'], note: 'PD-365; the sheet\'s Equipped box goes through the same rule'},
  {id: 'turn-bonus',  stage: 'combat', actor: 'player', does: 'Spend the bonus action', ops: [], status: 'built', then: ['apply-effect', 'area', 'turn-move', 'turn-end'], note: 'g/eact with act bonus; a mark set by hand can be taken back with undo on the same turn'},
  {id: 'other',      stage: 'combat', actor: 'player', does: 'Say in your own words what the character tries (Other in the palette)', ops: ['g/try', 'g/tryclose'], status: 'built', then: ['other-rule'], note: 'PD-413; one idea at a time; the action is spent only if the DM says so'},
  {id: 'other-rule', stage: 'combat', actor: 'dm',     does: 'Rule on the idea: ask for a check, allow it or not, say what it costs and what happens', ops: ['g/tryres'], status: 'built', then: ['other-roll', 'apply-effect', 'turn-bonus', 'turn-move', 'turn-end'], also: ['explore', 'after']},
  {id: 'other-roll', stage: 'combat', actor: 'player', does: 'Roll the check the DM asked for', ops: ['g/tryroll'], status: 'built', then: ['other-rule'], also: ['explore', 'after']},
  {id: 'ready-go',   stage: 'combat', actor: 'player', does: 'Use the attack readied on an earlier turn (a reaction), or let this chance pass', ops: ['g/ready'], status: 'built', then: ['apply-effect', 'down'], note: 'PD-413; a bot\'s or monster\'s turn waits up to 10 seconds after a move into reach'},
  {id: 'opp-attack',  stage: 'combat', actor: 'player', does: 'A reactor takes or passes an opportunity attack', ops: ['g/react'], status: 'partial', then: [], note: 'reactions reset by the legacy tracker\'s round, not g.enc.round (W2)'},
  {id: 'off-turn',    stage: 'combat', actor: 'system', does: 'A monster parries a melee hit with its reaction, or takes a legendary action at the end of somebody else\'s turn', ops: ['g/parry', 'g/legend'], status: 'partial', then: ['apply-effect', 'swallow', 'down'], note: 'MD-181, MD-182 (offturn.js); the attacks and areas (MD-184) among the legendary actions. On autopilot by itself, else the DM is asked (MD-185, legendpane.js)'},
  {id: 'swallow',     stage: 'combat', actor: 'system', does: 'A monster swallows somebody it holds, or gives them back when it is hurt from inside', ops: ['g/swallow', 'g/spit', 'g/pull'], status: 'built', then: ['apply-effect', 'down', 'turn-end'], note: 'MD-186 (gullet.js, gutrun.js); the DM can also drag them out by a forced move'},
  {id: 'apply-effect', stage: 'combat', actor: 'any',   does: 'Damage or healing lands on a character', ops: ['g/fx', 'g/fxdone', 'g/hit', 'g/hitdone'], status: 'partial', then: ['down', 'revive', 'conc-save', 'turn-end'], also: ['explore', 'after'], note: 'HP only, PCs only, and only bots send it today (W7)'},
  {id: 'conc-save',   stage: 'combat', actor: 'player', does: 'Damage to somebody concentrating: a Constitution save, or the spell ends (a bot rolls by itself)', ops: ['g/conc', 'g/concres'], status: 'built', then: ['turn-end'], also: ['explore', 'after'], note: 'MD-35'},
  {id: 'hp-badge',    stage: 'combat', actor: 'dm',     does: 'Show the damage or healing as a number that drifts up from the token', ops: ['g/pop'], status: 'built', then: [], any_time: true, note: 'PD-432; the DM\'s device sends it, only for tokens players can see'},
  {id: 'condition',   stage: 'combat', actor: 'dm',     does: 'Set or end a condition on a creature in the fight (the fight list, or a grapple that comes with a hit)', ops: ['g/cond'], status: 'built', then: [], any_time: true, note: 'PD-421; ends with the fight; conditions on a sheet or in the tracker stay where they are'},
  {id: 'area',        stage: 'combat', actor: 'any',    does: 'A spell area is placed; saves are rolled per target', ops: ['g/tpl', 'g/tplsave', 'g/tpldmg', 'g/tplhit', 'g/tplclose', 'g/burst'], status: 'built', then: ['apply-effect'], also: ['explore', 'after']},
  {id: 'down',        stage: 'combat', actor: 'dm',     does: 'Mark a token down or fled', ops: ['g/down'], status: 'built', then: ['death-saves', 'turn-end', 'turn-start', 'fight-over', 'flight-ask']},
  {id: 'revive',      stage: 'combat', actor: 'dm',     does: 'Bring a healed character back into the order', ops: ['g/revive'], status: 'built', then: ['turn-start'], also: ['explore', 'after']},
  {id: 'stabilize',   stage: 'combat', actor: 'dm',     does: 'Rule a dying character stable (Medicine, a spell, a potion)', ops: ['g/stabilize'], status: 'built', then: ['turn-start'], also: ['explore', 'after']},
  {id: 'death-saves', stage: 'combat', actor: 'player', does: 'A dying character makes a death save each new round (bots and seats roll by themselves)', ops: ['g/dsave', 'g/dfail'], status: 'built', then: ['stabilize', 'revive'], also: ['explore']},
  {id: 'join-init',   stage: 'combat', actor: 'system', does: 'Anyone who comes into the fight late rolls initiative and joins the order: a freed captive, a monster that shows up, a character placed mid-fight', ops: ['g/join'], status: 'built', then: ['turn-start'], note: 'a roll higher than the creature now acting counts from the next round'},
  {id: 'rescue',      stage: 'combat', actor: 'any',    does: 'A captive freed in a fight fights, runs for safety, or is carried while unconscious', ops: ['g/npc', 'g/carry', 'g/capt', 'g/tend'], status: 'built', then: ['join-init', 'turn-action'], note: 'freeing takes the action; the DM can switch between fighting and running'},
  {id: 'flight-ask',  stage: 'combat', actor: 'system', does: 'Half the party is down or too hurt to fight with nobody to heal them, or the fight in a hard room or a sneak room begins: the DM device names the nearest way out the party has seen, or there is none and they stand', ops: ['g/spent', 'g/overwhelm', 'g/quiet', 'g/flightway'], status: 'built', then: ['flight-vote'], note: 'MD-53, MD-170; house rules'},
  {id: 'flight-vote', stage: 'combat', actor: 'any',    does: 'Whoever is still up votes to stand or flee; the turns stop meanwhile, bots vote by their nerve and a roll, a tie is settled by whoever watches or by a coin', ops: ['g/flightvote'], status: 'built', then: ['turn-action', 'flight-creep', 'flight-out'], note: 'MD-53'},
  {id: 'flight-creep', stage: 'combat', actor: 'system', does: 'Creeping by enemies who have noticed nobody: each hero rolls Stealth once, on their turn; once more than half have failed the fight is on', ops: ['g/creep'], status: 'built', then: ['turn-action', 'flight-out'], note: 'MD-171; group check, SRD 5.1'},
  {id: 'flight-out',  stage: 'combat', actor: 'player', does: 'Leave the map by the way out, with whoever one carries; when the last one is out the next place is entered without a rest', ops: ['g/out'], status: 'built', then: ['turn-start', 'next-map'], note: 'MD-53; who is not carried is dead'},
  {id: 'order',       stage: 'combat', actor: 'dm',     does: 'A word to the party while bots play it: a foe to go for, stand, flee; between fights a spot to explore or the way to leave by. At a table that runs itself a guest may call one too, never the way out', ops: ['g/order'], status: 'built', then: ['bot-turn', 'flight-out', 'queue-move', 'next-map'], also: ['explore', 'after'], note: 'MD-59; by alignment some go their own way'},
  {id: 'bot-turn',    stage: 'combat', actor: 'system', fallback: 'dm', does: 'A bot plays its seat; monsters are played on the DM device', ops: ['g/act', 'g/unplace'], status: 'built', then: ['turn-start', 'fight-over', 'defeat', 'out-of-sight'], note: 'uses move, act, eact, endturn, down, unplace and fx; bot seats on the holding device, monsters with autopilot; "Play X\'s turn" is the DM fallback'},
  {id: 'unstep',      stage: 'combat', actor: 'player', does: 'Take back the last move, Dash, Dodge, Disengage, Help, Hide, weapon drawn or End turn: Undo on its line in the log', ops: ['g/unstep'], status: 'built', then: ['turn-move', 'turn-action', 'turn-end'], note: 'PD-464'},
  {id: 'turn-end',    stage: 'combat', actor: 'player', does: 'End the turn', ops: ['g/endturn'], status: 'built', then: ['off-turn', 'turn-start', 'fight-over', 'defeat']},
  {id: 'defeat',      stage: 'combat', actor: 'system', does: 'Nobody on the party side is up: the turns stop (run-1 F3)', ops: [], status: 'built', then: ['defeat-choice'], note: 'enc.defeat; death saves are still missing'},
  {id: 'defeat-choice', stage: 'combat', actor: 'dm',    does: 'Choose: rewind to a round snapshot, the monsters leave, or end the encounter', ops: [], status: 'built', then: ['report']},
  {id: 'out-of-sight', stage: 'combat', actor: 'system', does: 'A foe nobody sees leaves the board; it keeps its place in the order and moves on the DM device only', ops: ['g/veil'], status: 'built', then: ['turn-start', 'end-fight'], note: 'PD-348.23; needs reveal by sight; seen again, it comes back with g/place'},
  {id: 'end-fight',   stage: 'combat', actor: 'dm',     does: 'End the fight now: mark every remaining foe down or fled', ops: [], status: 'partial', then: ['fight-over'], note: 'a composite of g/down; no outcome (won, fled, truce, wipe) yet (W5)'},
  {id: 'fight-over',  stage: 'combat', actor: 'system', does: 'Every foe in the order is down or fled: back to free movement with a report', ops: [], status: 'built', then: ['report'], note: 'also reached when the last foe is removed (g/unplace)'},
  // after
  {id: 'report',      stage: 'after', actor: 'system',  does: 'Show the fight report (rounds, foes, party down)', ops: [], status: 'built', then: ['deus', 'take-loot', 'award-xp', 'rest', 'next-map']},
  {id: 'award-xp',   stage: 'after', actor: 'dm',      does: 'Award the fight\'s XP, split evenly between the party; the offer stays until awarded or dismissed', ops: ['g/award'], status: 'built', then: ['next-map'], also: ['explore', 'scene'], note: 'PD-360; each character takes it with one tap (g/fx kind xp); a seat or bot takes it by itself'},
  {id: 'deus',        stage: 'after', actor: 'dm',      does: 'Bring a dead party member back between two scenes for a point of deus ex machina', ops: ['g/deus'], status: 'built', then: ['next-map'], also: ['explore', 'scene'], note: 'MD-51; Just me tables, by house rule'},
  {id: 'newcomer',    stage: 'combat', actor: 'system', does: 'Somebody new may come in during a later fight and take the place of a dead one', ops: ['g/recruit'], status: 'built', then: ['join-init'], also: ['explore'], note: 'MD-51, MD-80 (a small chance each round, by the danger); one level below the average, nearly at the next'},
  {id: 'rest',        stage: 'after', actor: 'dm',      does: 'Offer a short or long rest to the table (not in a fight); each person takes it or says not now; seats and bots rest at once', ops: ['g/rest', 'g/restans', 'g/resthd'], status: 'built', then: ['clock'], also: ['explore', 'scene'], note: 'PD-361; the sheet still has its own Rest buttons'},
  {id: 'clock',       stage: 'scene', actor: 'dm',      does: 'Say what time of day it is; after that the clock runs with rounds, moves and rests, and the next scene takes its time from it', ops: ['g/clock'], status: 'built', then: [], also: ['after']},
  {id: 'world',       stage: 'explore', actor: 'system', does: 'The DM device puts the place the party is in, and the ways it has seen there, on everybody\'s world map', ops: ['g/world'], status: 'built', then: [], any_time: true, note: 'MD-30; only what the published map shows'},
  {id: 'next-map',    stage: 'after', actor: 'dm',      does: 'Move the party to another saved map, or clear the map', ops: ['g/leave'], status: 'built', then: ['place-party']},
  // any time
  {id: 'bot-toggle',  stage: 'party', actor: 'player', does: 'Hand a character to a bot, or take it back (AFK)', ops: ['g/autoplay'], status: 'built', then: [], any_time: true},
  {id: 'story',       stage: 'explore', actor: 'system', does: 'A clue that was found, the villain seen or fallen: the DM device writes it into everybody\'s story so far', ops: ['g/story'], status: 'built', then: [], any_time: true, note: 'MD-33; clues to come stay on the DM device. The DM can tell the next one by hand'},
  {id: 'saga',        stage: 'explore', actor: 'system', does: 'A story map goes on: a fact for the story so far, a gift, a choice for the party, and what it decided', ops: ['g/saga'], status: 'built', then: ['saga-pick'], any_time: true, note: 'MD-251; the beats to come stay on the DM device'},
  {id: 'quest',       stage: 'explore', actor: 'system', does: 'Somebody asks the party for something; it is done, paid, too late or dropped', ops: ['g/quest'], status: 'built', then: [], any_time: true, note: 'MD-244; what waits at the goal stays on the DM device'},
  {id: 'folk',        stage: 'explore', actor: 'system', does: 'Somebody the party knows is met, met again, or has died', ops: ['g/folk'], status: 'built', then: [], any_time: true, note: 'MD-252; who they are and what they remember stays on the DM\'s device (cast.js)'},
  {id: 'saga-pick',   stage: 'explore', actor: 'any',    does: 'Say what the party should do, for a character; the bots say theirs, a tie goes to whoever watches or to a coin', ops: ['g/pick'], status: 'built', then: [], note: 'MD-251'},
  {id: 'dm-role',     stage: 'party', actor: 'dm',     does: 'Hand the DM role to another member, or stand in while the DM is away', ops: ['g/dm'], status: 'built', then: [], any_time: true, note: 'the DM-local map record moves by whisper (exportLocal/importLocal); the host takes over if the DM leaves; MD-18: when the DM is offline for 60 s the host (or the longest here) may run the table until they are back'},
  {id: 'ask-dm',      stage: 'explore', actor: 'player', does: 'Ask the DM for something that needs a ruling', ops: ['g/req', 'g/reqdone'], status: 'built', then: [], any_time: true},
  {id: 'check-roll',  stage: 'explore', actor: 'any',    does: 'Roll a check (public)', ops: ['g/roll', 'g/unroll'], status: 'built', then: [], any_time: true},
  {id: 'secret-roll', stage: 'explore', actor: 'player', does: 'Roll in secret: whispered to the DM, never an op', ops: [], status: 'built', then: [], any_time: true},
  {id: 'vote',        stage: 'explore', actor: 'any',    does: 'Ask the table a yes/no question; everyone votes once (changeable) and sees the tally; the asker or the DM closes it', ops: ['g/ask', 'g/vote', 'g/vclose'], status: 'built', then: [], any_time: true, note: 'PD-362; bots do not vote; a vote triggers nothing'},
  {id: 'tracker',     stage: 'explore', actor: 'dm',     does: 'Log-tab tracker projection: monster HP bands, conditions, legacy turns', ops: ['g/proj'], status: 'built', then: [], any_time: true},
  {id: 'pause',       stage: 'explore', actor: 'dm',     does: 'Pause the game (no player, bot or monster moves) and resume it', ops: ['g/pause'], status: 'built', then: [], any_time: true, note: 'PD-348.34'},
  {id: 'raise-hand',  stage: 'explore', actor: 'player', does: 'Raise a hand, in the spot where the DM has Pause; the DM sees who and can pause or lower it', ops: ['g/raise'], status: 'built', then: [], any_time: true, note: 'PD-348.34'},
  {id: 'rewind',      stage: 'explore', actor: 'dm',     does: 'Go back to how the encounter started (Start over) or to a DM snapshot, map, tokens, turn and HP', ops: ['g/restore'], status: 'partial', then: [], any_time: true, note: 'PD-348.10: initial taken at Start encounter, final at End; snapshots in S3, HP in S4'},
  {id: 'dm-fix',      stage: 'combat', actor: 'dm',      does: 'Free move (forced), remove a token, mark down', ops: ['g/place', 'g/unplace', 'g/down'], status: 'built', then: [], any_time: true},
];

/** Every table op that should appear in some step (or in OPS_ELSEWHERE). The spec fails when a new op is added without a place in the flow. */
export const OPS_ELSEWHERE = [];

export const stageOf = id => STAGES.find(s => s.id === id);
export const stepsIn = stage => STEPS.filter(s => s.stage === stage);
export const stepOf = id => STEPS.find(s => s.id === id);
export const opsInFlow = () => new Set([...STEPS.flatMap(s => s.ops), ...OPS_ELSEWHERE]);

/** Which stage the table is in, from the game state alone. Mirrors the phases of g.enc. No map means the party is still being assembled, however many characters are seated. */
export function stageNow(g) {
  if (!g.map) return 'party';
  const e = g.enc;
  if (!e) return 'scene';
  if (e.phase === 'rolling') return 'initiative';
  if (e.phase === 'combat') return 'combat';
  return e.report ? 'after' : 'explore';
}

/** The steps open to this person right now: in the current stage (or listing it in `also`), for their role, plus the any-time steps. `role` is 'dm' or 'player'.
    A system step is open only to the DM and only when it has a DM fallback. */
export function openSteps(g, role) {
  const st = stageNow(g);
  const here = s => s.any_time || s.stage === st || (s.also || []).includes(st);
  const mine = s => s.actor === 'any' || s.actor === role || (role === 'dm' && s.actor === 'player') || (s.actor === 'system' && s.fallback === role);
  return STEPS.filter(s => s.status !== 'missing' && here(s) && mine(s));
}
