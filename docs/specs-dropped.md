# Specs dropped or changed at the split

The repository was split from Pretty Dice at `fa24cdf`, where the specs below still are (`git show fa24cdf:tests/<name>.spec.mjs`). This lists those that touched characters, rules or the table. Specs that only proved dice-app behaviour (looks, throws and physics, dice sets and the bag of designs, the dice games, story dice, sound, export, oddball shapes, the dice app's navigation, help and boot screen) went without being listed one by one.

## Dropped whole

| Spec | What it proved | Why it went |
|---|---|---|
| `characters-bag` | the bag file, version 2: load, export, import, refused versions | bag files are Pretty Dice's (`bagmodel.js`); the game has no import or export. Cleaning of a stored character is in `characters-model`, bringing characters over in `bring` |
| `characters-dice-roll` | rolling a dice design in the creator | there are no dice designs here |
| `sheet-pane`, `sheet-strip`, `sheet-tab-memory` | the sheet docked beside or under the dice mat | the game's sheet is a full screen panel (`play-page`, `play-player`, `play-look`) |
| `sheet-lookup` | looking up a monster or a party member from the dice app's Sheet tab | `lookup.js` belongs to the dice app; the game has no such look-up |
| `sheet-commit` | a sheet row waits on the mat; cast bar with Failed and Undo; one Undo for a roll | rolls here are made at once and have no Undo (see "Lost" below) |
| `table-undo-roll` | a sheet roll taken back with Undo is marked on the table (`g/unroll`) | the game offers no Undo for a sheet roll, so nothing sends it |
| `table-load-fail` | the dice app's message when the table's code cannot be loaded | the table is the page and is loaded with it |
| `initiative`, `tracker-layout`, `log-undo` | the roll log and initiative tracker panel of the dice app, Undo from its log | that panel is in `main.js`. The tracker's rules are in `dmkit`; the table's turn order is covered by the `table-*` specs |
| `monster-browse` | the pack browser in the dice app's log panel | `monsterbrowse.js` belongs to the dice app; monsters on the table are in `table-newmon` and the encounter specs |
| `table-bot-dice` | a bot's attack thrown as dice on the mat, the turn waiting for them | there is no mat; bots' rolls are made in code (`table-bots`, `table-bots-ui`) |
| `tablelookup` | a dice set with a result table | dice sets are Pretty Dice's |
| `play-dm` | a DM's evening run through the dice app's tracker panel and look-up | no such panel. Saving throws for pack monsters, damage to tracker rows reaching the sheet, Next skipping the defeated and its Undo are in `tracker` |
| `audit-fixes` | jump row, switching character, advantage from the quick-roll button; also an attack on the mat offering its damage, Undo of a cleared log, debug download | the first three are ported to `sheet-controls`; the rest is dice-app only |
| `notation`, `notation-reroll`, `notation-signed`, `groupnotation` | roll notation, typed and thrown | parser, reroll, floor, signed and group rolls ported to `notation` (no page); typed formula boxes and physical throws are gone |
| `playtest2-fixes`, `hotfix-401`, `entry-fresh-visitor`, `entry-start-menu`, `deeplinks`, `replay-*`, `debuginfo*`, `about` | dice app entry points, deep links into its rooms, session replay, debug blobs, Help | dice app only. `about` also held the SRD attribution on screen: see "Lost" |

## Changed to what the game does

| Spec | Change |
|---|---|
| all table specs | the table is mounted by the page; there is no Table button to press (`#partybtn`) |
| `table-bots-ui` | the bots' play is checked in the table's log, not the map's status line |
| `scene-roll` | the scene screen is opened and left as the game does it ("Open the table"); a finished fight is followed by Wrap up |
| `table-home` | "Back to the dice" is "‹ Start screen", and Continue brings the game back |
| `table-pause` | the dice app's Table button showed a raised hand; the game has no such button (the strip's line is still checked) |
| `table-matrix`, `table-session` | no replay recording saved next to the screenshots (the recorder is the dice app's) |
| `map-saved` | the check that the bag file's cleanup drops a junk saved map went with the bag file |
| `save-dc` | no cast bar: the slot is still spent and the DC logged; there is no Undo for it |
| `characters-sheetroll`, `characters-play`, `characters-roll`, `characters-creator` | dice set out on the mat and thrown are now rolled in code; same labels, tags, notes and totals checked |

## Single tests dropped from kept specs

| Spec | Tests | Why |
|---|---|---|
| `characters-findings` | stat name typed in the dock box; Save in the set editor; dock Roll button while dice move; two Log tabs' names; sheet roll titled on the mat; last-roll chip under the mat (PD-445); renaming and re-scoring initiative rows | dice box, dice sets, mat and tracker panel are the dice app's |
| `characters-layout` | Bag header and its Table/Log buttons; dice chip in sheet headings; "Back to NAME" on the mat; character names on roll log lines (three tests) | dice app layout and log panel |
| `characters-select` | Use button and selected-character header; a bag design per character, on the card and log; the header's character picker; names and reroll notes in the log panel | the game's list has no Use button and no dice designs or log panel; opening a sheet selects the character |
| `dmkit` | tracker panel: group add, conditions on rows, tie order and monster presets; secret rolls | tracker panel and secret-roll chip are the dice app's. The pure rules stay tested in node; `bag.init` rows through the host are in `tracker` |
| `packs` | tracker search and add of a pack monster; the Packs panel (licence, user pack import); reference search; no-match message | all in the dice app's tracker panel |
| `spell-tab` | the DM look-up of a caster | `lookup.js` is the dice app's; `spellArea` is still checked |
| `review-gaps` | players get no lag message | the lag monitor is the dice app's |
| `sheet-death`, `sheet-slots` | the Undo and cast bar parts | see "Lost" |
| `ux-scenarios` | the Pick up chip and Strip chips | mat and strip are the dice app's |
| `characters-ui` | the card's initiative and perception; the remembered bag tab | the game's card shows other things (src/game/charcard.js, play-cards.spec.mjs) |
| `characters-sheetroll` | the character log event pointing at its roll-log entry (`at`) | only rolls thrown on the mat set it; nothing reads it |
| `table-bots-ui` | dragging the edge of the table pane to resize it | the table is the whole page |
| `map-bg` | a map tap recorded as a cell step and replayed | the replay recorder is the dice app's |
| `play-look` | the dice app's sheet has no character head; the list says the characters are in Pretty Dice | separate app and storage now |
| `play-page` | a first visit is visible in Pretty Dice; a design made there survives | separate storage by design; `bring` covers reading Pretty Dice's characters |

## The party screen replaced the old party pane (lane B)

The game has one Party sheet (`src/game/partyscreen.js`); the dice app's "Add from my bag" pane and "Who is going" ticks are not drawn in it. Specs that set a party up through them now seat characters directly (`seatMine` in `tests/helpers/table.mjs`), and tests of the pane were ported to the new buttons.

| File | Dropped | Reason |
| --- | --- | --- |
| `table-bag-list` | the whole file: order and count of "Add from my bag" | the pane is not in the game; `play-flow` and `play-cards` cover the party screen's list |

## Test setup that changed for two pages

Two game pages in one browser share one stored bag and table, where a dice app page and the old `play.html` did not quite: the DM's page reads the player's new character and seats it. A second page in a test now has its own storage (`ownStorage` in `tests/helpers/table.mjs`), as a second device would.

## Ported to the game's screens (the check changed, not dropped)

| File | Was | Now | Why |
| --- | --- | --- | --- |
| `table-bots-ui` | "Close the table", make a character, reopen | menu, Start screen, Continue | the game page has no closing |
| `table-fold` | New character from the party pane; "Back to the table" leaves a bar; typed text is kept | Make one; "Back to the party" returns to the party screen | lane B's path. Lost: you cannot look at the map and come back to a half-typed character |
| `table-home`, `table-log` | wide: log under the map | wide: log in the column beside the map | `src/game/look.css` |
| `table-ui` | tracker view in the party pane | in the turn order, which needs a map | one party screen |
| `table-victory`, `table-oa-pc` | a fallen foe's token stays while a foe is left | the token goes at once, a body stays | owner's request |
| `scene-roll`, `play-page` | wait for the Next adventure card / Wrap up | the outcome: XP and a new scene | bots move on by themselves |
| `table-newmon` | a late monster is in the order at once | in the order or joining next round | main |
| `table-weapons` | the player happens to go first | a goblin's first turn is passed over | dice |

## Lost in the game (not a test matter; for the owner)

- ~~No Undo for a roll or a cast made from the sheet.~~ Back since 2026-12-24: on the result's card (`src/game/rollundo.js`).
- The SRD 5.1 attribution is in `NOTICE.md` (published with the site) but on no screen.
- ~~No export, import or backup of characters.~~ Back since 2026-12-24: "Save to a file" and "Load from a file" in My characters (`src/game/backup.js`).
- No way to import a monster pack file of your own, or to search the packs as a reference.
