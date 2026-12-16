# Spell list on the sheet (draft, 2026-12-16)

Status: design draft by the 5.0 session (Sonnet). An Opus review pass is available before building. Owner request: "Start on the wizard spell list design". Visual: `docs/design/spell-list-mockup.html`.

## Where we are
- A spell is an **item** whose name the pack resolves (`sheetRolls`, `src/characters.js` around line 296): a spell attack, save DC, damage and healing row per item, keyed `satk:/sdc:/sdmg:/sheal:<item id>`. Scrolls, wands and staffs ("Scroll of X") use the same path with their own charges.
- Slots, concentration, upcast dice, cantrip scaling, Empowered Evocation, Disciple of Life and Flexible Casting are done (slice 9, PD-304/305). The slot is chosen automatically (lowest free at or above the spell level); there is no slot picker.
- `spellLimits(ch)` gives cantrips known, spells known or the prepared count. The Items tab shows a warning-only counter.
- There is no list view, no known/prepared state, no spell text on the sheet, no class filter and no way to see "what can I cast". The PC look-up shows weapon attacks only; `window.__pd.spellArea` needs an item named for the spell.
- The pack has 314 SRD spells with `level`, `classes`, `school`, `castingTime`, `range`, `components`, `duration`, `concentration`, `ritual`, `text`, `higher` (Wizard 194, Cleric 99, Druid 101, Bard 105, Sorcerer 114, Warlock 59, Ranger 36, Paladin 29).

## Rubric
Same as the rest of v5.0: the player says what they cast; we handle slots, DC, attack bonus, upcast, concentration and what changes the roll. Limits warn and never block. A typed value wins. The pack is reference text; we do not re-author spells.

## Proposal

### Data
`c.spells = [{ id, name, mode, src? }]`
- `mode`: `known` (known casters, cantrips, racial and feat spells), `book` (Wizard spellbook entry), `prepared` (chosen for today; Wizard from the book, Cleric/Druid/Paladin from the class list), `always` (domain, oath or racial; cannot be unprepared).
- A Wizard spell in the book that is also prepared is one entry with `prepared: true` (a flag, not two entries). Cantrips are always ready.
- `spellEntries(ch)` is the single reader: `c.spells` plus any legacy item that resolves to a pack spell (so existing characters keep their rows and ids; nothing is migrated destructively). `sheetRolls` loops over `spellEntries` instead of `items`; row keys keep the entry id, so saved log lines and the `spellArea` hook still resolve. Scrolls, wands and staffs stay items.
- Rows exist only for spells you can cast now: cantrips, known, prepared, always, and ritual-tagged book spells (ritual casting, note only: no slot).

### Rules by class (SRD 5.1)
- **Wizard:** spellbook (6 spells at level 1, +2 per level; copy from scrolls is a DM matter, we offer "Add to book"). Prepared = Int modifier + level, chosen from the book. Cantrips 3, then 4 at 4, 5 at 10.
- **Cleric, Druid, Paladin:** the whole class list is available; prepare Wis/Wis/Cha modifier + level (Paladin half level). Domain and oath spells are `always` (needs hand data; see phasing).
- **Bard, Sorcerer, Ranger, Warlock:** known list from `spellLimits`; replace one on level up. Warlock uses pact slots (already modelled).
- Multiclass: out of 5.0 (JC-5).

### UI
- A **Spells** sub-tab next to Items, casters only (non-casters see nothing). Header line: casting ability, spell save DC, spell attack bonus, then the slot pips already on the sheet, and the counters "Prepared 7 of 8 · Cantrips 3 of 3" (warning colour when over, never blocking).
- Spells grouped by level. Each row (34px on a phone): name, school chip, `C` (concentration) and `R` (ritual) marks, a **Cast** button; prepared casters get a checkbox to prepare. Tap the name to unfold range, components, duration, the pack text and "At higher levels". If the spell makes a roll, Cast shows the same rows as today (attack, DC, damage, healing).
- **Cast** opens a one-line slot choice only when more than one slot level is free ("Cast at 3rd · 4th · 5th"), defaulting to the lowest; this removes the "no slot picker" gap. Cantrips and rituals have no choice.
- **Add spells**: a sheet with a search box and filters (level, school, "my class list", "can cast now" = level at most the highest slot). Class filter on by default; turning it off warns "not on your class list" and adds anyway (typed wins).
- On the phone Strip, the Actions chip already shows rolls; spells ride along as Actions rows for prepared attack and save spells, so an in-combat cast needs no tab change.
- The DM look-up for a PC lists weapon attacks and prepared attack/save spells with DC and damage, rolled through the sheet. `spellArea(cid, name)` reads `c.spells`.

## Phasing (each ends with scenarios and the UX friction loop)
1. **S1 data model:** `spellEntries`, `sheetRolls` over entries, no visible change. Test: every existing spell row and key is byte-identical.
2. **S2 Spells tab, read-only:** grouped list, unfold text, counters, prepare checkbox for prepared casters.
3. **S3 Add and remove spells** from the pack with class filter and level filter; Wizard "Add to book"; level-up prompt for new spells (to decide line).
4. **S4 Cast with slot choice**, ritual casting note.
5. **S5 look-up and hooks:** PC look-up spell rows, `spellArea` on entries.
6. **S6 always-prepared** domain/oath/racial spells (hand-authored data, reviewed like `packs/srd-5.1-effects.json`).
7. **S7 playtest:** a caster's day on a phone (Wizard 5, Cleric 5, Sorcerer 5), player and DM sessions.

## Judgement calls for the owner
1. **Own list, items stay for scrolls and wands** (recommended) versus keeping spells as items and only adding a view. Own list is the only way to get known/prepared and a real Add flow.
2. **Prepared must come from the book (Wizard):** recommend warn, never block.
3. **Always-prepared domain and oath spells:** recommend S6, after the list works; needs hand data for 8 or so subclasses.
4. **Spell text in the sheet:** the SRD spell text is shown from the pack (reference, not re-authored). Confirm that is wanted on a phone (it is long; unfolded one at a time).
5. **Ritual casting:** note only ("no slot, +10 minutes") or a cast button that skips the slot. Recommend the button with the note.

## Risks
- Row keys are in saved logs and golden screenshots: S1 must prove identical keys. Golden re-records need the owner's go.
- 5.1 uses `spellArea` and `attacksOf`: keep both working through S1 and S5.
- A phone sheet already carries Sheet / Items / Notes / Character log: Spells is a fifth tab; check the tab strip at 390px (could fold Notes and Character log under "More").
