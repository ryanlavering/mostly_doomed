# The sheet lives beside the mat (design draft, rev 2)

Status: ACCEPTED by the owner 2026-12-13 (pane to play and read, bag to type; two phone heights plus hidden; DM keys g [ ] / with next turn staying a button; remaining open questions take the proposed answers: strip chips most-used in sheet order, land on the Strip, hide the tab with no active character, tracker PCs open read-only). Stage 0 done (e.g. `app.nav.openSheet()`). Rev 2 after a code read. Mock-ups: `sheet-pane-mockups.html` (static). Evidence: `docs/audit/2026-12-13*/`, `docs/design/replay-and-audit.md`.
Branch: `spike/characters`. Nothing here is built.

## Why

The character sheet is a *room you navigate to* (the Bag overlay, `#bagsheet`, `position:fixed; inset:0`), not something beside the mat. Every mat throw closes it. Latest numbers on 390x844 after the small fixes: p-attack-offer 5 non-roll taps and 4 panel switches for 2 rolls; p-switch-title 8 taps, 6 switches; p-potion 5 taps, 4 switches. The fixes trimmed taps, but the structure is still wrong.

Owner direction (2026-12-13): the bag stays the place to manage characters. Choosing a character with **Use** is enough. One sheet at a time, with a dropdown. On phones, waste no space and stay intuitive; expect back and forth between the sheet and the mat. The DM has no sheet but needs fast look-ups (cross links, hotkeys). Floating frames are parked.

## The model

- **Active character** = the one chosen with Use (`bag.active.character`; dock rolls are already logged to them). Choosing in the bag list, the chooser or a deep link is the same act.
- **Sheet tab** in the play-room panel, beside Table, Games and Log (`PANES`, `setPane`, `roomTab`). It shows the active character. It also shows a **look-up** (a creature or character the DM tapped), see DM below. One tab does both, so the phone tab row stays at four.
- **Pane vs bag: the pane is for playing and reading, the bag is for writing.** Reason: on a phone the keyboard covers most of a bottom panel, so typing in it fails.
  - Pane: the Sheet sub-tab (rolls, HP, slots, rest, conditions, Situation), Items (use and quantities; p-potion needs this mid-fight), Character log (reading).
  - Bag: the roster, create, Edit, level-up, delete, the item add and edit form, Notes and backstory, + Event. Links in the pane ("Edit", "Notes", "+ Item") open the bag on that screen. Closing the bag returns to the pane.
- **Chooser**: the name in the sheet header is a native `<select>`, which gives the OS picker on phones for free. Groups: *Play as* (bag characters: picking one = Use) and *Look up* (tracker creatures: view only, never changes who the dock rolls for), then "Open the bag…". It replaces the PD-292 title switcher.
- **Rolls** as today: ⚡ rolls in place (quick roll); tapping the row puts the dice on the mat and the player throws with Roll. The **Roll damage** chip stays on the mat (PD-287). `Back to sheet` goes away, because the sheet never left.

## How it is built (one renderer, one place at a time)

`mountCharacters` has one `root`, one `view` state and fixed element ids (`chamt`, `chjump`, `chrestbox`, `chlast`, …). Two mounts would duplicate ids, and `applyUi` and many tests use `getElementById`. So keep **one mount** and **move the `#charlist` node**. Sheet and Items-use views render in the pane host. List, create, edit, level-up, notes and the item form render in the bag. The bag is a full-screen overlay, so the two are never visible at the same time. The `#charlist .ch-…` selectors in about 130 test lines keep working. Only the steps that *open* the sheet change.

## Phone: two heights plus hidden

Measured at 390x844 today: the panel takes 46% (388 px). The stage gets about 456 px, and the dock (`#qbar`, about 44 px) sits at its bottom edge. The result card is at the stage top (`#result` top 46 px). The top strip floats over the stage. So the dice get about 360 px.

The draft's three snaps (strip / half / full) drop to **two plus the existing hidden state**:

