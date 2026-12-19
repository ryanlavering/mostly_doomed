# End-to-end encounter spike (draft, 2026-12-19)

Goal (owner): on a phone, with no stored data, open a branch preview and run a whole encounter as fast as possible, solo or with others: start, party, scene, monsters, rewards, play to the end. Fill every gap first, polish later; then play it for real and use agent playtests (lite version up front) for feedback.

## Where we are (5.1 + 5.2 on v5.1-dev) versus the walkthrough
| Step | State |
|---|---|
| Fresh phone lands in Design; want Play | Not done: default/entry mode for new visitors |
| Top-level "Start game" (Just me / Table join or new) | Not done: table is reached through the Party button |
| One table for every game (Yacht pass-the-phone or remote) | Table + highest-die game exist; the single-device 'pass the phone' path is not unified with it |
| Table setup, no invites, solo run | Table setup done; solo (no invite) works but is not a named path |
| Party chooser (shared sheets), New Character and return, Random Character x3 | Claim/share of sheets exists (PD-259.3); chooser, return-from-creator and random x3 not done (PD-332, PD-334); "public" flag in bag not done |
| DM + 1 PC + 2 Claude-controlled PCs | Not done (autopilot is PD-259.7 stretch) |
| Share one device between players with privacy (Pass / Got it overlay, double-tap) | Not done |
| Scene: DM designs or picks preset/saved map; saved maps live in the bag | Six presets + painter done (PD-335); saved maps in the bag not done |
| Place things, auto-placement with incompatibility rules | Not done (PD-338) |
| Monsters/NPCs, rough difficulty heuristic | Browse picker in tracker (PD-336); prepare-on-map, difficulty budget, NPC-as-captive not done (PD-142.14.21, PD-329) |
| Rewards at logical places | Not done (PD-330) |
| Start encounter = transmit map + start turns | Map publish and movement modes exist; no single "Start encounter" |
| Free movement with queued/retractable moves, then auto-initiative when a monster is visible | Not done (modes `turn/any/dm` exist; no queue; visibility is manual fog, PD-339) |
| Turns: move any order, action + bonus action | Movement budget + opportunity attacks done; action/bonus economy not done |
| Encounter ends when monsters down/flee; free movement returns | Not done |
| Leave map / go to another map | Not done |

## Slices (each ends with something playable)
- **E0 Entry**: new-visitor default to Play; top-level Start game -> Just me | Table (Join | New); solo table without invites. Cards: new.
- **E1 Party**: chooser of shared sheets, New Character round trip, Random Character (one per click), `public` flag on bag characters. PD-332, PD-334.
- **E2 Scene**: map chooser (presets + saved in bag), open designer; things layer and placement with auto-place rules (PD-338); monsters from Browse plus a rough budget heuristic (original, party level x size); NPC/captive; rewards at the last room (PD-330); party starts inside the entry door.
- **E3 Run**: Start encounter; free-movement phase with move queue and retract; visible monster triggers initiative for party + alerted monsters (visible = revealed cell until PD-339 line of sight lands); turns with action + bonus action; end-of-encounter detection; leave map / next map.
- **E4 Seats**: DM + 1 human PC; bot seats; Pass / Got it overlay for shared devices (double-tap to reveal).
- **E5 Lite agent playtest**: scripted heuristic bot brain (move toward nearest foe, attack) behind the same interface an LLM brain will use later (bring-your-own key, JC-103); a Playwright harness that plays a seeded scenario end to end and records a replay.

## Order and risk
E0 and E1 first (smallest, fix the front door), E3 next (the real gap and the riskiest: rules and sync), E2 and E4 in parallel with it, E5 as soon as E3 plays. Needs from the library: see the game_table watch list (private-state projection, large-payload whisper, log growth).

## Naming
Branch `spike/encounter-e2e` off v5.1-dev, worktree `~/code/pretty_dice-e2e`; backlog parent PD-342 (label v5.1, spike) with children PD-342.1 to PD-342.6 for E0 to E5. Merge into v5.1-dev slice by slice when the owner accepts a slice.

## Status (2026-12-19, branch spike/encounter-e2e)
Built, with tests: E0 first visit opens in Play with the table (automation keeps Design unless `?freshplay`; button reads Start game). E1 Random character (one per click) and Add to party (played by a bot or not; the flag changes later, and a player can go AFK on their own character) (`g/seat`, `window.__pd.randomCharacter`). E2 `src/map/scene.js` (budget, picks, placement rules, reward spot) and a Populate scene button (monsters become public tokens on plain floor, tracker rows added, reward named for the DM). E3 `src/table/encounter.js` (free-move queue and retract, DM release, auto initiative on a visible monster, turns, action and bonus, end, leave map) and the Encounter card. E5 `src/table/bots.js` (melee rush and dash, ranged keep-away, hurt retreat, support heal intent), `botrun.js` (the DM device plays bot seats and monsters), `harness.js` (seeded reducer playthrough).
Not done: E1 chooser of shared sheets and return from the creator; `public` flag in the bag; E4 auto-pass for several people sharing one member slot and human PC + bot mix polish (the heal step has no spell hook yet, so support bots attack); rewards are a DM note, not a map object; monsters placed by Populate are public positions (secrecy needs staged tokens); saved maps in the bag; Start game is a relabel, not yet a Just me / Table menu.
Test port: set `PD_PORT=8125` for this worktree; 8124 may be another checkout's server.
E1 update: characters offered to the table (`g.pool`, ops `g/share` / `g/unshare`), a `public` flag on bag characters (`__pd.setPublic`) that offers them on joining, "My characters" list with Share and public ticks, a New character round trip through the bag creator (`__pd.newCharacter`; the drawer hides and returns), and the DM's chooser lists offered plus own bag characters. A character offered from another device plays as a bot from its public card only (a level-based improvised attack), since its sheet stays on its owner's device.
E4 update: "Pass the device" cover (`passcover.js`): double-tap to reveal; optional automatic cover after my turn ends. A device still holds one party member; several people playing different characters on one device needs several characters per member (not built).
Later (owner, 2026-12-19): several players on one device, each with their own character (separate privacy between them, the Pass cover between handoffs). Needs several party entries per member and per-character private views; not part of this spike. Backlog card to file when the spike merges.
