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
| `tablelookup` | a dice set with a result table | dice sets are Pretty Dice's |
| `audit-fixes` | jump row, switching character, advantage from the quick-roll button; also an attack on the mat offering its damage, Undo of a cleared log, debug download | the first three are ported to `sheet-controls`; the rest is dice-app only |
| `notation`, `notation-reroll`, `notation-signed`, `groupnotation` | roll notation, typed and thrown | parser, reroll, floor, signed and group rolls ported to `notation` (no page); typed formula boxes and physical throws are gone |
| `playtest2-fixes`, `hotfix-401`, `entry-fresh-visitor`, `entry-start-menu`, `deeplinks`, `replay-*`, `debuginfo*`, `about` | dice app entry points, deep links into its rooms, session replay, debug blobs, Help | dice app only. `about` also held the SRD attribution on screen: see "Lost" |

## Changed to what the game does

| Spec | Change |
|---|---|
| all table specs | the table is mounted by the page; there is no Table button to press (`#partybtn`) |
| `table-home` | "Back to the dice" is "‹ Start screen", and Continue brings the game back |
| `table-pause` | the dice app's Table button showed a raised hand; the game has no such button (the strip's line is still checked) |
| `table-matrix`, `table-session` | no replay recording saved next to the screenshots (the recorder is the dice app's) |
| `map-saved` | the check that the bag file's cleanup drops a junk saved map went with the bag file |
| `save-dc` | no cast bar: the slot is still spent and the DC logged; there is no Undo for it |
| `characters-sheetroll`, `characters-play`, `characters-roll`, `characters-creator` | dice set out on the mat and thrown are now rolled in code; same labels, tags, notes and totals checked |

## Lost in the game (not a test matter; for the owner)

- No Undo for a roll or a cast made from the sheet.
- The SRD 5.1 attribution is in `NOTICE.md` (published with the site) but on no screen.
- No export, import or backup of characters.
