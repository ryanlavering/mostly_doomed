# The encounter as an action sequence graph, and the UI judged against it (PD-347)

Status: 2026-12-19. Part 1 (the model) is built and tested. Part 2 (the evaluation) is findings only; nothing in the UI has changed yet. Part 3 is a proposal waiting on the owner.

Why: the spike playtest showed a drawer with many overlapping controls and no sense of "where are we". Rather than file each oddity, we model what a table actually does in an encounter, then check whether the controls on screen are the ones the current step needs.

## 1. The model

Picture: [encounter-flow.html](encounter-flow.html), drawn from the data by `node scripts/flow-diagram.mjs`.

Machine-readable form: [src/table/flow.js](../../src/table/flow.js) (`STAGES`, `STEPS`, `stageNow(g)`, `openSteps(g, role)`). Pure data and two pure functions, so it can move to `lib/game_table`. [tests/table-flow.spec.mjs](../../tests/table-flow.spec.mjs) keeps it honest: every reducer op (`case 'g/…'`) must appear in some step, every step's op must exist, every step must be reachable from entry, and `stageNow` must follow `g.enc.phase`.

It uses the vocabulary of [game-script-language.md](game-script-language.md) (turn structure, verbs, conditions, information), so a later step can lift this graph into that script language: a stage is a phase, a step is a verb with an actor and a guard, `then` is the transition.

```
Arrive ─▶ Assemble party ─▶ Set the scene ─▶ Explore ─▶ Initiative ─▶ Combat ─▶ Aftermath
 enter     share · seat       map · populate    queue/release   roll-init    ┌▶ turn-start
           claim · bot        place · rules     doors · loot                 │   move · action · bonus
           (DM hand-over,     open-enc          monster-seen ───────────▶    │   react · effects · areas
            any time)                           (system trigger)             │   down · turn-end ─┐
                                    ▲                                        └────────────────────┘
                                    │            fight-over (system) ─▶ report ─▶ loot · rest · next map ─┐
                                    └────────────────────────────────────────────────────────────────────┘
```

Each step carries: an actor (`dm`, `player`, `any`, `system`; a bot plays a flagged seat, the DM device plays monsters), the table ops that record it, a status (`built`, `partial`, `manual`, `missing`), and what it leads to.

### Gaps the model exposes (not UI, game)
- **missing:** surprise (before initiative), death saves, searching for hand-placed hidden loot (PD-345).
- **partial:** the action. The table records that the action was spent (`g/eact`), not which one (attack, cast, dash, disengage, dodge, help, hide, use). Attack and cast live on the sheet.
- **manual:** rests are on the sheet; the encounter does not know about them.

## 2. The UI against the model

Method: a throwaway Playwright walk (390 x 844 phone viewport, solo table, DM device) dumped every visible card and control in on-screen order at six moments. The raw dump is [e2e-ui-walk-2026-12-19.txt](e2e-ui-walk-2026-12-19.txt). Not walked: the player device (checked from the code only: it gets the board, Encounter, For your character, Doors, Party, Ask the DM, Rolls).

Card order today, every stage: **Table header, Map, [Encounter], [Doors], tracker, Party, (claims, requests, DM tools), Rolls.** It is the same list whether we are assembling a party or deep in combat. The model says the useful controls change completely by stage.

| Stage (DM) | What the model says is needed now | What the drawer shows first |
|---|---|---|
| Assemble party | Seat characters, set bot flags | Map card (7 controls), a stray tracker hint, then Party at the bottom (about 960 px down) |
| Set the scene | Map tools, populate, place, **Start** | Map card with 19 controls; Start encounter is in a separate card 700 px below; Party sits below that |
| Explore | Queue/Next move, doors only when next to one, loot | Map tools (19), then Encounter, then Doors listing every character whether or not any is near a door |
| Initiative | One button: Roll initiative | Same 19 map controls; the button is about 1,200 px down, past the map |
| Combat | Whose turn, my action/bonus/end turn | Map card is about 1,200 px tall on a phone, so the Round card starts at y = 883; End turn and Use action are off screen |
| Aftermath | Report, loot, next map | Report line in the Encounter card; Next map sits beside End encounter |

### Findings

Grouped by what they do to a person, not by file.

**A. No sense of "where are we" (state is hard to keep track of)**
1. There is no persistent "now" line. The phase badge (free movement / rolling / combat) lives inside the Encounter card, which scrolls out of view. Nothing says whose turn it is or what is expected of me unless I scroll to the card.
2. Two round trackers disagree. The legacy tracker card ("Round 1", from the Log tab) and the Encounter card ("Round 3") are both shown during an encounter, with different numbers. In stage 1 the tracker card only says "Add rows in the Log tab tracker…", which is wrong for the new flow.
3. The Doors card is shown in stages where it cannot apply (before the encounter starts, during combat), and lists every character with a "searches" button even when none is near a door.

