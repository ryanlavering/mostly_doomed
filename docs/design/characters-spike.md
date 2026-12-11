# Characters in the bag: design + implement spike

Status: design note, 2026-12-10. Branch `spike/characters` (worktree `../pretty_dice-chars`), off main 1bf8d04. Not for main until the owner says so.

Sources: `dice-bag-design.md` (model, mock-up C, phase 5), `roll-triggers.md` (traits, variables), `grammar-design-pass.md` (ground rules), cards PD-73, PD-142.42.4, PD-142.42.5, PD-258.

## 1. Open questions (answer in one pass; defaults in bold are what the spike assumes)

1. Which system's sheet first? **5e: six abilities, proficiency bonus, 18 skills, 6 saves, initiative.** Keep the system a data table so others can be added.
2. Where does the character screen live? **Inside the bag panel as a character card that opens its own screen (mock-up C), phone-first.**
3. Typed in or imported? **Typed in** (a stat grid). Import is later.
4. Where does the spike land? **Not decided; the spike is shaped so it can ship in 4.4 (with grammar) or 5.0.**
5. (Owner, 2026-12-10, on mock-up 2: a set's bonus must follow the character, e.g. `d20+$dex+$prof`, so a level-up updates it.) Grammar-pass question 4 is therefore partly answered: **stat names appear in the roll text as bare words: `d20+dex+prof`** (owner 2026-12-10: `$dex` looks too code-like). Unambiguous because the parser splits on `+`/`-` and a term is either `NdS...`, a number, or a whole token equal to a reserved stat name (`str dex con int wis cha prof level`); `dex` cannot read as a die (needs digits after `d`), and `adv`/`dis` only follow a d20. `+dex` means the ability modifier; `-str` subtracts it. Custom variables later may still use `$`; the spike supports only stat names (`$str..$cha`, `$prof`, `$level`, `$<stat>_mod` is implied by `$dex`) and keeps parsing behind `resolveRoll`. Old text: do traits and variables belong in the roll string? **No: named things the roll refers to.** A set holds `stats:["wis","prof"]` and `tags:["check"]`; the notation box never needs `$` for this slice. (Free to change: see the seam in section 4.)

## 2. What exists already (verified in code)

- `bagmodel.js`: `emptyBag()` has `characters:[]` and `parseBag` copies any character with a string `id` through untouched. The bag file is `version:1`. Nothing in the UI reads characters yet; `main.js` merges them on import (~line 1050).
- Sets are `{id,name,terms[],mod:number,group?,table?}`. `set.character` is only looked at on import (a missing character drops the link).
- Per-die reroll already exists: a term carries `reroll:{op,v}` ("r1"), applied once per die before keep/drop (PD-142.42.1). So **Halfling Lucky is a term transform, not a new engine feature**: add `reroll:{op:'=',v:1}` to d20 terms of rolls tagged attack/check/save.
- The roll log (`addLog`, `logRoll`) stores total, detail, items and a mod text.

## 3. Data model

```
character = {
  id, name,
  system: "5e",                       // picks the sheet table
  stats: { str:{base:8}, dex:{base:14, bonus:3}, ... },   // a plain number is also read (older files)
  level: 3,   // combined score = base+bonus; modifier is floor((combined-10)/2); owner 2026-12-10 wants combined shown big with base+bonus as subtext
  prof: 2,                            // proficiency bonus (derived from level unless overridden)
  proficient: { skills:{perception:1, stealth:2}, saves:["dex","int"] },   // skill level 1 = proficient, 2 = expertise (mock-up 4 shows Vex's expertise)
  traits: ["halfling-lucky"],         // names; definitions live in a trait table in code
  design: "amethyst" | null,          // default d20 design for sheet rolls (PD-73)
  notes?: string
}
set += { character?: id, tags?: ["attack"|"check"|"save"|"damage"|...], stats?: ["wis","prof"] }
```

- **Derived, never stored:** ability modifier `floor((score-10)/2)`, proficiency by level, each skill's bonus.
- **Sheet rolls are generated, not stored:** `sheetRolls(character)` returns rows `{key, label, kind:"SKILL"|"SAVE"|"ATTACK"|"INIT", tags, terms:[d20], mod}`. They use the character's default design. A sheet row can be *pinned* (copied into the character's own sets) so it can be edited.
- **Own sets** are ordinary bag sets with `character:id`. No new set type.
- **Bag file:** `version` 1 -> 2. v2 adds the character fields above; `parseBag` accepts 1 and 2, validates characters (drops bad stats with a `dropped` note, keeps unknown fields), writes 2. A v1 file loads as a v2 bag with no characters, so old files are untouched. A v2 file in an older build fails with "Unsupported bag version 2" (acceptable; same as today's guard). Saved/exported bags always write 2 once the build has characters.

## 4. Back end, as modules

All new logic is pure (no DOM, no app state) so it unit-tests through `app.run` and node.

1. `src/characters.js` (new): `SHEETS['5e']` table (ability list, skill->ability map, save list), `abilityMod`, `profFor(level)`, `sheetRolls(ch)`, `normalizeCharacter(raw)` (used by `parseBag`), `newCharacter(name,system)`.
2. `src/traits.js` (new): trait table `{id, name, summary, applies(tags), transform(roll)}`. Spike content: **Halfling Lucky** (`transform` adds `reroll r1` to d20 terms; tags attack/check/save), plus one more to prove the table is general (**Savage Attacks**, an extra weapon die on a crit, parked as a stub unless time allows). A trait returns notes for the log ("Lucky: 1 -> 14" needs the roll result: the engine already reports rerolls in the item detail; verify what it exposes).
3. **The one seam:** `resolveRoll(set, character, overrides) -> { terms, mod, group, notes:[...], modText }`. It (a) adds the stat references (`stats:["wis","prof"]` -> numbers) into `mod`, (b) applies traits whose tags match, (c) returns what actually rolled so the log can **snapshot the numbers used** (roll-triggers: values are snapshotted, a later sheet edit cannot rewrite history). Everything that rolls a set today goes through this; with no character it returns the set unchanged. When the grammar pass lands, only this function and the notation text are touched.
4. `bagmodel.js`: bump to 2, character validation/migration, `characters` ordering in `bagSig` (already in the signature).
5. `main.js` glue: a `charOps` object mirroring `setOps` (create, edit, rename, remove, move, find; `save()` after each), and `setOps.open` calling `resolveRoll`. Log entry gets `character`, `tags`, `notes`.
6. Test hooks on `window.__pd`: `characters()`, `charOps.*`, `sheetRolls(id)`, `resolve(setId)`.

Tests (per feature, no goldens): model + migration round trip (v1 loads, v2 round trips, bad character dropped); ability/prof/skill math table; Lucky transform (d20 only, tagged only, once per die, before keep/drop with adv); log snapshot fields; export/import merge keeps characters (existing merge code at main.js ~1050).

## 4b. XP and level up (owner request 2026-12-10, mock-up 5)

Character gains `class`, `hitDie`, `xp`, `hp:{max,cur?}`. Level follows XP by the 5e threshold table (`SHEETS['5e'].xpTable`); `profFor(level)` already derives proficiency, so `$prof` and every `$stat` reference update by themselves. `levelUp(ch, rolls)` is a pure function: raises level, adds HP (rolled hit die + con mod, or the average), and on levels 4/8/12/16/19 takes an ASI (2 points, 20 cap) into the stat bonus. The HP roll is a real roll on the mat, logged. Owner 2026-12-10: the level-up button only brings the die to the stage, resting; it never rolls on its own, the user rolls when ready (mock-ups 5 and 6). Roll is final once applied; no re-roll. Spike slice: XP field, threshold check, level-up screen with HP roll; ASI as stretch.

## 4c. Initiative (owner 2026-12-10)

The bag already keeps an initiative tracker (`bag.init.rows:[{name,total}]`, `turn`). The character screen reads the row whose name matches the character and shows "Initiative 18 · 2nd of 5" when present. Rolling the sheet's Initiative row writes to the tracker under the character's name (verify the existing write path in main.js before wiring; match by character id when the row is created from a character, by name otherwise).

## 4d. Quick stats on the character card (owner 2026-12-10)

Card shows up to six pills in two lines: HP (bar), AC, initiative (live roll if set, else modifier), prof, passive Perception, XP/level-ready. All derived or typed on the character (`hp:{cur,max}`, `ac` typed; passive Perception = 10 + Perception bonus). A per-bag setting chooses which pills show (default: those six); never more than two lines. Current HP is editable from the card (tap the HP pill) since it changes mid-game.

## 4e. Items (owner 2026-12-10, mock-ups 7 and 8)

`character.items = [{id, name, type, uses, equipped, notes?}]` (`uses` is a number of remaining uses, or `null` for Durable = unlimited; owner 2026-12-10: count and number of uses are the same thing; durable items show no Use button), type one of `ranged melee twohand shield potion jewelry armor helmet gloves pouch scroll food tool generic` (a plain string tag; unknown types fall back to `generic`). Icons are inline SVG symbols in one place (`src/itemicons.js`). The character screen gets a Sheet / Items / Notes subtab bar; Items is a list with a type picker on add. Spike slice: list, add/edit/remove/reorder, equipped switch, count; saved in the bag file with the character. Effects (equipped armor sets AC, a weapon adds an attack row, an amulet adds +1 to saves through the same `resolveRoll` seam) are a later step, but `equipped` is stored now so they can attach without a migration.

Using items (owner 2026-12-10): a consumable (count is meant to run down) shows Use; one tap turns it into Used / Cancel (two-click confirm, nothing changes before the second). Confirming decrements `uses` and appends a log entry `{type:'use', character, item, before, after}`; the log entry (and a toast) offers Undo, which restores `uses` and marks the entry undone. At zero uses the item stays, greyed, so it can be refilled. Future: `item.effect = {note, turns|null}` adds a plain note to the character "for N turns / until removed" with no logic at first; special cases (a potion that heals) get logic one at a time later, through the `resolveRoll` seam or a small effects table. Store `effect` on the item now (optional, unused) so no migration is needed.

Item notes and the item library (owner 2026-12-10): each item has a free-text `notes` (cap 2,000 characters). Typing an item name searches a bag-wide library of previously used items (case-insensitive substring, matches shown in a dropdown with type icon, who used it, and uses); picking one copies type, uses and notes into the new item. The library is `bag.itemLibrary:[{name,type,uses,notes}]`, filled automatically whenever an item is saved (deduped by name, newest first, cap 300), so an item survives its owner being deleted. Not a catalogue of rules items; it only remembers what the table has typed.

## 4f. Backstory and notes (owner 2026-12-10, mock-up 9)

`character.alignment` (one of nine codes `lg ng cg ln n cn le ne ce`, or empty; shown as a 3x3 grid at the top of Notes; the generator can read it for tone) and `character.backstory` and `character.notes`: plain strings (cap 20,000 characters each, enforced in `normalizeCharacter`), shown on the Notes subtab and edited in a full-height text box.

## 4g. Silly backstory generator (owner 2026-12-10, mock-up 10)

`src/backstory.js`: pure `genBackstory(rng, character, locks)` returning `{origin, events:[2], motivation, quirk}` and `render(parts)` to join them into prose. Corpus is plain data tables, each entry optionally tagged (`race:`, `class:`) so lines can fit the character; target a first corpus of about 40 origins, 60 events, 40 motivations and 30 quirks, silly by default, with a few straight-faced entries mixed in. Seeded from the app's existing seeded RNG so `?seed=N` makes it reproducible in tests. The corpus is the real work (writing time, not code); I would draft it as a data file the owner can edit and extend. Optional: "Roll all" throws one die per line on the mat (table index), skippable.

Alignment descriptions (owner 2026-12-10): a fixed one-line table, shown under the grid for the chosen square (no generation needed): lg "Does the right thing by the rules and by honour." ng "Does the most good they can, rules or no rules." cg "Follows their conscience and doesn't much care what the rules say about it." ln "Lives by a code, tradition or law, not by good or evil." n "Keeps balance and stays out of causes." cn "Free spirit who answers to nobody, for better or worse." le "Uses order and rules to get what they want." ne "Takes what they can; no loyalty beyond themselves." ce "Destroys and takes on impulse; no limits." Strings live in `src/characters.js` beside the sheet table.

## 4i. Character log (owner 2026-12-10, mock-up 11)

A Log subtab beside Sheet / Items / Notes. `character.log = [{id, t, type, text, data?, undone?}]`, newest last in storage, shown newest first, capped at 1,000 entries (oldest dropped). Types: `roll` (a summary line pointing at the bag roll-log entry by its timestamp, so the full roll detail is not stored twice), `hp` (damage/heal with `from`/`to` and an optional source note), `item` (found, used, added, removed; use entries carry the undo data), `xp`, `level`, `edit` (stat/proficiency/trait/class changes with old and new values, collapsed when several happen in a row), `note` (free text from "+ Event"). All writes go through one `charOps.event(id, type, text, data)` so nothing logs by accident from two places. Filter chips are views only. Undo applies to use and HP entries and writes its own `edit`-style line rather than deleting history. Exported with the character in the bag file; the bag file version bump covers it.

## 4j. Character creator and biased rolling (owner 2026-12-10, mock-ups 12 and 13)

Entry: "+ Add" on the Characters tab opens the creator (name, system/class, leaning, then how to make stats). Four flows: **quick character** (roll and fill everything: stats, alignment, optional backstory from 4g, HP at level 1), **per stat on the mat** (one throw per ability, the dice resting until the user rolls), **all six in a row on the mat** (same with no stops), **typed**. Every roll is logged in the new character's log (4i) as a creation event.

Bias is broad and visible, not hidden weighting: `leaning = {abilities:{str:-1|0|1,...}, alignment:{law:-1..1, good:-1..1}, skills:[...]}`. Presets (Brute, Sneak, Scholar, Paladin, Charmer, Goblin) are plain data. For an ability the leaning sets the dice rule: favored 5d6 keep best 3, neutral 4d6 keep best 3, against 3d6 straight; the rule shows on the mat. Alignment leaning shifts a weighted pick over the nine squares (Sneak: heavier on chaotic, evil allowed; Paladin: heavy lawful good), leaving every square possible. Skills leaning picks proficiency from a weighted list (Sneak favors Stealth). All pure functions of the seeded RNG so quick characters are reproducible under `?seed=N`. After the roll the six scores can be swapped between abilities until Finish.

## 4h. Polish list (owner feedback, for the final pass)

- Alignment grid (mock-up 9): idea approved, formatting needs work in the final build (labels, spacing, larger targets, axis names).
- Item type icons: quick placeholders; proper pass before shipping.

## 5. Out of scope for the spike

Variables beyond `stats` references (`$name`, derived expressions, toggles), chained rolls (`:hit(...)`), conditional traits (Rage), imports from sheets, NPC groupings, per-instance style overrides (PD-258), semi-random ranges (PD-72).

## 6. Risks

- Trait transform must not alter the saved set (resolve on a copy; test it).
- The log header is narrow on phones: notes go in the expandable detail, not the header.
- `version:2` older builds reject: fine, but call it out in the CHANGELOG when it ships.

## 7. UI (to follow: mock-ups for the owner)

Screens to mock, phone first: (1) Characters list in the bag panel, (2) character screen (stats grid, own sets, From Vex's sheet rows with ATTACK/SKILL/SAVE tags, trait chips), (3) new/edit character, (4) roll result with the Lucky note, (5) desktop layout.

## 8. Build stages (owner approved the plan 2026-12-10)

Each stage is committed on `spike/characters`, has its own spec(s), and leaves the app working. Stage tests only; one full `npm test` at the end of stage 9.

1. **Model and sheet math (pure).** `src/characters.js` (5e table, modifiers, proficiency, XP thresholds, `normalizeCharacter`, `sheetRolls`), bag file v2 with migration and validation in `bagmodel.js`, item and log field shapes accepted. Node-level specs. No UI.
2. **Roll seam and traits.** `src/traits.js` (Halfling Lucky), `resolveRoll(set, character)`, bare stat names (`+dex`, `+prof`) in the notation parser behind that seam, log snapshot of numbers used. Specs through `__pd`.
3. **Characters tab and character screen (Sheet).** Third tab in the bag panel, cards with quick-stat pills, the Sheet subtab, create/edit by typing, character store ops (`charOps`) with save and undo-safe edits.
4. **Rolling from the sheet.** Sheet rows to the mat (dice resting, user rolls), quick roll, trait note in the result, roll lines into the character log.
5. **Play state.** HP edit, AC, XP and level-up with the hit-die roll on the mat, initiative tracker link.
6. **Items.** Items subtab, type icons and picker, uses/durable, Use confirm and undo, item library search, notes.
7. **Notes, alignment, character log, backstory generator** (corpus drafted as an editable data file).
8. **Creator with biased rolling.** Leanings, quick character, per-stat and all-six on the mat.
9. **Polish and release candidate.** Alignment grid formatting, icon pass, desktop layout, full regression, review artifact.

The first stage is logic-only so the owner reviews real behaviour from stage 3 on; mock-ups remain the UI reference until then.

### Stage 1 status (2026-12-10): done
`src/characters.js` (sheet table, derived numbers, `sheetRolls`, `normalizeCharacter`, item library), `bagmodel.js` (bag version 2, accepts 1 and 2, validates characters, reports orphan set links and duplicate ids, keeps `itemLibrary`). Specs: `tests/characters-model.spec.mjs` (13, node only) and `tests/characters-bag.spec.mjs` (4); existing `bag` and `bagsets` specs still pass. Notes for later stages: `bagToJSON` does not export `itemLibrary` yet (stage 6); worktree tests need `PD_PORT=8131` because another checkout holds 8124; a broken item `uses` reads as 0, a missing one as durable.

### Stage 2 status (2026-12-10): done
`src/traits.js` (trait table with Halfling Lucky; `resolveRoll(roll, character, tags)` is the one seam: stat names to numbers, traits edit a copy of the dice, returns `applied` for the log and `notes` for the result). `parseNotation(str, strict, {stats:true})` reads `+dex -str +prof +level` and returns `stats:[{name,sign}]`; without the option a stat name is the error "dex needs a character", so no existing caller can drop one silently. Rolling goes through the existing engine unchanged: resolve, format with `fmtNotation` (`6d20+dex` becomes `6d20r1+3` for Vex), set `state.notation`. Spec `tests/characters-roll.spec.mjs` (7, including a real-engine roll over 8 seeds that checks only natural 1s are rerolled and the log shows `1→n`); `notation-reroll` and `bag` specs still pass. Not done yet, by design: sets storing stat references (stage 3 with the set editor), tags on sets, the trait note in the on-screen result and log (stage 4).

### Stage 3 status (2026-12-10): done
`src/charui.js`: `makeCharOps` (create with unique id and name, `edit` that validates the whole result and refuses with reasons, rename, remove which also unlinks sets, move, `event` as the single writer of character log lines capped at 1,000) and `mountCharacters` (Characters tab: cards with quick-stat pills, Sheet view with HP/AC row, stat tiles showing the combined score with base+bonus and the modifier, prof/alignment/trait chips, generated sheet rows; Edit form for name, class, level, AC, max HP, hit die, scores with bonus, skills with expertise by tapping twice, saves, traits; Delete with a confirm). Wired into the bag panel as a third tab (`index.html`, `renderSheet` in `main.js`, the tab is remembered per device); `window.__pd.charOps` and `.chars`; styles at the end of `src/app.css`. Spec `tests/characters-ui.spec.mjs` (3); with the earlier character specs and `bag`, `bagsets`, `bagbrowser`: 83 passed. Checked by eye at phone width.
Moved to stage 4 (they only matter once something rolls): sets that store stat references and tags (`set.stats`, `set.tags`) and their editor support. Known small things: a character's id is made from its name when it is added and stays put on rename; the Sheet rows are not tappable yet (stage 4); only the Sheet subtab exists so no subtab bar is shown yet.

### Stage 4 status (2026-12-10): done
Sheet rows are tappable: the row puts the dice on the mat resting (nothing is logged, `state.notation` is e.g. `1d20r1+7` for Vex's Stealth), the player rolls; the lightning button rolls in place. Wiring: `sheetRoll(charId, key, mode)` in `main.js` resolves the row through `resolveRoll` (bonus in, traits applied), sets a `rollCtx` that `logRoll` uses only while the dice on the mat are still that roll, and `setOps.quickOf(tempSet)` (a small refactor of `quick`) for the quick path. The log entry carries `set` ("Stealth · Vex"), `character`, `tags` and `notes` (what the traits did, read back from the roll's own detail, e.g. "Lucky: 1→14" or "Lucky: no 1 rolled"); the same note shows in the result panel and the quick toast; one `roll` line goes to the character log through `charOps.event`. `traits.js` gained `report(detail)` and `traitReports`. Spec `tests/characters-sheetroll.spec.mjs` (5) plus the character, `bagsets` and `notation-reroll` specs: 62 passed.
Behaviour to know about: Lucky uses the engine's existing physical reroll (PD-212). A rolled 1 rings and the roll is logged only after that die is re-thrown: automatically when Auto-reroll is on, otherwise the die waits for the player. The owner may want Lucky to default to automatic; that is a one-line decision for the review.
Not done yet: tags and stat references on saved sets (the set editor), a "Roll again" / "Done" return path from the mat to the sheet (the sheet closes when a row goes to the mat; reopen via the Bag).

### Stage 5 status (2026-12-11): done, play state in
Owner review of the tester (artifact comments) added to the plan: **Class, Species ("species" is the 2024 PHB word for race) and Background are pick-or-type lists**; a **Standard rules switch** (on by default for a standard class): the class sets its two saves and hit die, skills are limited to the class count plus 2 from a background (`proficiencyReport` in `characters.js`, table `CLASS_RULES`), one extra save allowed; off = free pick. `freeform:true` stores the switch off. Pure additions to `characters.js`: `hpGuide`, `changeHp`, `levelUp(ch, roll|null)` (die or average plus Con, minimum 1, ASI levels flagged not applied). `charOps.hp / addXp / levelUp` write the `hp`, `xp` and `level` log lines. UI: tap HP (damage, heal, set) and XP (add, Level up...) on the sheet; the level-up screen has To the mat (`matDie` in `main.js`: one die resting, the player throws, the number returns and the sheet reopens on the level-up screen, the same return path the stage 4 sheet rolls still lack), Take the average, Apply (final). Max HP stays a typed override with "5e would give N" shown. Specs: `characters-play.spec.mjs` (4), `characters-class.spec.mjs` (3), model additions.
Traits as rewrite rules (owner idea): `rule: 'd20 -> d20r1'` is data, applied by `applyRule` in `traits.js` (reroll suffixes on every d20 that does not reroll yet; adv/dis on a single plain d20). Added Feral Instinct (`d20 -> d20adv`, initiative), Alert (+5 initiative), Jack of All Trades (half proficiency on rows tagged `untrained`, a new tag on skills the character is not proficient in). Needs engine support and so not built: Reliable Talent (a d20 of 9 or less counts as 10), conditional advantages (Gnome Cunning), damage-roll traits (Sneak Attack, Rage, Great Weapon Fighting; there are no damage rows yet).
Not done in stage 5 yet: initiative tracker link, Sheet HP bar styling beyond the pill, XP field in the Edit form, return path from the mat to the sheet for ordinary rows.

### Rules systems are pluggable (owner 2026-12-11)
We build for D&D 5e, but other systems (Pathfinder, ...) must be a data change, not a rewrite. The rule: **anything a rules system decides lives on its `SHEETS` entry in `src/characters.js`**, and code reaches it through `sheetOf(character)`. An entry supplies: `abilities`, `skills` (name to ability), `saves`, `xp` table, `maxLevel`, `asiLevels`, `hitDice`, `hpAbility`, `classes` (die, saves, skill count and list), `extraSkills` / `extraSaves`, and the `species` / `backgrounds` suggestion lists. A character carries `system` (default `5e`; unknown values are dropped with a reason). `characters-model.spec` registers a toy system and checks that sheet rows, class rules, level-up and HP all come from it.
Still 5e-shaped, to generalise when a second system is real: the ability list as a global (`ABILITIES`) in the UI's score grid, the trait table (`TRAITS`, `d20` rewrite rules; a system would bring its own traits and its own die), the alignment grid, the `hitDie`/`class`/`species` field names, and the level-up screen's single hit-die roll (Pathfinder 2e has no hit-die roll, a fixed HP per level). Those are the places to open first.

Stage 5 finish (2026-12-11): an Initiative roll from a sheet (`initFromRoll` in main.js, both mat and lightning paths) puts the character in `bag.init`, replacing a row of the same name; XP is an Edit field; `applyAsi(ch, picks)` (pure, +2/+1+1, base cap 20) and an ability picker on the level-up screen at levels 4/8/12/16/19, logged on the `level` line; a "Back to NAME" chip after a sheet row is rolled on the mat. Specs: characters-play (7), characters-model.

### Rules seam, second pass (2026-12-11)
The `SHEETS` entry now also carries: `rankNames` (proficiency ranks, index = rank; 5e has three), `rankBonus(ch, rank)` (default rank x proficiency bonus), `initiative(ch)` (default Dex; the toy rolls a skill), `hpPerLevel` (flat HP per level, no hit die to roll). The pure functions `rankMax`, `rankBonus`, `initiativeRow`, `skillBonus`, `saveBonus`, `hpGuide`, `levelUp` read them; the level-up screen drops the hit die controls for a flat-HP system. The toy system (`TOY_SHEET`, visible under `?debug` as a rules picker on "Add character") uses all four, so a mechanic can be tried in isolation. Still 5e-shaped: ability score increase (`applyAsi` is +2/+1+1, cap 20), the traits list, the alignment grid, AC, degrees of success.

## Decisions taken by default (owner may overrule)
Recorded as the work goes; each says the escape hatch where there is one.
- **Stage 6, items.** Equipped is a stored switch with no effect on AC or rolls (escape hatch: `equipped` and `effect` are already in the model, so effects attach through `resolveRoll` later). Undo is offered for the latest use only, under the list (the entry flag `undone` is stored, so the Log subtab can offer older ones). The library remembers an item on every save, edits included. Type icons are placeholders (stage 9 pass). Reorder is up/down buttons, not drag.

### Stage 6 status (2026-12-11): done
`src/itemicons.js` (14 inline icons), `charOps.addItem/editItem/removeItem/moveItem/useItem/undoUse`, pure `libraryAdd/librarySearch/useItem`, Items subtab with the type picker and library search (`itemsPanel`, `itemForm` in charui.js). Spec: `tests/characters-items.spec.mjs` (5). Tingle CH-8.
- **Stage 7, notes, log, backstory.** Corpus is smaller than the 40/60/40/30 target (about 25/35/24/24); it is a data file, so growing it is writing, not code (escape hatch: edit `src/backstory-data.js`). "Roll all on the mat" for the generator is not built (skippable per the note); the generator uses the app's seeded RNG. HP undo is allowed only for the latest HP change (older ones would restore stale values); a `use` can be undone from the Items tab or the Log. Alignment: tap the chosen square again to clear. Notes save on leaving the box, not per keystroke.

### Stage 7 status (2026-12-11): done
`src/backstory.js` (pure `genBackstory`, `renderBackstory`), `src/backstory-data.js`, Notes and Log panels, `charOps.undo/note`, HP events carry `from`. Specs: `characters-backstory` (3, node), `characters-notes-log` (3). Tingle CH-9.
- **Stage 8, creator.** The creator makes the character first (an empty "New character") so mat rolls can log against it; Cancel deletes it (a reload mid-creation leaves it in the list: delete it). "All six in a row on the mat" is not built: each ability goes to the mat on its own, or "Roll all six" is a lightning roll (escape hatch: `matRoll` takes any notation, so a chained six-roll is a loop in `createScreen`). Bias rule is as proposed: favoured 5d6 keep 3, neutral 4d6 keep 3, against 3d6 straight. Leanings are plain data in `src/creator.js`. Point buy and the standard array are the 5e numbers and sit in `creator.js`, not on the `SHEETS` entry yet (move them there when a second real system needs different ones). No backstory generation inside Create (it stays a button on Notes).

### Stage 8 status (2026-12-11): done
`src/creator.js` (pure: array, point buy, leanings, `diceRule`, `rollScore`, `quickScores`, `pickAlignment`, `randomName`, `randomOption`, `pickSkills`, `arrayByLeaning`, `quickCharacter`), `createScreen` in charui.js, `matRoll` in main.js (any notation on the mat with an `onResult`), dice buttons in Edit and Notes. Spec: `characters-creator` (5 node, 5 browser). Tingle CH-10.

### Stage 9 status (2026-12-11): done
Checked layouts at 390 and 1280 wide; item reorder buttons made smaller. One full `npm test` (1,018 tests, 30 min): the spike broke three things and one is deliberate. Fixed in bca10f3: `quickOf` referenced an undefined `id` when a story game was running (PD-192 D spec); `grammar-roll` and `rollbox-history` now expect bag version 2. Not touched, needs an owner go: the two golden screen specs (`golden.spec.mjs:137`, 390 and 1280) differ by the new Characters tab (a goldens re-record). `flick.spec.mjs:138` was flaky and passed on retry.

Playtest 4 (`docs/playtests/2026-12-11-session-4.md`, cards PD-142.14.4.1.1 to .14, recap artifact "Pretty Dice Playtest 4: characters recap"): the most useful findings are Roll all six overwriting mat-thrown scores (.1), the stale last-roll chip (.2), Undo only in the Log tab (.3), the dock box rejecting stat names silently (.4), the thin item library (.10), initiative tracker findability and the DM kit (.11). Unconfirmed: the lightning button going to the mat on narrow windows (.12; the spec passes at 390/500/1280). Driver changes: `select`, `selects`, `fill`, `fields`, `clickx`; `PT_GPU=1` runs Playwright's headless shell on the WSL2 GPU (the full Chrome fails at startup there).

Decisions for the owner (defaults taken, none blocking): where the spike lands (4.4 with the grammar work, or 5.0); whether to fix the .1 to .4 findings before merging; whether Lucky is always automatic; whether to re-record the golden screens; Pathfinder data next (the seam is half done); PD-73 note to be updated with this status.

Playtest 4 follow-up (2026-12-11): findings .1 to .4 fixed (`characters-findings.spec.mjs`, 3 tests): Roll all six becomes Roll the rest when some scores are already thrown; the sheet last-roll chip skips creator and level-up die throws; the sheet shows the latest HP change with an Undo beside the HP row (`#chhpundo`); the dock box error now says stat names work in a character's sets and sheet rows (the red box already had a bubble, `#qerr`, which the agents may have missed; the text now explains). Escape hatches: none needed, all additive.
