# Encounter UI: reorganised top-down by stage (PD-347, design)

Status: design, 2026-12-19. Nothing under `src/` or `tests/` has changed. Inputs: [encounter-flow.md](encounter-flow.md) (model, findings, proposal R1-R5), [encounter-flow-review-2026-12-19.md](encounter-flow-review-2026-12-19.md) (graph review), [src/table/flow.js](../../src/table/flow.js), the phone walk [e2e-ui-walk-2026-12-19.txt](e2e-ui-walk-2026-12-19.txt), and the code (tablepane.js, encpane.js, mappane.js, encounter.js, pd-game.js, botrun.js). Wireframes: [encounter-ui-mockups.html](encounter-ui-mockups.html).

Owner brief (binding): too many overlapping controls, placed at random, and it is hard to keep track of state. Reorganise around the order of a D&D encounter, so that what a person needs is already in front of them.

The idea in one paragraph: the drawer always has the same five bands in the same order. (1) A sticky **Now strip** says which stage we are in, whose turn it is, what the table is waiting on, and holds the one to three buttons for the next step. (2) The **board**. (3) **Needs you**: cards waiting on this person (reactions, saves, damage to apply, requests). (4) One **stage card** holding only the steps `openSteps(g, role)` gives for this stage, in graph order. (5) **More**: folded sections (Party, Map tools, Log tab tracker, Rolls, This device) that keep every other control reachable. A control has **one home**. Its home may depend on the stage, but it never appears twice on one screen.

---

## 1. Decisions

### The three open questions in encounter-flow.md

**Q1. R1 alone first, or R1 + R2 together?** Build R0, R1 and R2 one after another and hand them to the owner for one phone review after R2. They stay separate commits, each with its own specs. Why: the strip alone does not fix what the owner reported. On a phone the combat buttons are still 1,200 px down, and the owner asked for a reorganisation, not more items to review one at a time. R1 is still a real stopping point: if R2 runs into trouble, R1 can ship on its own.

**Q2. Map tools collapsed under More, or a floating button?** Use More. The board keeps its own one-line toolbar (Move, Place token, Remove token, Paint…) directly above the canvas for the DM in every stage, because those tools act on the board and must sit next to it. Everything else in the old Map card goes to **More › Map tools**: making and loading maps, the picture, what players see, movement rules, clearing the map. That section opens by default in *Set the scene*. Why not a floating button: on a 390 px board it covers tokens, it is one more concept, and it hides its contents just as a fold does, but without a label that tells you what is inside.

**Q3. Hide the legacy tracker card whenever a table encounter exists?** Yes. When `g.enc` exists the legacy card is gone. The combat order in the stage card takes over the useful parts: it shows each row's HP band, HP and conditions from `g.proj`, matched by name with the same `rowCid` lookup mappane uses. The Log tab tracker itself stays, because Populate writes the monsters' HP rows there, bots read them, and halos come from `g.proj`. Only its drawer card is hidden. When there is no table encounter but the tracker has rows (a DM running a fight from the Log tab), the card lives in **More › Log tab tracker**, which opens by default whenever a row is active. Map *Next turn* moves into the Now strip in that case only.

### Other decisions

- **D1. One home per control.** Each control below has exactly one home. Where the home depends on the stage (for example, the map file controls sit at the foot of the *Assemble party* card while no map exists, and in More › Map tools afterwards), one renderer is placed in one container. It is never rendered twice.
- **D2. A More section whose content is the stage card is not shown.** In *Assemble party* the Party section is the stage card, so More has no Party section in that stage.
- **D3. The Now strip is the only place that says whose turn it is** once `g.enc` exists. The mapstatus line "Your turn, X…" (built from `g.proj`) is shown only when there is no `g.enc` (legacy mode), so the two can no longer disagree.
- **D4. The "Waiting for you" line moves from mapstatus to the Now strip**, as chips with a *Show* button. Mapstatus keeps only feedback about the board: path preview, refusals, hints, peeks, Disengage, Reveal token.
- **D5. `stageNow` returns `party` while there is no map, whatever the cards.** Today it flips to `scene` as soon as one character is seated, so the controls jump away after the first *Add to party*.
- **D6. Aftermath includes Explore.** After a fight the party can still move, open doors and loot, so the explore steps stay open in `after`. The game-work change W1 ends `after` at the next move.
- **D7. Place the party before Populate.** `populate()` refuses until a character is on the map (encpane.js). Here the model was wrong and the code is right: the graph order becomes pick-map → place-party → populate.
- **D8. Pass, not "Hand-off cover".** The controls become *Pass the device* (button) and *Pass the device after my turn* (checkbox), matching the overlay's own text. They move to More › This device.
- **D9. Offer = share + public, merged.** One checkbox per bag character, **Offer**. Ticking it calls `setPublic(id, true)` and submits `g/share`; unticking calls `setPublic(id, false)` and submits `g/unshare`. "Share for this table only" goes away. Untick after the session to get the same result. **(Owner 50/50, see section 8.)**
- **D10. On the DM device, *Random character* seats the new character at once.** It runs `randomCharacter()` and then `g/seat`, using the *played by a bot* box (ticked by default). For a solo DM this saves one select and one tap per character. On a player device it makes the character and, if none is chosen yet, picks it as *I play*.
- **D11. *End the fight* is a composite of existing ops.** It submits `g/down` for every foe in `e.order` that is not down yet. The reducer then ends combat with a report (`checkEnd`), and the down flags keep those monsters from starting initiative again (`visibleMonsters` skips down keys). *End encounter* (`g/enc {stop}`) stays, renamed *Stop the encounter*, in Explore and Aftermath only. In combat it would throw the report away and immediately start initiative again against any monster still in view.
- **D12. *Place party* is a composite of existing ops.** It puts every unplaced party character on the first free open cells from the top left, the same rule `tickEntry` uses for the next map, through `g/place`. The rule moves into a pure `entrySpots(map, keys, taken)` in `src/map/scene.js`, so tickEntry and the button share it.
- **D13. Fix a UI bug found while reading the code** (not a rule change). tablepane's opportunity-attack filter, mapstatus's waiting count, mappane `budget()` and mappane's turn-change reset all build the turn id from `g.proj` (`proj.round * 100 + active index`). The reducer builds it with `tidOf(g)`, which uses `g.enc.round * 100 + g.enc.turn` in combat. In a table encounter the two differ, so OA prompts are filtered out and the "ft used" count reads 0. Export `tidOf` from pd-game.js and use it in all four places (R1). I found this by reading the code; it needs confirming in a two-device run.

---

## 2. Graph revision (src/table/flow.js)

Two schema additions, both pure:
- `also: [stageId]` on a step: the step is also open in those stages. It replaces the cross-stage edges the review flagged.
- `fallback: 'dm'` on a `system` step: the DM can do it by hand when the automation is off or stuck. Examples: *Roll initiative*, *Play X's turn*.

