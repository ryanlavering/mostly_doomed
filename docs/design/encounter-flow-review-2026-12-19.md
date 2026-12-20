# Review of the encounter flow graph (PD-347), 2026-12-19

Opus read-only review of `src/table/flow.js` against the code. Findings are the reviewer's, unedited except for layout. File references were true at commit 216c977 and its successor.

## Inconsistencies
- [high] `stageNow` returns 'after' whenever `e.report` is set, and the report stays until the next `g/enc` start. After the first fight, explore steps (queue-move, release-move, door, move-free) are never open again. Fix: clear the report on the next `g/queue`, `g/qgo` or `g/move`, or show it as a banner within 'explore' instead of making it a stage (flow.js stageNow, encounter.js checkEnd).
- [high] 'down' cannot be undone: no op clears `e.down`, and `nextLive` skips down tokens. A PC who is healed, stabilized or revived never gets a turn again. Add step 'revive' (any or dm, e.g. `g/up`, none yet), edges apply-effect -> revive -> turn-start.
- [high] roll-init (actor 'dm') is really system. The DM device auto-submits `g/init` the moment the phase flips to 'rolling' (tablepane.js ~213); players never roll their own initiative. Mark it system, or model a player 'roll-my-init' step. 'surprise' has no window to happen because of this.
- [high] `g/react` uses `roundOf(g) = g.proj.round` (the legacy tracker), not `g.enc.round` (pd-game.js roundOf, condsOf; mappane.js ~314). In a table encounter reactions do not reset each round. opp-attack 'built' should be 'partial' until fixed.
- [med] populate lists `g/loot` and `g/token`, but monsters go on the board with `g/place`; hidden ones are staged locally and revealed with `g/place` by revealDue. `g/token` is only how a token looks. populate ops = g/loot, g/place, g/token; place-party = g/place, g/unplace.
- [med] seat-char lists `g/card` and `g/token`; both are a player's own ops. Move them to a new player step 'bring-char'.
- [med] 'reveal' actor 'system' is wrong: DM-device automation (autoReveal by line of sight, behind a local checkbox) and the DM's manual Reveal/Hide tools. Split into reveal-sight (system, DM device, g/map) and reveal-manual (dm, g/map).
- [med] 'door' says "the DM resolves", but resolveDoors on the DM device settles it automatically (flat d20+2 vs 12 for search). The dres half is system. `g/dreq` has no phase guard and the Doors card shows in combat: make door any_time, or also a combat 'use an object' step.
- [med] turn-action covers dash and disengage through `g/act`, but `g/act` does not spend the action (only `g/eact` does). The Disengage button sends `g/act` alone, so you can disengage and still attack. Either have `g/act` spend the action, or keep 'partial' and note it.
- [med] Missing `then` edges: turn-start -> turn-bonus; turn-action -> turn-move and turn-end; turn-bonus -> apply-effect, area, turn-move; apply-effect -> turn-end; down -> turn-start (active token going down passes the turn); turn-move -> turn-end; release-move -> door and take-loot.
- [med] move-free sits in 'explore' but `g/move` works with no encounter (stage 'scene'); rules -> move-free crosses stages. In free phase with mode 'turn' the guard is activeCid from the legacy tracker. Put move-free in 'scene' or any_time, or document the tracker dependency.
- [med] take-loot, area, apply-effect, check-roll have no phase guard in the reducer (traps, out-of-combat heals, spells while exploring). take-loot and area should be any_time or appear in both explore and combat. report -> take-loot crosses into a stage `stageNow` never returns while a report is set.
- [med] apply-effect: actor 'any' with `g/proj`, but `g/proj` is DM-only. Conditions exist only through the DM's tracker projection. `g/fx` carries HP only and only for PCs. Status should be 'partial' (no conditions or concentration as table state).
- [low] check-roll says "or a secret roll", but `g/roll` refuses r.secret; secret rolls are whispered to the DM (tablepane.js ~201), not an op. Say so, or add 'secret-roll' (player, whisper).
- [low] 'surprise' is in the initiative stage but listed under the explore comment. turn-start reuses `g/endturn` as its op (use ops [] and a note). end-enc is any_time but filed under 'after'. fight-over is also reached when the last foe is removed with `g/unplace` (monster flee), not only through down.
- [low] dm-role: `g/dm` is half of the hand-over. The local map record (fog, secrets, staged tokens) moves by exportLocal/importLocal over a whisper, and onLeave falls back to the host (a system step).

## Omissions
- [high] Joining mid-combat: a hidden monster revealed in combat (revealDue `g/place`) never joins `e.order`, because combatants are fixed at `g/init`. Add system step 'join-init'.
- [high] The fight ends only when every foe is down or fled. Missing: party wipe or retreat, parley or surrender, objective met. Add edge combat -> fight-over through a DM step 'end-fight' (outcome: won, fled, truce, TPK; none yet; `g/enc` stop today loses the report).
- [high] The player's own character path is `g/card` (publish own sheet) plus `g/token`, not share-char. Add 'bring-char' (party, player, g/card and g/token), enter -> bring-char -> seat or place.
- [med] death-saves also needs stabilize (Medicine check or Spare the Dying), damage at 0 HP counting as a failed save, dead vs unconscious. Steps 'stabilize' (player), 'die' (system).
- [med] Conditions and concentration as table state: 'apply-condition' (dm or any; `g/proj` tracker today) and 'concentration-check' (system after damage -> player roll).
- [med] Readied action and delay/hold turn: combat steps, player, none yet; 'ready' needs a trigger edge to a reaction.
- [med] Legendary and lair actions: system or dm steps at the end of other turns and at initiative 20.
- [med] Hide/stealth and ambush: player Hide; hidden monsters as ambushers (staged tokens) feeding 'surprise'. Steps 'hide' (player) and 'stage-hidden' (dm, local only).
- [med] Traps and hazards: 'trigger-trap' (system or dm; `g/fx`, `g/tpl`). Free interaction with an object on your turn: 'use-object' (player; `g/take` or `g/dreq`).
- [med] Monster autopilot: a DM any_time combat step 'autopilot' (local flag; ops g/move, g/eact, g/down, g/unplace, g/fx). The manual "Play X's turn" button is a dm step. Bot flee (down + unplace after two disengages) and potion or Healing Word (eact bonus) are not modelled.
- [low] Rest and awards: XP, loot split, short/long rest with hit dice. 'award' (dm, none yet). Rest stays 'manual' but should be any_time outside combat.
- [low] DM corrections: forced move (`g/move` forced:true) and removing a token mid-fight: 'dm-fix' (dm, any_time).
- [low] Bot automations on the DM device: auto-release of bot queued moves (system, `g/qgo`) and bot door requests or searches (`g/dreq`). Name these as system or bot paths of existing steps.

## Mismatch with the UI
- [high] No UI sends `g/fx`: only bots do. apply-effect from a human (a PC hitting a PC, healing an ally) has no control. Monster HP lives in the DM's local tracker.
- [med] UI offers that the graph lacks: Reveal by sight checkbox, Monster autopilot checkbox, Play X's turn, Pass device / hand-off cover, legacy tracker plus map 'Next turn' (`g/proj` and mode 'turn' through activeCid), Leave to no map vs Next map (both `g/leave`, one step), Disengage on the move preview, Reveal token (staged).
- [med] Modelled as built but thin in the UI: turn-action (only 'Use action', no which action); roll-init button (rarely seen because auto-roll fires first); opp-attack (round-reset bug above).
- [low] No UI for the missing steps (surprise, death-saves, search-loot, rest): expected. search-loot overlaps the Doors card 'Search', which finds only secret doors (PD-345).
