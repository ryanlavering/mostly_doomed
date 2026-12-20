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
Branch `v5.1-e2e` off v5.1-dev (renamed from `spike/encounter-e2e`: a slash would break the Pages folder), worktree `~/code/pretty_dice-e2e`; backlog parent PD-342 (label v5.1, spike) with children PD-342.1 to PD-342.6 for E0 to E5. Preview: https://ryanlavering.github.io/pretty_dice/v5.1-e2e/ (listed in `.github/workflows/pages.yml`, `scripts/build-pages.sh` PREVIEWS, and the github-pages environment's allowed branches). Merge into v5.1-dev slice by slice when the owner accepts a slice.

## Status (2026-12-19, built and pushed to the preview)
- **E0 Entry:** a first visit (nothing stored) opens in Play with the table drawer (automation keeps Design unless `?freshplay`). The button reads Start game; the drawer opens with Just me / New table / Join a table. Just me starts a one-person table with no invite.
- **E1 Party:** Random character (one per click, `__pd.randomCharacter`); New character round trip through the bag's creator (`__pd.newCharacter`); characters offered to the table (`g.pool`, `g/share`, `g/unshare`); a `public` flag on bag characters (`__pd.setPublic`) that offers them on joining; the DM adds an offered or own character to the party with a "played by a bot" box.
- **E2 Scene:** `src/map/scene.js` (budget, picks, placement rules); Populate scene hides monsters, a reward and sometimes a captive in the DM's local record and puts each on the board when its cell is revealed (`hideInScene`, `revealDue`); `g/loot` and `g/take`; saved maps in the bag (`bag.maps`); move the party to another saved map.
- **E3 Run:** `src/table/encounter.js` and the Encounter card: free movement with queue, retract and DM release (auto-released for bots); auto initiative when a monster is visible; turns with action and bonus; end of fight with a summary; leave the map; monster autopilot toggle and a manual "Play monster's turn". Hurt monsters flee off the map after two turns.
- **E4 Seats:** a bot is a flag on the party entry (`g/seat`, `g/autoplay`), changeable so a player can go AFK; the device holding the character plays its bot turns. Hand-off cover (`passcover.js`, double-tap to reveal, optional after my turn). Damage and healing aimed at a character on another device is a one-tap prompt (`g/fx`).
- **E5 Bots and playtest:** `bots.js` (combat plans: melee rush and dash, ranged keep-away, hurt retreat, support heal), `botfree.js` (free movement: lead, stick or trail by role; a bot moves once at least half the human players have moved since its last move, nudged by a private roll; a bot-only party explores toward a reward or the unrevealed edge), `botrun.js` (plays turns; Cure Wounds from real slots, potions, stand-in heal), `harness.js` (seeded reducer playthrough), `tests/e2e-encounter-run.spec.mjs` (UI playthrough with replay).

## Added after the first round
- **Line of sight (PD-345, PD-339):** `src/map/los.js` (walls, closed, locked and secret doors block; open doors and cover do not; 12-cell radius). Populate scene starts the board dark and turns on "Reveal the map by line of sight": cells any party token sees are revealed for good, and monsters, rewards and captives appear when their cell does. The toggle is in the Encounter card; it is off for maps the DM runs by hand.
- **Healing allies (PD-344):** support bots with slots cast Healing Word (bonus action, 60 ft) on a badly hurt ally and keep their action; any bot with a healing potion hands it to a badly hurt ally next to it.

## Doors (2026-12-19)
Cell kinds `L` (locked), `D` (closed), `O` (open); a secret door is a cell in the DM-local `secret` overlay that players see as wall. Transitions in play: secret -> found by a **search** (d20+2 vs 12, reveals secrets within 2 cells); `L` -> `D` by **unlock** (d20+3 vs 13); `D` -> `O` by **open**; `O` -> `D` by **close** (refused while a token stands in it).
- A player (or bot) submits `g/dreq {key, act, x, y}` (needs an owned token, adjacent for open/close/unlock; one open request per door). The DM device resolves it (`resolveDoors` in mappane.js) and answers with `g/dres`, which logs the outcome in `g.dlog` (last 6). Players never edit terrain.
- `g/qgo` walks the whole queued path and stops at a closed door; line of sight is recomputed when a door changes.
- Bots: `explorePlan` plans as if doors were open, walks up to the door, asks to open or unlock (6s rate limit per door), and searches (3 tries a spot) only when the map still has unrevealed cells. An all-bot party has no one to follow, so free-follow is off and exploring is the only mover.
- Not done: keys, door HP/break, trapped doors, a visible attempt log for players.

## Not done
Several players per device with separate characters (PD-343); a potion thrown or Healing Word at an ally beyond the first level choice; secret positions for tokens the DM places by hand (the rest of PD-345); rewards as items on the character sheet; an LLM bot brain (bring-your-own key, JC-103); phone playtest by the owner.

## Testing notes
Set `PD_PORT=8125` for this worktree (8124 may be another checkout's server). Golden files are re-recorded with `PD_GOLDEN=record`.
