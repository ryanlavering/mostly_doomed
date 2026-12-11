# DM kit: scope proposal (draft 1, 2026-12-11)

Status: draft 3. Tier 1 is BUILT on spike/characters (see "Tier 1 as built"). Owner decisions 2026-12-11: Secret is per roll with room for a DM screen later; build tier 1; rules and game mechanics may ship, monster tables only from a source that allows commercial redistribution (CC or similar); data packs idea below. Evidence so far: Playtests 4, 5 and 6 (cards PD-142.14.4.1.11 and PD-142.14.6.*). Round 7 will add evidence of where a DM actually reaches for a missing tool; that goes in "Round 7 evidence" below and revises the tiers.

## What a DM does at the table (and what Pretty Dice has now)
| DM need | Today | Gap |
|---|---|---|
| Roll for many monsters at once | Group rolls (`3x d20+4`), attack sets | Works. Rows come out as "Roll 1..3" and nothing ties a roll to a monster |
| Run initiative | Tracker in the table pane Log tab: name + score, Next, round counter, rename, add by hand | No monster/PC mark, no HP, no conditions, no defeated, tie order is insertion, tracker is hard to find, per device |
| Track monster HP | Nothing | The DM keeps it on paper |
| Keep a roll secret | Nothing | Every roll lands in the shared log and any export |
| See the party (HP, AC, conditions) | Nothing | Players read it out; the DM cannot see sheets |
| Reuse monsters | Saved sets can hold an attack | No monster object |

## Principles
- Single-device first. A DM with one phone or laptop and a table of players on paper or on their own phones must get value with no sharing at all.
- Reuse the character machinery (HP, damage/heal with Undo, conditions, rolls from a row, log) rather than a second system.
- Nothing the DM does privately may leak into exports or later sharing (table-sharing.md: hidden rolls are never published).
- 5.0 is spike landing; keep tier 1 small enough to ship with it.

## Tier 1: single-device DM (proposed for 5.0)
1. **Encounter tracker v2** (extends the existing tracker, same pane):
   - Row kind: PC or monster (small icon). Monster rows carry HP (cur/max) and AC.
   - Tap a monster row to damage or heal it (same sheet of controls as characters, Undo included); at 0 HP the row greys as defeated and Next skips it; a "Defeated" toggle also exists for removing by hand.
   - Condition chips on any row (the 5e list, free text allowed), shown on the row.
   - Add a group by name: "Goblin x3" makes Goblin 1..3, each with its own HP, optionally rolling initiative once for the group or each.
   - Tie-break: equal scores keep the order they were added, a drag handle or up/down moves a row, ties are marked so it is visible they were resolved by hand (matches PD-142.14.5.1.7).
   - Round counter shown large; Next shows who is up.
2. **Secret rolls**: a Secret switch next to Roll (and on the group roll). The result is shown to the DM with an eye-off badge, kept in the log, and excluded from exports and from anything shared later.
3. **Monster presets** (small): save a monster (name, AC, HP, an attack as a saved set) in the bag; adding it to the tracker copies it. Starts empty; no bestiary data shipped (licence).
4. **Findability**: the tracker gets its own button on the dock when it has rows, and the docs say where it lives (PD-142.14.5.1.7, the "Show pane" wording).

## Tier 2: needs the table-sharing envelope (after 5.0)
- **Party view**: read-only cards for each joined character (name, class, level, HP, AC, conditions, last roll), from the public card in table-sharing.md. Without sharing, a manual "party roster" list in the tracker (name, AC, passive Perception typed by the DM) covers the most common need.
- **DM writes to a player's HP** (a monster hit a player): a write channel; until then the DM says the number and the player taps damage.

## Tier 3: ideas
Lair/legendary actions rows, a conditions reference card, encounter save/load, XP split on defeat.

## Open questions for the owner
1. Is a monster a lightweight character (reuse the sheet) or its own compact row (HP, AC, notes only)? Recommendation: compact row, because a full sheet per goblin is heavy.
2. Should Secret apply per roll (a switch) or as a mode ("DM screen" that hides everything until revealed)?
3. How much 5e data may we ship (conditions list yes; monsters no)?

## Round 7 evidence (Playtest 7, 2026-12-11; replay artifact 61c566cb-7048-4b58-b70b-ab17eec0dd1c)
A DM agent ran a five-round ambush (hobgoblin captain, four goblins, three PCs) using only the app, and three player agents played the PCs. Each DM-need below is what the DM tried, why it mattered, what it did instead, and how often it came up.

| DM need | Why at the table | Workaround seen | Frequency | Evidence |
|---|---|---|---|---|
| **HP, conditions, dead flag per combatant** | Every attack needs "is it dead, what is its HP"; a missed dead goblin attacks again | HP and conditions typed into the initiative row names ("Captain 24/39", "Mira 1/16 Frightened"), retyped each change; rest in the agent's head | every round of every fight | DM, called it the biggest gap; Thorn, Mira, Pip all wanted conditions |
| **Conditions on player sheets and rows** | Frightened/Poisoned change what the player may do; the DM must know without asking | free-text "+ Event" in the Character log (private, not on the sheet) | once or twice per fight per player | all three players, independently |
| **Secret roll** | Ambush, Perception, traps, NPC saves: the DM must not show the number | rolled openly | at least once per encounter | DM |
| **Initiative: edit a score, tie mark, per-combatant modifier** | The table agrees a number (a ruling, a correction); ties need a visible order; captain +5 vs goblins +4 needs separate rolls | delete the row and re-add by hand (loses the link to the roll); group roll applies one modifier | once per encounter, ties common | Thorn, Pip, DM. BUILT (editable score, tie mark); per-row modifier not built |
| **Group initiative into rows** | One roll per goblin becomes rows with names | "+ init" works (the DM misread it twice because the heading "+ Initiative: add a name and score" looks the same); names come as Roll 1..n | every encounter | DM |
| **Rename without losing edits** | Naming goblins and marking dead is the current workaround | renames were lost when clicking from one name to the next (real bug, reproduced) | every rename | DM rounds 6 and 7. BUILT (fixed) |
| **Party view (HP, AC, conditions, last roll)** | The DM asks "who is hurt" each round and the players answer aloud | none | each round | DM and all three players |
| **DM sets HP or a condition on a player** | A monster hit lands on a player device | the player taps damage after being told | each hit | Mira, Pip, Thorn |
| **Rolls attributed to a character** | The log should say who rolled; dock rolls show "1d20+5" with no name | typing a name in "Who is rolling?" before the roll (afterwards it does not attribute) | every dock roll | Thorn, Mira, Pip (player side, same table) |