`openSteps(g, role)` becomes:
```js
const here = s => s.any_time || s.stage === st || (s.also || []).includes(st);
const mine = s => s.actor === 'any' || s.actor === role || (role === 'dm' && s.actor === 'player') || (s.actor === 'system' && s.fallback === role);
return STEPS.filter(s => s.status !== 'missing' && here(s) && mine(s));
```
`stageNow(g)`: `if (!g.map) return 'party';` (D5). The rest is unchanged: with W1, `after` ends on its own at the next move.

### 2a. Graph-only now (no reducer change; R0)

| # | Change | Reason |
|---|---|---|
| F1 | `stageNow`: no map → `party` | D5: seating the second character must not move the controls. |
| F2 | `also` on queue-move, release-move, door, take-loot, search-loot, move-free, reveal-sight, reveal-manual: include `after` | Review [high] report lock: explore steps stay open during Aftermath. |
| F3 | roll-init: actor `system`, `fallback: 'dm'`, note "the DM device submits g/init when the phase flips to rolling; the button is a retry" | Review [high]: nobody rolls by hand today. |
| F4 | opp-attack status `partial`, note "reactions reset by g.proj.round, not g.enc.round (W2)" | Review [high]: true today in table encounters. |
| F5 | populate ops `['g/loot','g/place','g/token']`; order pick-map.then `['place-party']`, place-party.then `['populate','rules','open-enc']`, populate.then `['rules','open-enc']` | Review [med] ops; D7: the code needs the party placed first. |
| F6 | seat-char ops `['g/seat','g/unseat']`; new **bring-char** (party, player, `['g/card','g/token']`, built, then `['place-party']`); enter.then `['bring-char','share-char']` | Review [med]/[high]: a player brings their own sheet with g/card, not by sharing it. |
| F7 | reveal → **reveal-sight** (system, `['g/map']`, guard "DM device setting: line of sight", then `['monster-seen']`) and **reveal-manual** (dm, `['g/map','g/place']`: Reveal all, Hide all, painting fog, Reveal token; then `['monster-seen']`) | Review [med]: two different actors. |
| F8 | door → **door** (player, `['g/dreq']`, `also: ['combat','after']`, note "bots send it too") and **door-resolve** (system, `['g/dres']`, then `['reveal-sight']`) | Review [med]: the DM device settles doors itself; `g/dreq` has no phase guard. |
| F9 | turn-action note: "g/act (dash, disengage) does not spend the action (W3)" | Review [med]. Status stays partial. |
| F10 | Edges: turn-start → turn-bonus; turn-action → turn-move, turn-end; turn-bonus → apply-effect, area, turn-move; apply-effect → turn-end; down → turn-start; turn-move → turn-end; release-move → door, take-loot | Review [med]: these are the orders that actually happen. |
| F11 | move-free stage `scene`, `also: ['explore','after']`, note "players: only with no encounter; in mode 'turn' the guard is the legacy tracker's active row" | Review [med]: g/move works with no encounter. |
| F12 | take-loot `also: ['combat','after']`; area stage combat `also: ['explore','after']`; apply-effect `also: ['explore','after']` | Review [med]: no phase guard in the reducer. |
| F13 | apply-effect ops `['g/fx','g/fxdone']`, status `partial`, note "HP only, PCs only, only bots send it"; new **tracker** (dm, any_time, `['g/proj']`, built, note "Log tab tracker projection: monster HP bands, conditions, legacy turns") | Review [med]: g/proj is DM-only tracker state, not an effect. |
| F14 | check-roll note "public rolls only"; new **secret-roll** (player, any_time, ops `[]`, built, note "whispered to the DM, never an op") | Review [low]. |
| F15 | surprise filed under initiative; turn-start ops `[]`, note "entered by g/endturn or g/down"; end-enc stage `explore`, `also: ['after']`, not any_time; fight-over note "also reached when the last foe is removed (g/unplace, a monster fleeing)" | Review [low]. |
| F16 | dm-role note: "the DM-local map record moves by whisper (exportLocal/importLocal); the host takes over if the DM leaves (onLeave)" | Review [low]. Note only, no step. |
| F17 | new **bot-turn** (system, combat, `fallback: 'dm'`, ops `['g/move','g/act','g/eact','g/endturn','g/down','g/unplace','g/fx']`, built, note "bot seats on the holding device; monsters on the DM device with autopilot; 'Play X's turn' is the fallback; also releases bots' queued moves in explore"); turn-start.then adds bot-turn; bot-turn.then `['turn-start','fight-over']` | Review [med] autopilot and [low] bot automations. |
| F18 | new **end-fight** (dm, combat, ops `['g/down']`, partial, note "composite: every remaining foe down or fled; no outcome yet (W5)"), then `['fight-over']` | Review [high] fight-end omission; D11. |
| F19 | new **dm-fix** (dm, any_time, ops `['g/move','g/unplace','g/down']`, built, note "Free move (forced:true), remove token, mark down") | Review [low]. |
| F20 | new **join-init** (system, combat, missing, W4); new **revive** (dm, combat, missing, W6); apply-effect.then adds revive; revive.then `['turn-start']` | Review [high] ×2. These are recorded as missing so the gap is visible. |
| F21 | rest `also: ['explore','scene']` (still manual) | Review [low]. |
| F22 | release-move note "a bot's queued move is released by the DM device" | Review [low]. |

The table-flow spec needs these updates: party/scene now depends on the map alone; `after` keeps explore steps open; a `system` step with `fallback: 'dm'` appears in the DM's openSteps; reachability now runs through bring-char.

### 2b. Needs game work (separate cards; each changes the reducer)

| # | Work | Touches |
|---|---|---|
| W1 | Clear `e.report` on the next `g/queue`, `g/qgo` or `g/move` in the free phase, so `stageNow` goes from `after` back to `explore` | encounter.js `reduceEnc`, pd-game.js `reduce` |
| W2 | Reactions reset by the encounter round: `roundOf(g) = g.enc && g.enc.phase === 'combat' ? g.enc.round : g.proj ? g.proj.round : 0`; also in mappane's OA preview `rnd` | pd-game.js, mappane.js |
| W3 | `g/act` dash or disengage in combat also spends the action (`e.acts[key].action = true`); refused if the action is already spent | pd-game.js plus encounter.js (needs `g.enc`) |
| W4 | join-init: a monster placed or revealed during combat joins `e.order`. Proposed: let `g/init` in combat append new keys (DM device rolls them) | encounter.js |
| W5 | end-fight with an outcome: `g/enc {end: 'won'|'fled'|'truce'|'tpk'}` writes a report and keeps the encounter in free | encounter.js |
| W6 | revive: `g/up {key}` (DM) clears `e.down[key]` | encounter.js |
| W7 | A human sends `g/fx` (a player heals an ally; the DM hits a PC) | UI for an existing op; deferred, see section 8 |