| State | Shows | Stage (dice + dock) |
|---|---|---|
| **Strip** (about 104 px + safe area) | name chooser, HP, AC, a condition count, 3 roll chips (44 px tall), a ^ button | about 740 px |
| **Panel** (today's 46%) | the full pane: tab row, sheet sub-tabs, scrolling | about 456 px, as today |
| **Hidden** (today's Full view, H) | nothing; `#paneopen` brings it back | the whole screen |

Why no 90% "Full" height: with a 60 px sliver the dice and the Roll button are gone, so it is a covered mat with extra steps. The long reading jobs it served (items, notes, log, edit) are the bag's job, and the bag is already full screen. A two-step control is also easier to learn than three snaps.

Rules:
1. **Directional buttons, not "tap the strip".** The existing handle (`#paneclose`, chevron v) keeps meaning *down*: Panel → Strip → Hidden. The strip gets a ^ button at its right end (*up*), and `#paneopen` (^) at the screen bottom goes Hidden → Strip. Dragging the handle snaps to the nearest state. Reason: the strip is full of tap targets (chooser, HP, chips), so "tap the strip background to rise" is a target nobody can find.
2. **Drop on place, never rise on its own.** Tapping a row (not ⚡) in Panel places the dice and drops to Strip, so the throw happens on a large mat. Nothing rises by itself after a roll. The next action is usually on the mat (Roll, Roll damage) or on the strip chips, and a sheet popping up would cover the result. ⚡ quick rolls do not drop: nothing goes on the mat. **Remember the height to come back to**: ^ returns to Panel at the same scroll position, so "place, throw, come back" costs one tap. That is the back and forth the owner expects.
3. **Strip and Panel are Sheet-tab states only.** Table, Games and Log always use 46%. Switching back to Sheet restores its last state. The strip has no tab row: from the strip, ^ then a tab (2 taps). That is fine because Table and Log are rare mid-turn.
4. **No resize while dragging.** The panel is in the flex layout (`#app` column-reverse), so changing its height resizes the WebGL canvas (`refit` runs three times per `setFull`). Move it with a transform during the drag and resize once on release. Snap with no height animation.
5. **Scroll and gestures:** the handle and the ^ button get `touch-action:none`. The pane keeps `pan-y` and adds `overscroll-behavior-y:contain`, so a scroll at the top never chains into a pull-to-refresh. Scrolling past the top never collapses the panel, so scroll and resize never fight.
6. **Landing**: with an active character, the app opens on Strip (mat first). The first time, the ^ button gets a one-time pulse instead of a tutorial.
7. Landscape phones keep the side-panel layout (`max-width:760px` does not match there), and the Sheet is a tab like on desktop.

### What the strip holds

- **Name ▾** (chooser), **HP** (a tap opens Panel with the HP panel open), **AC**, a **condition count** if any (it changes rolls), and **^**.
- **3 roll chips** with the same behaviour as their rows (the dice go on the mat; a ⚡ chip rolls in place). **Which rows**: the most-used rows in this character's log, *ordered as on the sheet*, not by recency, so a chip does not move right after it is tapped. With no history: the first attack, its damage, and Initiative. When an initiative order is running and the character is not in it, Initiative takes the first chip.
- **Not on the strip**: the last roll (it is already on the mat as the result card), the tab row, slots, rest.
- Touch targets stay at least 44 px, and hold-for-advantage on ⚡ (PD-293) works the same on the chips.

## Desktop

Sheet is a fourth tab in the 300 px side column. Nothing closes for a throw: row, Roll, Roll damage, Roll. No heights.

## DM: look-ups in the same tab

- The Sheet tab with no active character and no look-up is hidden (the Table tab keeps a one-line "Play as…" chooser). A look-up shows the tab.
- **Look-up view**: name (chooser), HP, AC, conditions, the creature's action rows with ⚡ (logged as that creature, with Target and Apply as now), its tracker position ("Round 2 · Goblin 1's turn · next: Thorn"), a **back link to the tracker**, and a short history (the last 5 look-ups).
- **Sources and renderers**: pack monsters (`packs.js` `cleanMonster`: name, HP, AC, up to 12 attacks) and DM presets need a new, small stat-block renderer. The sheet renderer has no read-only mode. Tracker PCs (`kind:'pc'`, `cid`) open their real sheet when they are in this bag, because on one device the DM and players share the bag. Bare tracker rows show what the row has.
- **Cross links**: a tap on a tracker name, a log line's name, or a monster in pack search opens the look-up. The look-up's tracker link goes back. Tracker Details (inline) stays for quick looks.
- **Hotkeys (desktop)**: `r` is already **Roll** (`rKey`), `h` Full view, `t` top-down, Space randomize, F1 Help, and Escape closes the bag, drawer, help and lists. So the draft's `R` (reference) and `Esc` (back) clash and are dropped. Proposed:
  - `g`: look up the creature whose turn it is
  - `[` / `]`: previous / next row in the tracker (look-up only, the turn does not change)
  - `/`: find a creature or character by name (`preventDefault`, or Firefox opens quick find)
  - **No `N` for next turn**: a bare letter that changes game state is too easy to hit. Next turn stays a button (open question 3).
  - They go through the existing guard (ignored in text and number inputs). Use `e.key`, so `[` `]` work wherever the layout can type them.
- **Phone**: the same view in the strip and the Panel. The strip shows the creature name, HP and AC. Tracker names are the cross links. The tracker header gets a "Current ▸" button that does what `g` does.

## Deep links and debug blobs

`captureUi`/`applyUi` treat `sheet.open` as "the bag is open". New spec: `pane:'sheet'`, `sheet:{char, sub, height, lookup}`. `?char=` does Use and opens the Sheet tab (Panel on a phone). `?view=items|log` picks the pane sub-tab. `?view=notes|edit` opens the bag. Old blobs (`sheet.open:true, view:'sheet'`) map onto the pane, so saved debug blobs still apply.

## Build plan

0. **Tests first, no behaviour change.** Route every "open a character's sheet" step through one helper (`app.nav.openSheet(name)`; today there are 41 `app.nav.openBag` calls and a local `openSheet` in `characters-play.spec`). Run the full suite green. Record the before numbers for all 17 scenarios against a tagged build. **In parallel: a phone height spike** (CSS states plus the handle on a real phone, fake content). It is the riskiest part and cheap to try.
1. **Move the node.** Sheet + Items-use + Log render in the pane (desktop and phone at 46%). Use selects the character and shows the tab. Edit, Notes and level-up go to the bag and come back. Change only the helper body from stage 0. Retire `Back to sheet`. Measure p-attack, p-switch and p-potion on both viewports.
2. **Phone states.** Strip / Panel / Hidden, drop on place, the ^ button, the strip chips. Measure on 390.
3. **Deep links and debug blobs** (above), the chooser groups, removing the PD-292 switcher.
4. **DM look-ups**: the stat-block renderer, cross links, the `g` `[` `]` `/` keys.
5. **Docs**: `docs/guide/11-characters.md`, Help, the hint line.

**Test churn, revised**: about 125 tests in about 15 character specs, but moving the node keeps their in-sheet selectors. The cost is the opening steps (stage 0, mechanical, half a day), the PNG screenshot baselines and the `tests/golden/screens-*.json` lists (Docker re-baseline), `deeplinks.spec`, and the replay specs. The 17 scenario recordings are strict click paths, so they cannot replay on the new UI. Keep them as the "before" set and record `*-pane` variants.

**Metric fix needed in stage 2**: "mat share" counts steps where at least 50% of `#stage` is *uncovered*. A docked pane shrinks the stage instead of covering it, so the metric would read 1.0 and hide the gain. Add **stage px share** (stage height ÷ viewport height, minus the dock): today about 0.54 on a phone; target about 0.85 at Strip.

Targets on 390x844, starting with the character active and the Sheet tab open: p-attack 2 non-roll taps (row, Roll damage), 0 panel switches, 0 scrolls. p-potion 2 taps from Panel (Items, Use), 3 from Strip. p-switch 2 (chooser, pick).

## Risks

- **The HP amount input on a phone**: a numeric keyboard over a 388 px panel. Try it in the spike. If it fails, add −1/−5/+1/+5 steppers in the HP panel and keep typing as a fallback.
- **Canvas resize on every drop or rise**: the camera reframes and the dice look smaller or larger. Check that it is not jarring. It is the price of not covering the dice.
- **Two chip rows stacked** at Strip (the dock above, character chips below). The name on the strip's first row is what tells them apart. Watch this in the spike.

## Open questions for the owner

1. **Pane vs bag split**: playing and reading in the pane, typing in the bag (Notes, Edit, item form, + Event). Is that the right line, or should Notes also be readable in the pane?
2. **Two phone states plus hidden** instead of three heights. Fine to drop the 90% Full height?
3. **DM keys**: `g`, `[` `]`, `/` only, and next turn stays a button. Or do you want a next-turn key with a modifier (Shift+N)?
4. **Strip chips**: most-used, in sheet order (proposed), or fixed "Attack · Damage · Initiative"? Pinning comes later either way.
5. **Look-ups in the Sheet tab** (one tab, a *Look up* group in the chooser) instead of a separate Reference tab. OK?

## Strip lists, pending actions and undo (owner 2026-12-13, rev 3)

**Strip chips are press-and-drag lists** (built, `src/stripmenu.js`): Attacks, Spells, Checks (skills in a second column), tap repeats the last row, Adv / Dis / Quick toggles in every list, grayed rows stay in place and say why (death save needs 0 HP). **A fourth chip is wanted: Items** split out of Spells (potions mid-fight), so Attacks, Spells, Items, Checks. A non-caster's Spells chip reads Abilities.

**Nothing is written when dice are only on the mat.** A tapped row creates a *pending roll*. Picking the dice up (a ✕ on the mat title, Esc, or tapping another row) discards it: no state to revert, by construction. Damage dice are never put out automatically after a spell (the Roll damage chip is for weapon attacks only); a spell's damage row is a deliberate tap.

**Two kinds of commit, each with ONE snapshot and ONE Undo** (snapshot = characters + roll log + initiative tracker, taken just before the commit; Undo restores that snapshot, so slots, items, log lines and tracker entries revert together without per-effect rules; Undo is offered only for the latest commit and does not expire after 12 s):
1. **A roll** commits when its result lands (log line, character event, initiative entry). Before that it can be picked up for free.
2. **A cast** commits when the spell row is tapped: the slot is spent and a "Cast <spell> (L<n>)" line is logged. There is no local roll for a save spell (the DM and targets roll); a spell *attack* puts only the attack die on the mat.

**After a cast the player has two different ways to take it back**, shown on a bar that stays until the next action:
- **Undo cast**: the spell never happened (the DM says it cannot be cast). Restores the snapshot: the slot returns, the log line goes, any dice on the mat are picked up.
- **Failed**: the spell was cast and did nothing (a remote DC check, a counterspell, a miss that ends it). The slot **stays spent**, the dice on the mat are picked up, and the log line is marked "failed". It is an outcome on the cast, so it can also be set later from the roll-log row (Cast, Failed) while that cast is the latest.

Quick rolls and item use commit at once and use the same single-snapshot Undo.

### Built (rev 3, 2026-12-13)
- Pending roll: `#pickup` (✕ Pick up, or Esc, or tapping another row) restores the dice from before; nothing was written.
- One snapshot (`bagSnap`: characters + roll log + tracker) per commit; `offerCommit` / `undoCommit` in `src/main.js`; latest commit only, no expiry (the bar stays until dismissed or replaced). Strip item use shares it.
- Cast commits on tap (log line "Cast <spell> (L<n>)", `cast:true`); `#castbar` offers Failed (slot stays, log line marked failed, dice picked up) and Undo cast (snapshot restore). Save spells put nothing on the mat.
- Fourth chip: Attacks, Spells (Abilities for non-casters), Items, Checks. The per-chip ⚡ was replaced by the Adv/Dis/Quick toggles in each list.
- Not yet: the sheet's own item-use rows and rests in `charui.js` keep their own `#chundo` undo (logged on the character); Failed toggle from the log row; death-save model.
- Specs: `tests/sheet-commit.spec.mjs`.

## Built (stages 3 to 5, 2026-12-14)

- **Stage 3.** The sheet title is now a native `<select>` (`#chchooser`, groups *Play as*, *Look up*, *More: Open the bag…*); it replaced the PD-292 switcher and only shows with another character or tracker creature to pick. `applyUi` lands a sheet in the pane (Use, Sheet tab, Panel height unless the spec says `strip`), except Edit and Notes, which open the bag. `captureUi` adds `sheet.height` and reports the active character for a pane sheet. Old blobs (`open:true, view:'sheet'`) map onto the pane. Scenario `p-switch-title` moved to `docs/scenarios/before/`; `p-switch-pane` (desktop only, hand-edited) replaces it in the replay net.
- **Stage 4.** `src/lookup.js` renders the look-up in `#lookup` (inside `#sheetpane`): HP, AC, conditions, cover, a tracker line ("Round 2 · Goblin's turn · next: Orc · #2 of 3"), pack-monster actions with to-hit and damage buttons (logged as that creature through `quickOf`), "Play as" for a tracker PC, recent look-ups, and a find box. Entries: Current ▸ in the tracker header, 🔍 on each row, the creature name on a log line, the chooser, and keys `g` `[` `]` `/` (Play room, bag closed, not in a field). A look-up never changes `bag.active.character`.
- **Left out on purpose.** The phone Strip does not show look-ups (a look-up forces the Panel height). Pack-search results do not link to look-ups. The Sheet tab still shows "No character is rolling yet" instead of hiding when empty (stage 1 choice). A character's name on a log line still opens the bag sheet.
- **Stage 5.** `docs/guide/11-characters.md` has a "The sheet pane" section; Help lists `g [ ] /`; the hint line mentions the Sheet tab and the keys.

## Built: death saves (2026-12-14)

`ch.death = {s, f, stable}` (absent when empty; `deathOf`, `deathSave`, `deathDamage` in `characters.js`). `sheetRolls` adds a `death` row only at 0 HP while neither stable nor dead; it rolls through the normal `sheetRoll` path (so pending-on-the-mat, quick, Halfling Lucky and the one commit Undo all apply) and `deathFromEntry` in `main.js` applies the tally when the result lands. `ops.hp` adds a failure for damage at 0 HP and clears on healing; rests clear it; `ops.deathSet` backs the pips. Defaults taken from the owner (2026-12-14): dead only labels, a natural 20 revives to 1 HP automatically, damage at 0 HP adds a failure automatically. Not modelled: instant death from massive damage, crit damage at 0 HP (use a pip), temp HP.