What already works for a DM: group rolls with per-roll breakdown ("#1: 6 + 4 = 10"), Next and the round counter, renamable rows, persistence over reload.

### Effect on the tiers
- **Tier 1 gets sharper, in this order:** (1) per-row HP, conditions and defeated with Next skipping defeated (the DM's most-used missing tool); (2) conditions as chips on player sheets too, so the same chip model serves PC and monster rows and later the party view; (3) Secret roll; (4) group-add naming ("Goblin x3") and per-row initiative modifier; (5) tie order by hand (drag or up/down) after the tie mark.
- **Conditions are a shared model, not a DM-only feature:** all three players wanted them on their own sheet. Put the chip model in the character data (`conditions: []`), show them on the sheet header and tracker rows, and let monster rows use the same.
- **Dock-roll attribution** belongs with the characters work, not the DM kit: a "rolling as" chip on the dock that stays set until changed.
- **Tier 2 (party view, DM writes HP)** is confirmed as wanted by every role but still needs the sharing envelope; the manual roster in tier 1 (typed AC, passive Perception) is the stopgap.
- **Open question 1 answered by the evidence:** monsters as compact rows are enough (the DM only tracked HP, AC, conditions and dead); no one asked for monster sheets.

## Tier 1 as built (2026-12-11)
- `src/dmkit.js` (pure, unit-tested): tracker rows with HP, AC, conditions, defeated, kind and a link to a character on the same device; the 5e condition list (rules text); damage/heal/set with clamp and auto-defeat for monsters; Next that skips the defeated; group expansion ("Goblin x3", shared score or d20 + modifier each); tie moves; presets; `isSecret` / `publicLog` (the one place that decides what leaves the device).
- Tracker UI in the Log tab: row chips (HP, AC, conditions, tie), a details panel per row (HP amount with Damage/Heal/Set/Undo, AC, Defeated, ▲▼ within a tie, condition chips, Save as preset), a richer add form (name, score, count, HP, AC, modifier, preset chips).
- Conditions on characters (`conditions: []`, chips and palette on the sheet, a `cond` line in the Character log). A tracker row linked to a character mirrors and edits the character's HP, AC and conditions.
- Secret: a dock chip armed for one roll; the entry gets `secret: true`, shows a "secret" badge, and is left out of Copy and bag files (still in local storage so the DM sees it after a reload). `isSecret` is the hook for a later DM screen (hide by default, reveal on tap).
- Bag format: `init.rows[]` gained optional fields (old rows load unchanged), `monsters[]` holds the DM's presets, characters gained `conditions`.
- Not built from tier 1: a dock button for the tracker (the Log tab shows a ⚔ mark and the row count instead); drag reorder (ties use ▲ ▼); rolling-as chip for dock rolls (separate card).

## Data packs (owner idea, 2026-12-11)
Goal: keep the app free of anything we cannot redistribute, yet let a DM have monster stats, items, tables and rules text from their own sources.
- **One standard pack format** (JSON, `format: "pretty-dice-pack"`, `version`, `name`, `license` {name, url, attribution, redistributable: true|false}, and typed sections). Sections follow what the app can use: `monsters` (name, HP, AC, initiative modifier, optional attacks as roll sets), `items`, `tables` (result tables like the existing lookup), `conditions`/`rules` (text), `sets`. The same loader and sanitiser as the bag (bounded lengths, unknown fields dropped, nothing executable).
- **Packs live beside the bag, not in it**: a pack library in local storage; the bag keeps only the DM's own presets and references to pack entries by pack id + name. A bag file stays shareable without carrying someone else's data.
- **Shipped with the app**: only packs we may redistribute (our rules pack: the condition list and rules-text summaries we write ourselves; any pack under a CC or similar licence that permits commercial redistribution, with its attribution shown in the app and the pack file).
- **Kept to the side for our testing**: a "possibly copyrighted" D&D-compatible pack built locally (for example `packs-local/`, git-ignored, excluded from every build and artifact, never published). It exercises the same loader as any user pack.
- **User-built packs**: a guide page and a small converter template ("paste or load text you have, get a pack file") so a DM can build a pack from public-but-not-redistributable sources for their own use; the importer shows the pack's licence field and warns when `redistributable` is false before any export or share.
- **Precedent in the repo**: story packs (`scripts/build-story-packs.mjs`, `src/story-pack-*.js`) already turn source lists into bundled data; packs generalise that to user-supplied files at runtime.
- **A candidate source to check**: I recall the D&D 5e System Reference Document 5.1 being published by its owner under CC BY 4.0, which would allow commercial redistribution with attribution, and it includes monsters. This is from memory and not verified; read the current licence text before shipping anything from it.
- Open: where a pack library persists (localStorage size limits suggest IndexedDB); whether the monster preset chips in the tracker read from packs (search box) or only from the bag; pack versioning and updates.