**B. Same thing in several places (overlapping controls)**
4. Three ways to say what players can see: Reveal all / Hide all (map), Show monsters to players (map, before a map exists), Reveal by sight (Encounter, shown in every phase).
5. Two ways to advance: Map "Next turn" (legacy mode turn) and Encounter "End turn". Two ways to place: Map "Move / Place token / Remove token" and Encounter "Populate scene". Two ways to end: "End encounter" and "Leave to no map", which sit one row apart, with "Next map / Go" between them.
6. Device privacy is three controls in the Party card (Hand-off cover, "after my turn", and the pass/Got-it overlay), mixed with character management.
7. Sharing is two checkboxes per character ("share", "public") plus a bot checkbox per party member plus a "played by a bot" box on the add row. Four checkboxes, all with a meaning only in the party stage.

**C. Controls in the wrong place (random placement)**
8. The Map card is a whole editor, always open: size, create, sample, load, save, move, place, remove, paint, zoom, picture, reveal, hide, movement mode, cast area. Of the 19, only Zoom, Cast area and (sometimes) Next turn matter once the encounter runs.
9. Party assembly is a stage-2 job at the bottom of the drawer, below the encounter controls that come after it.
10. In combat the active turn's buttons (Use action, Use bonus, End turn) come after the full roster; the roster's per-row "Down" buttons (a DM correction) outnumber the turn buttons. The DM-only controls (Monster autopilot, End encounter, Next map) trail the player's own buttons.
11. The Party card holds six jobs: my characters (bag), share, DM seating, bot flags, token picture, device cover. A player and a DM want different ones, at different times.

**D. Dead or misleading text**
12. "Pass" vs "Hand-off cover" naming; "Use action" says nothing about which action (the model's `partial`).

## 3. Proposal: reorganise top-down by stage

Principle: the drawer shows **one stage card first, chosen by `stageNow(g)`**, with the steps from `openSteps(g, role)` as its buttons, in the order the model's `then` edges give. Everything else is collapsed under "More", not removed.

Layout, every stage:
1. **Now strip** (sticky, one line): stage name, whose turn, the one primary action ("Your turn: move, then End turn"; "Roll initiative"; "Next move"). Fed by `stageNow`, `activeKey`, `openSteps`.
2. The board (as now).
3. **Stage card**: only the open steps for this role.
4. **More** (collapsed `details`, remembers its state): Party and sharing, Map tools, Table and device, Rolls. Auto-opens the section the current stage needs (Party in "Assemble party", Map tools in "Set the scene").

Stage cards:
- *Assemble party*: seated characters with their bot toggle, Add to party, My characters (share/public folded into one "Offer to table" control), New / Random character. Next: "Set the scene".
- *Set the scene*: Map tools open; Populate; Place; a **Start encounter** button at the foot with a checklist of what is still empty (no map, no party, nobody placed, nothing populated).
- *Explore*: queued moves, Next move (DM), doors and loot **only for a character in reach**, Reveal by sight.
- *Initiative*: Roll initiative, nothing else.
- *Combat*: the active token and its Action / Bonus / End turn first; the roster below as a compact list; DM corrections (Down) behind a "Fix" toggle; autopilot and End encounter in More.
- *Aftermath*: report, loot, Next map; rest note.

Duplicates removed or folded: one "who can see what" control; hide the legacy tracker card and Map "Next turn" whenever `g.enc` exists; Doors card only with someone in reach; Start/Populate/Place under Set the scene; End encounter separated from Next map.

### Proposed order of work (each ends playable, each gets its own spec)
- **R1 Now strip + stage detection.** Smallest, no layout churn: a strip on top using `flow.js`. Judge it on the phone before going further.
- **R2 Stage card and More.** Reorder and collapse; move Start encounter next to the scene tools.
- **R3 De-duplicate.** Legacy tracker, Next turn, the visibility controls, Doors only when relevant.
- **R4 Party card split.** My characters / seating / device cover into their own sections.
- **R5 Player view pass.** Walk the player device the same way and fix its order.

Not in scope: new game rules (surprise, death saves, which action), the several-players-per-device work (PD-343).

## 4. Open questions for the owner
1. R1 first (strip only) and look, or go straight to R1 + R2?
2. Is "collapsed under More, auto-opened by stage" the right way to keep the map editor reachable in combat, or should map tools get a floating button?
3. Should the legacy tracker (Log tab) be hidden whenever a table encounter exists, or only replaced by the new roster?