None of the UI slices depends on W1-W7. Until W1 lands, *Aftermath* lasts until the next fight or *Stop the encounter*, but the explore controls are open inside it (F2), so the table is never stuck.

### 2c. Rejected or deferred

- **Deferred (new rules, out of scope):** stabilize and die (kept as a note on death-saves), conditions and concentration as table state (the tracker step covers conditions for now), readied action, delay, legendary and lair actions, hide/stealth/ambush (Hide is one of turn-action's named actions; hidden monsters are populate's staged tokens), traps, awards/XP.
- **Rejected:** a separate *use-object* step (door `also: combat` plus take-loot `also: combat` cover it); a *dm-fallback* step for onLeave (it is not an op; F16 adds a note instead); a player *roll-my-init* step (would invent a rule; F3 records what really happens).

---

## 3. The drawer model

### 3a. Bands, top to bottom (every stage, every role)

0. *(library, unchanged)* the table card ("Me's table · Host · 1 here", Add players, Leave, Close table). It is folded on a phone. The LAN address box stays above it.
1. **Now strip**, sticky. `[data-now]`, `role="region" aria-label="Now"`.
2. **Board**, the trimmed Map card: map label · mapstatus (board feedback only) · DM toolbar row · *Token to place* row while placing · canvas · Zoom − / Zoom + and the condition legend · the spell-area form while aiming. There is no board card while there is no map.
3. **Needs you** (each card carries `data-pending`): DM hand-over offer · Opportunity attacks · Spell areas · For your character · (DM) Character claims · (DM) Requests.
4. **Stage card**, `[data-stage=<id>]`, h2 = stage title (in combat: "Round N").
5. **More**: Party · Map tools (DM) · Log tab tracker (only while there are rows and no `g.enc`) · Rolls · This device. Each is a `<details data-more=<id>>` whose summary carries a one-line state summary.

The closing "You are the DM / a player" line is removed; the role chip in the Now strip says the same.

### 3b. The Now strip

Content: line 1 is `[stage chip] text … [role chip: DM | Player]`. Line 2 is optional: up to three primary buttons, then waiting chips, then `Show`. Fed by a new pure `nowState(g, me, opts)` in `src/table/now.js`, built from `stageNow(g)`, `activeKey(g)` and `openSteps(g, role)`:

- **Stage chip:** `STAGES[stageNow(g)].title`. In combat: `Round N`.
- **Primary buttons:** only steps that are in `openSteps(g, role)` and that the person plays (`plays` below), taken from the `PRIMARY` table. If the step is not open, the button is not shown.
- **plays(key):** `'me'` = my own card's key, or for the DM a seat that is not bot-played, or a monster while Monster autopilot is off. `'bot'` = a bot-flagged seat, or a monster with autopilot on. `'other'` = another member's character.

| Stage | DM text / buttons | Player text / buttons |
|---|---|---|
| party | "Assemble party · 3 characters (2 bots). Then choose a map." / none | "Assemble party · You play Vex" or "Pick the character you play" / none |
| scene | "Set the scene · Cellar · 2 of 3 placed" / **Start encounter** | "The DM is setting the scene." / none |
| explore | "Explore · 2 moves queued" or "Explore · nothing queued" / **Next move (2)** (disabled at 0) | "Explore · Tap Vex, then a cell" or "Your move is queued (2nd)" / **Retract** (when I have one queued) |
| initiative | "Rolling initiative for 5…" / **Roll initiative** (only once rolling has lasted 2 s: the auto-roll failed) | "A monster is in view: rolling initiative." / none |
| combat, plays me | "Round 2 · Your turn: Vex · 10/30 ft" / **Use action**, **Use bonus action**, **End turn** (a spent one reads *Action used*, disabled) | same |
| combat, monster, DM by hand | "Round 2 · Goblin 1: you play it" / **Play Goblin 1's turn**, **End turn** | "Round 2 · Goblin 1's turn" |
| combat, bot | "Round 2 · Ottoline (bot) is taking its turn…" / none | same, plus " · you are next" / " · 2 turns until you" |
| combat, other | "Round 2 · Waiting for Vex (Sam)" / none | "Round 2 · Vex's turn · you are next" |
| after | "Fight over · 3 rounds · explore on, or move to the next map" / **Next move (n)** if queued | "Fight over · 3 rounds" / **Retract** if queued |
| no enc, legacy tracker row active | "Tracker · Round 2 · Thorn" / **Next turn** (DM) | "Tracker · Round 2 · Thorn's turn" |

Waiting chips (pure `waitingFor(g, me, isDM, {offer})`):
- **Waiting for you** (chip shows a count, `Show` scrolls to the first `[data-pending]`): reactions (`g.oa` at `tidOf(g)` for my keys, or all for the DM), saves (my unrolled saves; the DM's: monster saves), damage/heal (`g.fx` for my keys), DM hand-over offer, (DM) player requests, (DM) character claims.
- **The table is waiting on** (muted, no button): "the DM to release your move" (player with a queued move), "the DM device: 1 door" (`g.dreq` of mine), "the DM to confirm your claim", "a bot's turn" (covered by the text line), "the DM to start" (player in scene).

The strip is at most two lines. On 390 px, three buttons fit with `flex:1 1 0` (each about 116 px wide, 44 px tall). Text truncates with an ellipsis, and the full text is in `title`.

### 3c. Stage cards (exact order)

Labels in quotes are on-screen words. ☐ = checkbox. *(fold X)* = a `<details>` inside the card, closed by default.

**Assemble party, DM** (h2 "Assemble party")
1. Roster rows: token · name · sub-line ("bot plays" / "you play it by hand" / "Sam's phone" · class level) · HP/AC/PP · ☐ "Bot" (aria "Bot plays X", `g/autoplay`) · "Remove" for seats (`g/unseat`: the op exists, no UI today).
2. Row: select "Add a character to the party…" · ☐ "played by a bot" (ticked) · "Add to party".
3. Row: "Random character" (D10: makes and seats) · "New character".
4. Sub-heading "Then choose a map": size select + "Create map"; "Sample map…" + "Use sample"; "Saved map…" + "Load" (+ "Delete" once one is picked).

**Assemble party, player** (h2 "Assemble party")
1. Select "I play…" (aria "My character", the existing `pd.table.cid` select).
2. Claim line when the character is held elsewhere: "Vex is played on Sam's device." "Ask the DM to move it here" / "Waiting for the DM to confirm…".
3. Row: "Random character" · "New character".
4. *(fold "My characters · 2")* one row per bag character: name · ☐ "Offer" (D9).
5. Party roster (read-only; ☐ "Bot" on my own row only).
6. Ask the DM: text input + "Send to DM".

**Set the scene, DM** (h2 "Set the scene"): a checklist in graph order. Each line is ✓ or ○, a fact, and a button or a pointer.
1. "Map: Cellar (20×20)" ✓ · "change in Map tools ▾" (opens the section).
2. "Party on the map: 2 of 3" · "Place party" (D12) · hint "or use Place token above the board".
3. "Monsters and rewards: 3 hidden, 1 reward" · "Populate scene" (disabled with the reason "Place someone first" until at least one character is placed). Counts come from the DM-local record (`staged`, `loot`).
4. "Players see: by line of sight" or "what you reveal" (text; the control is in Map tools).
5. "Movement: players move on their turn" (text; the control is in Map tools).
6. Full-width primary "Start encounter" + muted "Sends the map to players and opens free movement. A visible monster starts initiative."
7. *(fold "DM fixes")* ☐ "Free move (no rules)".

**Set the scene, player:** "The DM is setting the scene." · "You play Vex (token placed / not placed yet)." · Ask the DM.

**Explore, DM** (h2 "Explore")
1. "Queued moves, oldest first": rows "Vex → 4,7" + "Retract". Empty: "No moves waiting. Bots' moves are released by themselves."
2. Primary "Next move (2)".
3. "Near your characters" (only tokens I act for: my card, hand-played seats; bot seats are left out because bots act for themselves): rows "Ottoline: closed door at 3,4" + "Open" / "Close" / "Try the lock"; "Reward: Silver ring" + "Take"; "Captive: Old Bram" + "Free"; one "Search" per token ("Ottoline: search for secret doors"). If nothing is in reach: "Nothing in reach."
4. Recent: the last two `g.dlog` messages and the last `g.found` line (muted).
5. "Cast area".
6. *(fold "Encounter")* "Move the party to…" select + "Go"; "Stop the encounter" (tap twice: "Stop? Tap again", 5 s, the pattern New map already uses).
7. *(fold "DM fixes")* ☐ "Free move (no rules)".

**Explore, player** (h2 "Explore")
1. Hint "Tap Vex on the board, tap a cell, tap it again to queue the move. The DM releases moves in turn."
2. My queued moves: "Vex → 4,7 (2nd in line)" + "Retract".
3. "Near you": doors, rewards and captives in reach (same rows as the DM's), "Search for secret doors".
4. Recent lines.
5. "Cast area".
6. Ask the DM.

**Initiative** (h2 "Initiative"). DM: "Rolling for Vex, Ottoline, Goblin 1, Goblin 2." and "Roll initiative" after 2 s. Player: "A monster is in view. The DM is rolling initiative."

**Combat, DM** (h2 "Round 3")
1. Turn block for the active token: name · plays-by · chips "Action ○ / used", "Bonus ○ / used", "Move 10/30 ft".
   - plays me (a hand-played seat, or a monster with autopilot off): "Use action" · "Use bonus action" · "End turn"; for a monster, also "Play Goblin 1's turn" (the bot plays it once).
   - bot: "Ottoline (bot) is taking its turn…" (no buttons).
   - other person: "Waiting for Vex (Sam)."
2. "Order": one compact row per key in `e.order`: init · token · name · HP band (and HP for PCs) · conditions · ▶ on the active row · "next" tag · struck through when down. With *DM fixes* open, each live row gains "Down" (PC) / "Down / fled" (monster).
3. "Cast area".
4. *(fold "Fight")* ☐ "Monster autopilot" · "End the fight" (D11, tap twice).
5. *(fold "DM fixes")* ☐ "Free move (no rules)" · "End Vex's turn" (DM override, `g/endturn`) · per-row Down (above).

**Combat, player, my turn** (h2 "Round 3 · Your turn")
1. Turn block: "Vex · Action ○ · Bonus ○ · Move 10/30 ft"; "Use action" · "Use bonus action" · "End turn"; hint "Tap Vex, then a cell, tap again to move. Attack and cast on your sheet."
2. "Cast area".
3. "Near you" (doors and rewards in reach: using an object).
4. "Order" (no Down buttons).
5. Ask the DM (placeholder "I deal 5 to Goblin 2").

**Combat, player, not my turn** (h2 "Round 3")
1. "Goblin 1's turn. You are next." / "…You go in 2 turns."
2. "Order".
3. Ask the DM.

**Aftermath** (h2 "Fight over"). DM:
1. Report "After 3 rounds: Goblin 1, Goblin 2 down or fled; 1 of the party fell."
2. Rewards and captives: each with "Take" / "Free" when in reach, otherwise "not within reach"; the found lines.
3. "Rest: short or long rest on each character's sheet."
4. Row "Move the party to…" + "Go".
5. Sub-heading "Carry on exploring": the Explore card items 1-5.
6. *(fold "Encounter")* "Stop the encounter".

Player: items 1-3, then the player Explore items 1-4, then Ask the DM.

### 3d. More sections and auto-open rules

| Section | Who | Contents (in order) | Summary line | Open by default when |
|---|---|---|---|---|
| Party | both (hidden in *party*, D2) | The Assemble-party card for that role (roster, add, random/new, offers, I play), then "Token picture" / "Remove picture" for my card; DM only: "My own character (optional)" = the *I play* select | "Party · 3 (2 bots)" | stage `scene` and no characters |
| Map tools | DM, once a map exists | **Map**: size + "New map", "Sample map…" + "Use sample", "Saved map…" + "Load" / "Save map" / "Delete". **Picture**: "Map picture" / "Change map picture", "Remove picture". **What players see**: "Reveal all", "Hide all", ☐ "Reveal the map by line of sight". **Rules**: "Movement" select. **Leave**: "Clear the map" (tap twice; `g/leave`, back to *Assemble party*) | "Map tools · Cellar 20×20 · sight on" | stage `scene` |
| Log tab tracker | both, only when `g.proj.rows.length && !g.enc` | The legacy round card (rows, bands, conditions); DM: ☐ "Show monsters to players" (only with no map and withheld rows), the withheld note | "Tracker · Round 2" | a row is active |
| Rolls | both | DM: "Secret rolls" (last 10) first; the feed (30) | "Rolls · Vex: Perception 14" | never |
| This device | both | "Pass the device" · ☐ "Pass the device after my turn"; DM: "Hand over the DM role to…" + "Hand over" (+ the waiting line); DM: "Rebuild from table" (when it applies) | "This device · pass after turn: off" | never |

Remembering state: a pure `moreOpen(id, stage, defaults, saved)` picks `saved[id].open` when `saved[id].stage === stage`, otherwise the default. A toggle writes `{stage, open}` to `sessionStorage['pd.table.more']`. The person's choice therefore holds until the stage changes, and the next stage starts from its own defaults. Folds inside the stage card (Encounter, Fight, DM fixes, My characters) are kept in module memory and reset on stage change. The drawer re-renders on every op (`root.replaceChildren`), so every open state has to come from this store, never from the DOM.

### 3e. Card order per stage and role (summary)

| Stage | DM | Player |
|---|---|---|
| Assemble party | Now · (no board) · Needs you · **Assemble party** (incl. map pickers) · More: Rolls, This device | Now · (no board) · Needs you · **Assemble party** · More: Rolls, This device |
| Set the scene | Now · Board · Needs you · **Set the scene** · More: **Map tools (open)**, Party, Rolls, This device | Now · Board (if published) · **Set the scene** · More: Party, Rolls, This device |
| Explore | Now · Board · Needs you · **Explore** · More: Party, Map tools, Rolls, This device | Now · Board · Needs you · **Explore** · More: Party, Rolls, This device |
| Initiative | Now · Board · **Initiative** · More (as Explore) | same |
| Combat | Now · Board · Needs you · **Round N** · More (as Explore) | same |
| Aftermath | Now · Board · Needs you · **Fight over** · More (as Explore) | same |

Bot-played seats have no device of their own in this design (PD-343 later). A seat is a row in the DM's roster and order. Its turns show as "(bot) is taking its turn…". If the bot flag is off, the DM device plays the seat by hand and it counts as plays-me.

### 3f. Every control and its new home

From the walk (A-F) first, then controls found only in the code. "Stage card X" means the card above; "More › S" means the section.

| Control today (card) | New home | Rule |
|---|---|---|
| Just me / New table / Join a table (start menu) | unchanged | before Arrive |
| Table card: summary, Add players, Leave, Close table, Make host (library) | unchanged | library |
| LAN address box | unchanged | library area |
| Close (drawer) | unchanged | |
| New map size + Create map / New map (Map) | Stage card *Assemble party* (no map) → More › Map tools › Map | moved |
| "Replace this map? Tap again" | same as New map | kept |
| Sample map + Use sample, sample note (Map) | as New map | moved |
| Saved map + Load, Save map, Delete (Map) | as New map ("Save map" only once a map exists) | moved |
| ☐ Show monsters to players (Map, no map) | More › Log tab tracker, only when withheld rows exist and no map | hidden otherwise; it only matters for legacy tracker rows |
| Withheld-rows note (Map) | More › Log tab tracker | moved |
| Move / Place token / Remove token / Paint… (Map) | Board toolbar row (DM), every stage | kept beside the board |
| Token to place + ☐ Hidden (Map, place tool) | Board, under the toolbar | kept |
| Zoom − / Zoom + (Map) | Board, under the canvas | kept |
| Condition legend (Map) | Board, under the canvas | kept |
| Map picture / Change / Remove picture (Map) | More › Map tools › Picture | moved |
| Reveal all / Hide all (Map) | More › Map tools › What players see | moved |
| ☐ Free move (no rules) (Map, unlabelled "?" in the walk) | Stage card fold *DM fixes* (scene, explore, combat, after) | moved; gets `aria-label` "Free move (no rules)" |
| Movement mode select (Map) | More › Map tools › Rules (and as text in the scene checklist) | moved |
| Cast area (Map: above the board for players, below for the DM) | Stage card, explore/combat/after, both roles | moved; the aim form stays in the board card |
| Spell area form: shape, size, save, DC, spell, Cast, Cancel | Board card (while aiming) | kept |
| Round N · name + Next turn (mapstatus, legacy) | Now strip, legacy mode only; hidden whenever `g.enc` | moved |
| "Your turn, X… / X's turn" (mapstatus) | Now strip when `g.enc`; mapstatus only in legacy mode | D3 |
| Waiting for you … + Show (mapstatus) | Now strip chips + Show | D4 |
| Path preview, "Tap again to move", over budget, refusals, peek (mapstatus) | mapstatus | kept |
| Disengage (mapstatus, move preview) | mapstatus | kept (W3 for the rule) |
| Reveal token (mapstatus, staged) | mapstatus | kept |
| Hide the row (mapstatus, leak warning) | mapstatus | kept |
| Empty tracker hint "Add rows in the Log tab…" (untitled card) | removed | covered by the Now strip text and the scene checklist |
| "Waiting for the DM to start an encounter." (player, untitled card) | removed | covered by the Now strip ("The DM is setting the scene.") |
| Legacy tracker card "Round 1" | hidden when `g.enc`; else More › Log tab tracker | Q3 |
| ☐ Reveal by sight (Encounter) | More › Map tools › What players see | merged with Reveal all / Hide all into one group |
| Start encounter (Encounter) | Stage card *Set the scene* item 6 + Now strip primary | moved (same handler) |
| Populate scene (Encounter) | Stage card *Set the scene* item 3 | moved |
| Populate note | Stage card *Set the scene*, under item 3 (`role=status`) | moved |
| Queue rows + Retract (Encounter) | Stage card *Explore* item 1 (DM) / item 2 (player); Now strip Retract | moved |
| Next move (Encounter) | Stage card *Explore* item 2 + Now strip primary | moved |
| End encounter (Encounter, free) | Stage card fold *Encounter* (explore, after), renamed "Stop the encounter" | moved, tap twice |
| End encounter (Encounter, combat) | replaced by "End the fight" in fold *Fight* | D11: `g/enc` stop loses the report and restarts initiative |
| Roll initiative (Encounter) | Stage card *Initiative* + Now strip, after 2 s | moved |
| Order rows (Encounter, combat) | Stage card *Round N* › Order, with bands from `g.proj` | moved |
| Down / fled, Down (Encounter, per row) | Order rows, shown only with fold *DM fixes* open | collapsed |
| Use action / Use bonus action / End turn (Encounter) | Turn block in stage card + Now strip | moved (labels unchanged) |
| "X is up." (Encounter) | Turn block text + Now strip | moved |
| ☐ Monster autopilot (Encounter) | Stage card fold *Fight* | moved |
| Play X's turn (Encounter) | Turn block (monster, autopilot off) + Now strip | moved |
| Report line (Encounter) | Stage card *Fight over* item 1 | moved |
| Loot rows Take / Free, found lines (Encounter) | Stage card *Explore* "Near …" / *Fight over* item 2 | moved; only in-reach rows get buttons |
| Next map select + Go (Encounter) | *Fight over* item 4; fold *Encounter* in Explore | moved |
| Leave to no map (Encounter) | More › Map tools › Leave, renamed "Clear the map", tap twice | moved, away from Go |
| Doors card: Open / Close / Try the lock | Stage card "Near …" rows (explore, after; combat for the active token) | merged into the stage card |
| Doors card: "X searches" / "Search for secret doors" | "Near …", one per token I act for (bot seats left out) | merged; no longer listed for bots |
| Doors log (last 3) | Stage card "Recent" (last 2) | merged |
| For your character: Take n / Heal n, Dismiss | Needs you | kept |
| Spell area cards: Roll save, Saved, Failed, Roll all monster saves, Close, hidden-in-area note | Needs you | kept |
| Opportunity attacks: Attack, Pass | Needs you (and it shows again in table encounters, D13) | kept |
| Party roster rows + ☐ Bot plays X | Stage card *Assemble party* → More › Party | moved |
| My character select ("Share a character…") | Player: *Assemble party* item 1, label "I play…"; DM: More › Party "My own character (optional)" | moved |
| New character | Assemble party / More › Party | moved |
| Random character | Assemble party / More › Party; DM: seats at once (D10) | moved, behaviour composite |
| Hand-off cover | More › This device, renamed "Pass the device" | D8 |
| ☐ Cover the screen after my turn | More › This device, "Pass the device after my turn" | D8 |
| Pass / Got it overlay (passcover.js) | unchanged | |
| My characters (details) | Player *Assemble party* fold / More › Party | moved |
| ☐ Share X with the table + ☐ X is public | merged into ☐ "Offer" | D9 |
| Add a character to the party + ☐ Played by a bot + Add to party | DM *Assemble party* item 2 / More › Party | moved |
| Remove (seat) | new home for existing op `g/unseat`, DM roster | added |
| Token picture / Remove picture | More › Party (my row) | moved |
| "X is already played by Y" + Ask the DM to move it here / Waiting… | Player *Assemble party* item 2 / More › Party | moved |
| DM hand-over offer: Accept / Decline | Needs you | kept |
| Character claims: Move / No (DM) | Needs you | kept |
| Requests: Done (DM) | Needs you | kept |
| Secret rolls (DM) | More › Rolls, first | moved |
| Rebuild from table (DM) | More › This device; the strip chip "Tracker missing" while it applies | moved |
| Hand over the DM role + Hand over (DM) | More › This device | moved |
| Ask the DM input + Send to DM (player) | Last item of the player's stage card in every stage | moved |
| Rolls feed | More › Rolls | moved |
| "You are the DM / a player" | role chip in the Now strip | merged |

No control is deleted outright. The only removals are the two hint texts, which the strip and checklist cover.

---

## 4. Duplicates and conflicts resolved

1. **Legacy tracker card versus Encounter round.** One round number on screen: `g.enc.round` when there is a table encounter, `g.proj.round` only in legacy mode (More › Log tab tracker plus the strip). The old card is hidden whenever `g.enc` exists (Q3).
2. **Map *Next turn* versus *End turn*.** *Next turn* drives the Log tab tracker (`pd.nextTurn`) and has nothing to do with `g.enc`. It is shown only in legacy mode, as the Now strip primary for the DM. *End turn* (`g/endturn`) is the only way to advance a table encounter.
3. **Three visibility controls.** "What players see" is one group in More › Map tools: Reveal all, Hide all, ☐ Reveal the map by line of sight. *Show monsters to players* is about the legacy tracker before a map exists, so it moves to More › Log tab tracker and appears only when rows are being withheld. The paint menu's Reveal/Hide brushes stay in Paint….
4. ***End encounter* vs *Next map* vs *Leave to no map*.** These are three different outcomes, so they get three names in three places:
   - *End the fight* (combat, fold Fight): foes down or fled → report → Aftermath.
   - *Stop the encounter* (explore/after, fold Encounter): the encounter ends, back to *Set the scene*, same map.
   - *Move the party to… Go* (Aftermath item 4, Explore fold Encounter): next map, party placed at the entrance.
   - *Clear the map* (More › Map tools, tap twice): back to *Assemble party*.
   No two of them share a row.
5. **Doors card.** Folded into the stage card's "Near you" list, which only lists what is in reach. Search buttons appear only for tokens this person plays by hand. In combat only the active token's doors are listed (using an object on your turn). Before the encounter there is no Near list at all: doors are a free-movement and turn action.
6. **Hand-off cover trio.** One button, one checkbox, one overlay, all named "Pass the device", all in More › This device. They come out of the Party card's character controls.
7. **Share / public / bot checkboxes.** ☐ Offer (D9) on bag characters. ☐ Bot on roster rows (unchanged meaning: `g/autoplay`). ☐ played by a bot on the Add row (unchanged: the default for `g/seat`). The roster checkbox and the add-row checkbox do different jobs at different moments, so both stay, with distinct labels.
8. ***Populate scene* versus Move/Place/Remove.** Not duplicates: Populate is the quick path in the checklist, and Place token is the manual path in the board toolbar. The checklist says "or use Place token above the board".
9. **Two turn texts** (mapstatus versus the Encounter card): D3.

---

## 5. State legibility

- **What stage are we in?** The stage chip in the Now strip, always visible (sticky). The stage card's h2 repeats it where the controls are.
- **Whose turn?** The Now strip text ("Round 2 · Your turn: Vex", "Ottoline (bot) is taking its turn…", "Waiting for Vex (Sam)"). The Order list marks the active row with ▶ and a tinted background, and the next row with "next". Players also see "you are next" / "2 turns until you" (pure `turnsUntil(g, key)`, which skips down and unplaced keys like `nextLive`).
- **What is expected of me?** The primary buttons in the strip are exactly that, and they come from `openSteps`. With no buttons, the text says who or what we wait for.
- **What is the table waiting on?** The chips:
  - queued moves: the DM sees "2 moves queued" plus *Next move (2)*; a player sees "Your move is queued (2nd)".
  - pending requests and claims: the DM sees a chip count and the cards in Needs you.
  - doors: "the DM device: 1 door"; if one stays more than 5 s, the chip reads "door waiting: is the DM online?".
  - a bot's turn: the strip text. If a bot turn has not ended after 10 s, the DM gets "End X's turn" in DM fixes and the chip "bot turn stuck?".
  - initiative: "Rolling initiative…", and *Roll initiative* appears after 2 s.
- **Announcements:** the strip's text span is `aria-live="polite"`. Stage changes and turn changes read as one short sentence ("Combat. Round 1. Vex's turn."). The buttons sit outside the live region, so they are not re-announced.
- **Summaries on folded sections** (3d) keep the folded state readable without opening anything.

---

## 6. Interaction details for the builder

- **Sticky:** `[data-now]{position:sticky;top:0;z-index:5;background:var(--gt-bg);border-bottom:1px solid var(--gt-line);padding:6px 0}` inside `#tabledrawer`, which is the scroll container. The drawer has a top padding (`max(10px, safe-area)`), so check that the strip sits flush. If a gap shows, use a negative `top` equal to the padding. Nothing else is sticky.
- **What scrolls:** the drawer as a whole (as now) and the board's own scroller (`.mapscroll`, keeping its saved scroll). The Rolls feed keeps `max-height:220px`.
- **Board height on a phone:** `.mapscroll{max-height:var(--board-max)}`, with `--board-max` set by stage on the board card: `70dvh` in party/scene (painting), `55dvh` in explore/initiative/combat/after, plus a `vh` fallback. Together with the sticky strip, this keeps the turn buttons on screen and puts the stage card's top within one short scroll. Mapstatus's reserved height drops from 11.4em/8.6em to 4.5em, because the turn and waiting lines moved to the strip. The reserve stays so the board does not jump.
- **No auto-scroll on other people's ops.** The existing `bring()` stays for this person's own actions. *Show* scrolls to the first `[data-pending]`. *change in Map tools ▾* opens and scrolls to that section.
- **Remembered open state:** see 3d (`sessionStorage['pd.table.more']`, stage-scoped). Folds inside cards live in module memory and reset on stage change. The library's table card keeps its own rule.
- **Two-tap confirms** (5 s, the existing *Replace this map? Tap again* pattern): Stop the encounter, End the fight, Clear the map, Remove (seat).
- **Tap targets:** keep the existing 44 px rule (tablepane CSS for `pointer:coarse`). Strip buttons are at least 44 × 88 px. Checkboxes are 22 px inside a label whose whole row is tappable (min-height 44 px).
- **Disabled buttons carry their reason** in `title` and in a muted line under them ("Place someone first").
- **Keyboard:** every control is a native button, select, input or `<summary>`. Tab order follows the visual order (strip → board → needs you → stage card → More). On desktop, `Esc` closes the spell-area aim. No new shortcuts.
- **Screen reader:** strip `role="region" aria-label="Now"` with a live text span. The stage card is a `section` with `aria-labelledby` pointing at its h2. Each More `<details>` summary is a heading-like label with its summary text. The Order list is a `<ol>` whose rows say "Vex, initiative 17, bloodied, active". The canvas keeps `aria-label="Map"`, and the strip is the readable account of the board.
- **Desktop (≥ 601 px):** the drawer is 420 px wide and the same model applies. Board max is `70vh` in every stage, because there is room.

---

## 7. Build slices (smallest first; each leaves the app playable)

Test cadence follows CLAUDE.md for v4+: each slice gets its own specs (`@quick` for the pure parts), plus a full `npm test` at the R2 checkpoint and after R5.

**R0: graph revision + pure helpers (no visible change).** Small, low risk.
- Files: `src/table/flow.js` (section 2a), new `src/table/now.js`, `src/map/scene.js` (+`entrySpots`), `src/table/encpane.js` (tickEntry uses `entrySpots`).
- Pure functions and their specs (`tests/table-now.spec.mjs`, all `@quick`):
  - `plays(g, key, me, {isDM, autoMon})` → 'me'|'bot'|'other': own card, non-bot seat for the DM, monster with autopilot off/on, another member's card.
  - `turnsUntil(g, key)` → 0 when active, n skipping down/unplaced, null outside combat.
  - `waitingFor(g, me, {isDM, offer})` → counts for reactions at `tidOf`, saves, fx, reqs, claims, offer; table items: my queued position, my dreq, rolling.
  - `nowState(g, me, opts)` → `{stage, chip, text, actions:[{id,label,disabled}], waiting}` for each row of the 3b table, including legacy mode.
  - `PRIMARY` and `STEP_UI` registries: a spec asserts every step in `STEPS` that is not missing and not system-without-fallback has a `STEP_UI` entry naming its home (`strip|card|more:<id>|board|needs`), so the UI stays tied to the graph the way the ops spec ties the graph to the reducer.
  - `moreDefaults(stage, role, g)` and `moreOpen(id, stage, defaults, saved)` → the 3d rules.
  - `sceneChecklist(g, local)` → items 1-5 with ok flags and counts.
  - `entrySpots(map, keys, taken)` → same cells tickEntry picks today (regression: run the old loop and the new function on two sample maps, expect equal).
- Specs that change: `tests/table-flow.spec.mjs` (stageNow: cards with no map is `party`; `after` includes explore steps; DM openSteps in initiative includes roll-init; reachability via bring-char).

**R1: Now strip + tid fix.** Small, low-medium risk (sticky on iOS).
- Files: `src/table/tablepane.js` (render the strip first in renderGame; CSS), `src/map/mappane.js` (remove the waiting row and the legacy Round/Next turn row from mapstatus; the turn line only when `!g.enc`; use `tidOf` in `budget()` and the turn-reset), `src/table/pd-game.js` (export `tidOf`), tablepane's OA filter uses `tidOf`.
- New UI spec `tests/table-now-ui.spec.mjs`: the strip text in each stage on a solo DM table (party → scene → explore → combat → after) using the loopback table; Show scrolls to a pending card; the strip stays in view after scrolling the drawer to the bottom (`boundingBox().y` ≈ the drawer top); an OA prompt appears in a table encounter (D13 regression).
- Breaks: `tests/table-session.spec.mjs` lines 53, 129 and 170 assert "Waiting for you" inside `.mapstatus` and must read `[data-now]`.

**R2: stage card + More shell + board height.** Large, medium-high risk (many spec selectors).
- Files: `src/table/tablepane.js` (renderGame: the bands in 3a; More sections; Party content moves into a `renderParty(role, where)`), `src/table/encpane.js` (split `renderEnc` into `renderStage(stage, …)` per stage, `renderOrder`, `renderNear`; Doors become `renderNear`), `src/map/mappane.js` (split `renderMap` into `renderBoard` and `renderMapTools`; Cast area button out; `--board-max`).
- Test helper: `tests/helpers/table.mjs` gains `openMore(page, id)` and `openFold(page, name)`. Closed `<details>` content is in the DOM but not visible, so `getByRole(...).click()` fails until it is opened.
- New UI spec `tests/table-stage-ui.spec.mjs`: in each stage, the stage card's h2 and button labels match 3c; the More defaults match 3d; at 390×844 in combat, `Use action`/`End turn` are in the viewport without scrolling (in the strip).
- Breaks (selectors that will need `openMore`/`openFold` or a new location):
  - `tests/e2e-encounter-run.spec.mjs` (Create map is now in the party card: fine; Populate scene in the scene card: fine; check the flow end to end)
  - `tests/map-saved.spec.mjs` (Save map / New map / Load in Map tools after a map exists; Go in fold Encounter; *Reveal by sight* in Map tools)
  - `tests/table-encounter-ui.spec.mjs` (Down behind DM fixes)
  - `tests/table-matrix.spec.mjs` (Reveal all / Hide all, Hand over)
  - `tests/table-session.spec.mjs` (Hide all, Cast area position, Hand over)
  - `tests/table-friction.spec.mjs` (Cast area)
  - `tests/table-map-ui.spec.mjs` (Use sample map once a map exists)
  - `tests/map-bg.spec.mjs` (Map picture)
  - `tests/table-dm.spec.mjs` (Rebuild from table, Hand over, Remove picture)
  - `tests/table-bots-ui.spec.mjs`
  - `tests/table-uifuzz.spec.mjs` (its control list)
  - `tests/table-ui.spec.mjs` (Send to DM location; "Round 4" legacy text still in the DOM).
- Golden: `tests/golden.spec.mjs` has no table screens, so no golden file changes. The docker screenshot specs `table-bots-ui` and `table-session` (`toHaveScreenshot`) need new baselines in `npm run test:docker`.

**R3: de-duplicate.** Medium, low-medium risk.
- Files: tablepane.js (legacy card only in More › Log tab tracker when `!g.enc`; Order rows read bands/conditions from `g.proj`), encpane.js (End the fight composite; Stop the encounter; Clear the map; two-tap confirms), mappane.js (Show monsters to players moves; Reveal by sight moves).
- Pure: `foesLeft(g)` (keys to mark down for End the fight; spec: down and unplaced excluded) and `bandOf(g, key)` (proj lookup; spec: PC by cid, monster by name, none → null).
- Spec: extend `table-stage-ui`. End the fight produces the report and Aftermath, and no new initiative follows while a downed monster is still in view. Stop the encounter returns to scene.
- Breaks: `tests/table-encounter-ui.spec.mjs` (End encounter label in combat), `tests/map-saved.spec.mjs` (Leave to no map → Clear the map).

**R4: Party split, Offer, Pass the device.** Medium, medium risk (bag side effects).
- Files: tablepane.js (renderParty per role; Offer merge; Random seats on the DM device; Remove seat; This device section).
- Pure: `offerState(bagChar, g)` → checked when `public || g.pool[id]`. The spec covers ticking (expect `setPublic(true)` + `g/share`) and unticking (expect `setPublic(false)` + `g/unshare`), with a fake pd.
- Breaks:
  - `tests/table-bots-ui.spec.mjs` (Hand-off cover → Pass the device; Bot plays; Share … with the table)
  - `tests/e2e-encounter-run.spec.mjs` (Random character on the DM now seats; drop its Add to party step)
  - `tests/entry-fresh-visitor.spec.mjs` and `tests/helpers/leak.mjs` ("with the table" / "is public" labels)
  - `tests/table-dm.spec.mjs` (Ask the DM to move it here location).

**R5: player view pass.** Medium, medium risk (two-device timing).
- Files: encpane.js (player stage cards; turnsUntil text), tablepane.js (Ask the DM inside the stage card).
- Repeat the throwaway walk (`docs/design/e2e-ui-walk-*.txt` method) for a player device at the six moments, and save it as `e2e-ui-walk-player-<date>.txt`.
- Spec: two-device loopback (`twoPlayers` helper). The player sees *Your turn* buttons only on its own turn, *Retract* in the strip while it has a queued move, and *Near you* only when adjacent to a door.
- Breaks: `tests/table-ui.spec.mjs`, `tests/table-session.spec.mjs` (player-side texts), `tests/table-map.spec.mjs` (check).

Game work W1-W6 (section 2b) is separate cards, each with a reducer spec in `tests/table-encounter.spec.mjs` or `tests/table-reducer.spec.mjs`. W1 and W2 are small and worth doing next to R1, because they make the strip honest.

---

## 8. Risks, open points, and what to check on a real phone

**Owner 50/50 (one only):** D9, merging *share* and *public* into one **Offer**. Merged means fewer boxes, but ticking Offer makes that character offer itself at every table you join. The alternative keeps two boxes, now labelled "Offer here" and "Offer at every table". I lean to the merge. The owner may value a share-once.

**Risks**
- **Sticky inside a padded scroll container on iOS Safari** (the strip may float a few px low, or jitter during momentum scroll). Check first on the phone.
- **Spec churn in R2** is the main cost: about 12 spec files change selectors. Mitigation: the helpers, and keeping every existing button label except the renames listed (Hand-off cover, End encounter, Leave to no map, share/public).
- **Board at 55dvh** may feel small on a 20×20 map. Zoom is there. The fallback is to keep 70dvh and rely on the strip, a one-line change.
- **D13 (tid fix)** comes from reading the code; confirm it with a two-device OA in a table encounter before calling it a bug fix.
- **Aftermath before W1** lasts until the next fight or Stop. The strip text says "explore on", and the explore controls are there, so nothing is blocked. Still, W1 should follow soon.
- **"Random character seats at once" (D10)** changes what the e2e run spec does, and could surprise a DM who wanted it in the bag only. The character is still in the bag, and Remove (seat) undoes it.
- **A bot turn that never ends** (an exception in playTurn is caught and ends the turn, but a stalled DM device would not). The 10 s chip plus *End X's turn* covers it.

**On a real phone (390 × 844, iOS Safari and Android Chrome)**
1. The strip stays flush at the top while scrolling the drawer, and while dragging on the board (two-finger pan).
2. In combat, as DM and as player, *Use action / End turn* can be reached with the board in view and no scrolling.
3. Painting walls with Map tools open in *Set the scene*: the toolbar, board and checklist are usable without the page jumping when a paint stroke re-renders (the existing `st.painting` guard).
4. A full solo run (Just me → three random bots → sample map → Place party → Populate → Start → explore → fight → Aftermath → next map). Count scrolls and taps, and compare with the walk dump.
5. VoiceOver/TalkBack read the stage change and turn change once, not on every poll.
6. The Pass the device overlay still covers the strip (z-index 200 versus the strip's 5).

**Not verified (read only):** the player device was not walked live (as in encounter-flow.md); D13 is by reading; the sticky behaviour and the 55dvh height are untested on hardware. Pixel positions in the mockups are estimates scaled from the walk dump (board ≈ 1,200 px card today).

## Owner decisions after review (2026-12-20)

- **Human players roll their own initiative** (comment on the wireframes, DM > Initiative). This replaces today's single `g/init` that the DM device auto-submits for everyone, and it changes the Initiative frames: the DM no longer has a "Roll initiative" button as the main action.
  - Proposed game change (W8, needs game work): during phase 'rolling', `g/init` takes a roll for one key. Its owner or the DM may submit it. Bots roll on the device that holds them; the DM device rolls the monsters; humans roll their own character from the Now strip ("Roll initiative" button, using the sheet's initiative modifier). Combat starts when every combatant has a roll.
  - The Now strip waits on names: "Waiting for Sam, Ottoline". The DM gets "Roll for the rest" (rolls for anyone absent or AFK) and can start without them.
  - Flow graph: 'roll-init' becomes a player step (ops g/init) with a system 'auto-init' for bots and monsters, then 'init-complete' (system) leads to turn-start.
  - Affects R-slices: initiative frames in the mockups, `now.js` (waiting list), the reducer, bot play, and `tests/table-encounter.spec.mjs` and the e2e run.
