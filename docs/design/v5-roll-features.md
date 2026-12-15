# v5.0 roll features: rules as data (design, 2026-12-15)

Status: design pass for owner review. Extends `v5-roadmap.md` sections 2.2 to 2.4 and 2.6. Builds on what is already in `v5.0-dev`: conditions change the d20 (`conditionDice` in `src/dmkit.js`, sources collected, adv and dis cancel), the purse and store (`src/economy.js`), slots and rests (`src/characters.js`, `src/charui.js`).

**Owner rubric.** If it affects a roll, we know about it and handle it seamlessly. You tell us your state and the roll you want; we work out the modifiers; you roll. Players update their own state by hand unless a built-in rule changes it in a known way (casting spends a slot). DM tools are for administration, not math.

**The test for every feature:** does it change a roll, and can we apply it automatically with the source named? Yes and yes: it gets an effect. Yes but it depends on something only the player knows ("against poison", "an ally is next to the target"): it gets a one-tap switch. No: it is text.

**Scope:** what a 5e player has on the sheet or in the pack, from the bundled SRD 5.1 (CC-BY 4.0). Nothing else ships built in.

---

## 1. The effect vocabulary (closed)

A **feature** is `{id, name, source, text, effects: [...], choose?, review}`. Classes, subclasses, species, backgrounds, feats, magic items and the universal switches (Bless, Guidance...) all supply features. Effects are the only thing the code interprets; `text` is advisory and shown as-is. A feature that does not fit ships as text only, never as ad-hoc code. New kinds are added on purpose, with a test, in `src/effects.js`.

### 1.1 Effect kinds

| kind | fields | example | applied in |
|---|---|---|---|
| `adv` / `dis` | `on`, `when?` | Rage: `adv` on `check`,`save` with `when:{toggle:'rage', ability:['str']}` | resolveRoll |
| `bonus` | `on`, `value` (formula), `when?` | Archery: `+2` on `attack` when `{weapon:'ranged'}` | sheet row if static, else resolveRoll |
| `dice` | `on`, `dice` (formula like `'col.sneakAttack d6'` or `'1d4'`), `sign` (+1/-1), `when?` | Bless `+1d4` on attack, save; Rage-free Sneak Attack | resolveRoll |
| `prof` | `what` (`skill:x`, `save:x`, `armor:light`, `weapon:martial`, `weapon:longsword`, `tool:x`), `rank` (0.5, 1, 2) | Expertise rank 2; Jack of All Trades rank 0.5 on `untrained` checks | sheet row |
| `reroll` | `on`, `die` (`d20` or `damage`), `at` (`'1'` or `'<=2'`) | Halfling Lucky `d20 -> d20r1`; Great Weapon Fighting `damage r<=2` | resolveRoll |
| `min` | `on`, `die:'d20'`, `value` | Reliable Talent: d20 below 10 counts as 10 on proficient checks | resolveRoll |
| `crit` | `range` (19, 18) or `extraDice` (n) | Champion Improved Critical `range:19`; Brutal Critical `extraDice:1` | crit arming (2.4) |
| `ac` | `base` (formula) with `when`, or `bonus` | Unarmored Defense `base:'10+dex+con'` when `{armor:'none'}`; Defense `+1` when `{armor:'any'}` | `acOf` |
| `speed` | `value` (+/-) or `set`, `when?` | Fast Movement `+10` when `{armor:'not-heavy'}` | `speedOf` |
| `pool` | `id`, `max` (formula), `recharge` (`short`, `long`, `dawn`, or `{short:n}`), `die?` | Rage uses `max:'col.rages'`, `recharge:'long'` | resources |
| `toggle` | `id`, `label`, `scope` (`roll`, `turn`, `sticky`), `cost?` `{pool, n}`, `conc?` | Rage: `sticky`, cost 1 Rage use | sheet switches |
| `offer` | `id`, `label`, `scope:'roll'`, plus inner effects | Dwarven Resilience: "Against poison?" gives `adv` on `save` | roll switches |
| `row` | a sheet roll row: `label`, `terms` (formula), `tags`, `dc?`, `cost?` | Second Wind `1d10+level` heal, Breath Weapon `col.breath d6` with DC `8+con+prof`, Divine Intervention `1d100` vs level | sheetRolls |
| `resist` | `types`, `when?` | Rage: bludgeoning, piercing, slashing | damage-taken prompt (1.4) |
| `set` | `stat`, `value` | Gauntlets of Ogre Power: Str 19 (if lower) | `scoreOf` |
| `sense` / `note` | text | Darkvision 60 ft | display only |

`on` is a list of **roll tags**. Rows already carry `attack`, `check`, `save`, `initiative`, `skill`, `untrained`, `damage`, `spell`, `death`. v5.0 adds specific tags so effects can aim: `skill:stealth`, `save:dex`, `weapon`, `melee`, `ranged`, `heal`, plus the item's id (`item:i8x`) so a +1 weapon targets only itself. The ability stays on `roll.ability` and is gated with `when.ability`, as Rage does today.

### 1.2 Gates (`when`)

All listed keys must hold (AND). Closed set:

`level` (minimum character or class level), `class`, `subclass`, `species`, `subspecies`, `toggle` (id switched on), `offer` (id taken for this roll), `armor` (`none`, `any`, `light`, `medium`, `heavy`, `not-heavy`), `shield` (true/false), `weapon` (`melee`, `ranged`, `finesse`, `two-handed`, `versatile-two`, `one-handed`, `heavy`, `light`, `monk`), `ability` (list), `proficient` (the roll uses proficiency), `choice` (an option picked in `choose`).

Level gates are mostly implicit: a class table row lists which features arrive at which level, so a feature's effects simply exist from then on. Scaling uses `col.*` (2.2) rather than many gated copies.

### 1.3 Formulas

A tiny safe evaluator, no `eval`: integers, `str..cha` (modifiers), `prof`, `level`, `classLevel`, `col.<name>` (the class table column at the current level), `+ - *`, `floor(x/2)`, `max(a,b)`, `min(a,b)`, and dice `NdM` only where the field is a dice field. Anything else fails pack validation. This replaces the `bonus: ch => ...` functions in `TRAITS`, so traits become data.

### 1.4 What stays advisory text (decided)

- Extra Attack, Action Surge's extra action, Cunning Action, Evasion, Uncanny Dodge, Indomitable (the counter is a `pool`; the reroll is the player tapping the save again), Stunning Strike's effect on the target, Wild Shape stat blocks, Favored Enemy and Natural Explorer, languages, tool use outside checks, Stonecunning detail, Divine Sense, Remarkable Athlete is an effect (`prof` rank 0.5 on Str/Dex/Con checks not proficient) but the running-jump part is text.
- Damage **taken** is player state. Resistance does one thing: while a `resist` effect is active, the Damage input shows "Halve (Rage: resistant to slashing)" as one tap. No damage typing of incoming hits in v5.0.
- Anything about the **target** (Hunter's Mark tracking, Hex's ability check disadvantage on the target, cover) belongs to the DM side or the tracker, not the player's math.
- Carrying capacity: shown as a weight total, no effect (the standard rule changes no roll; variant encumbrance is out).

---

## 2. Where the data lives and how it flows

### 2.1 One pure collector, one pure resolver

```
features = featuresOf(ch, RULES)           // class table rows to level, subclass, species+sub, background, feats, equipped items, universal switches
effects  = effectsOf(ch, features)         // flattened, gated, each tagged {src:'Rage', featureId:'rage'}; formulas evaluated
rows     = sheetRolls(ch, ref, effects)    // static parts baked in, with a `parts` breakdown
res      = resolveRoll(roll, ch, tags, effects)   // dynamic parts; returns notes and `consumed`
```

All four are pure functions of the character plus the built `RULES` (made once from the packs). `resolveRoll` keeps today's signature shape; the fourth argument changes from the `TRAITS` table to the effect list, and callers that pass nothing get `effectsOf(ch, featuresOf(ch, RULES))`.

**Split rule (decided):** an effect that depends on nothing the player switches is **static** and is part of the sheet number (proficiency, expertise, Jack of All Trades, Archery, Dueling, +1 weapon, armor-driven Stealth disadvantage is a note on the row). Anything gated by a toggle, an offer, a condition or a one-shot is **dynamic** and is applied in `resolveRoll`. Why: the number on the sheet must equal the number added when nothing is switched on. (Today Jack of All Trades is added in `resolveRoll`, so the sheet shows +2 and the roll adds +3; this fixes that.)

### 2.2 Inside resolveRoll (order)

1. Stat names to numbers (as today).
2. Flat `bonus` effects that apply: add to `mod`, push `applied` `{name: src, value}`.
3. `dice` effects: append signed terms `{count, sides, sign, src}` (Bless +1d4, Bane -1d4, Rage damage is a `bonus`, Sneak Attack and Hunter's Mark are dice).
4. `reroll` and `min` on the d20 or damage dice: through `applyRule`, extended with `min` and damage rules; never stack (first source wins, the note names it).
5. Advantage and disadvantage: collect sources from effects, offers, toggles (`switched on`) and `conditionDice`; any adv plus any dis gives a straight roll; the note names every source on both sides (exactly today's text). Multiple sources on one side never give 3d20.
6. Crit: if `active.crit` is set and the row is `damage`, double every dice term's count (including Sneak Attack, Smite, Hunter's Mark), add `extraDice` weapon dice; note "Critical: dice doubled (natural 20 on Longsword attack)".
7. Return `{terms, mod, applied, notes, modText, consumed}`. `consumed` lists the one-shot switches this roll used (`adv`, `guidance`, `crit`, `sneak`, `offer:dwarven-resilience`); `main.js` clears exactly those, replacing the hard-coded adv/dis clearing at `main.js:1328`.

Notes keep the existing `{trait, name, text}` shape so `traitReports` and the log stay unchanged. Text style: `Rage: advantage on Strength`, `Bless: +1d4`, `Advantage (switched on) and disadvantage (Poisoned) cancel: a straight roll`.

### 2.3 Switches: toggles, one-shots, offers

`ch.active` (already validated as a set of `true` flags) holds them all. Three scopes:

| scope | cleared by | examples |
|---|---|---|
| `roll` | the next matching roll (`consumed`) | Advantage, Disadvantage, Guidance, Sneak Attack this hit, Critical, Divine Smite, offers ("Against poison?") |
| `turn` | the tracker advancing past this character, or the sheet's "End turn" | Reckless Attack |
| `sticky` | the player, a rest, or a rule (Rage ends; casting another concentration spell) | Rage, Bless, Hex, Hunter's Mark, Mage Armor, Concentrating |

The sheet shows the switches that fit this character (by features) above the roll rows, grouped "On me" (Rage, Bless, Mage Armor) and "This roll" (Adv, Dis, Guidance, offers). Universal received effects (Bless, Bane, Guidance, Bardic Inspiration held) are available to every character because someone else casts them. Switching on a toggle with a `cost` spends from its pool with Undo, and is refused with a plain reason when the pool is empty.

Bardic Inspiration is a **held die**, not a pre-roll switch: the player can add it after seeing the d20 (SRD rule). The held die (`active.inspired = 8`) shows an "Add d8 (Bardic Inspiration)" chip on the result card of the next attack, check or save; tapping rolls it and appends to the same log entry. Decided because the pre-roll version misplays the rule.

### 2.4 Crit arming (a built-in rule that changes state)

When an attack row rolls a natural 20 (or within a `crit.range`), the app sets `active.crit` (scope `roll`) for that weapon's damage row and says so in the result: "Critical hit: your next Longsword damage doubles the dice". The player can switch it off. Spell attacks arm their spell damage row the same way.

### 2.5 The "why" on the sheet

`sheetRolls` rows gain `parts: [{src, value}]`, e.g. Stealth `+7 = Dex +3, Proficiency +2, Expertise +2` plus `flags: ['Disadvantage: Chain mail']`. Tapping the number (or a long press on phones) shows the parts in one line; the AC pill does the same (`AC 18 = Chain mail 16, Shield +2`, or `AC 15 (set by hand)`). The log keeps `applied` and `notes` frozen, so editing the sheet later cannot rewrite history (as today).

---

## 3. Armor and weapons

### 3.1 Linking items to the pack

Items gain two optional fields, validated in `checkItem`: `ref: {kind: 'armor'|'weapon'|'magic', name}` (set when added from the store or pack search; name matching stays as the fallback, as `refRows` does now) and `bonus` (0 to 3, the +N of a magic weapon, armor or shield; offered when the name ends in "+1"). One body armor and one shield count; a second equipped one is ignored with a sheet warning.

### 3.2 AC (`acOf(ch, effects)`, pure)

Parse the pack's `ac` string at build time into `{base, dex: 'full'|2|0}`: `"11 + Dex modifier"` gives full Dex, `"(max 2)"` caps at 2, `"16"` no Dex, Shield `"+2"` is `{shield: 2}`. Fail the pack build on an unparsed value.

1. Candidates: worn armor `base + bonus + dex (capped)`; if no armor: `10 + dex`, plus every applicable `ac.base` effect (Barbarian `10+dex+con`, Monk `10+dex+wis` when no shield, Draconic Resilience `13+dex`, Mage Armor toggle `13+dex`).
2. Take the highest candidate; add shield (2 + its bonus, unless a gate forbids it), then `ac.bonus` effects (Defense +1 in armor, Ring of Protection +1 when attuned).
3. A typed `ch.ac` wins and is labelled "set by hand", with a "Use worked-out AC (17)" button that clears it. Existing characters keep their typed AC, so nothing regresses.

### 3.3 Armor effects on rolls (all automatic, source named)

| pack field | effect |
|---|---|
| `stealth: "Disadvantage"` | `dis` on `skill:stealth`, source the armor's name |
| `strength: "Str 13"` | Str score below it: `speed -10`, source "Chain mail (Str 13)" |
| armor not proficient (class/species `prof armor:*`) | `dis` on every attack, check and save that uses Str or Dex; spell rows get a note "cannot cast in armor you are not proficient with" |
| shield not proficient | same, from the shield |

### 3.4 Weapons

- **Proficiency**: from class (`weapon:simple`, `weapon:martial`, named weapons for Bard, Druid, Monk, Rogue, Sorcerer, Wizard), species (Elf, Dwarf), feats. Not proficient: no prof bonus, part shown as "not proficient (+0)".
- **Ability**: melee uses Str; ranged weapons use Dex; finesse uses the higher of Str and Dex, with a per-item override `item.ability` (`str`/`dex`) for the rare case a player wants the other; thrown melee weapons keep their melee ability, so no extra row. Monk weapons and unarmed strikes may use Dex (Martial Arts) and the Martial Arts die if larger.
- **Rows**: attack `ability + prof (if proficient) + bonus + static bonuses`; damage `weapon die + ability mod + bonus`. **Versatile**: a second damage row "two-handed (1d10)" when no shield is equipped. **Unarmed strike** row always present: `1 + Str` (Monk: Martial Arts die). **Off-hand** (two light weapons equipped): the second weapon's damage row has no positive ability modifier unless Two-Weapon Fighting style.
- Magic weapon `bonus` adds to attack and damage of that item only (`on: ['item:<id>']`).

### 3.5 Fighting styles (a `choose` on Fighter 1, Paladin 2, Ranger 2)

| style | effect |
|---|---|
| Archery | `bonus +2` on `attack` when `weapon:ranged` (static) |
| Defense | `ac.bonus +1` when `armor:any` |
| Dueling | `bonus +2` on `damage` when `weapon:one-handed` melee and no other weapon equipped (static) |
| Great Weapon Fighting | `reroll damage <=2` when `weapon:two-handed` or `versatile-two` melee |
| Protection | text (it is a reaction on someone else's attack) |
| Two-Weapon Fighting | off-hand damage row keeps the ability modifier |

---

## 4. Data: pack schema v2

### 4.1 New sections

Pack `version: 2` adds `classes`, `subclasses`, `species`, `backgrounds`, `features`, `feats` (and `effects` on `magicItems`). Version 1 packs still load.

```json
"classes": [{ "id": "barbarian", "name": "Barbarian", "hitDie": 12, "saves": ["str","con"],
  "skills": {"pick": 2, "from": ["animal handling","athletics","intimidation","nature","perception","survival"]},
  "prof": ["armor:light","armor:medium","armor:shield","weapon:simple","weapon:martial"],
  "casting": null,
  "subclassLevel": 3, "subclassLabel": "Primal Path",
  "table": [{"level": 1, "features": ["rage","unarmored-defense-barbarian"], "cols": {"rages": 2, "rageDamage": 2}}, ...] }],
"casting": {"ability": "cha", "kind": "full|half|pact", "prepared": "cha+level"|null, "cantrips": "col.cantrips", "known": "col.spellsKnown", "list": "Bard", "ritual": true},
"subclasses": [{"id": "berserker", "class": "barbarian", "name": "Path of the Berserker", "table": [{"level": 3, "features": ["frenzy"]}, ...]}],
"species": [{"id": "dwarf", "name": "Dwarf", "asi": {"con": 2}, "size": "Medium", "speed": 25, "features": ["darkvision-60","dwarven-resilience","dwarven-combat-training", ...],
  "sub": [{"id": "hill-dwarf", "name": "Hill Dwarf", "asi": {"wis": 1}, "features": ["dwarven-toughness"]}]}],
"backgrounds": [{"id": "acolyte", "skills": ["insight","religion"], "languages": 2, "equipment": "...", "features": ["shelter-of-the-faithful"]}],
"features": [{"id": "rage", "name": "Rage", "source": "Barbarian 1", "text": "...", "effects": [...], "choose": null, "review": "ok"}],
"feats": [{"id": "grappler", ...}]
```

`CLASS_RULES`, `CASTER_KIND`, `CAST_AB`, the slot tables and `SPECIES_SPEED` in `characters.js` become **derived** from the SRD pack (kept as the hand-typed oracle fixtures in tests, see 6). `slotMax` reads `casting.kind`; the tables stay byte-identical.

`choose`: `{n, from: [{id, name, effects}]}` for fighting styles, Expertise (skills), Draconic Ancestry (type and breath shape), Circle of the Land terrain, Hunter's Prey, High Elf cantrip. Picks live in `ch.choices: {featureId: [optionId]}` (validated in `normalizeCharacter`). An unmade choice shows a "Choices to make" box on the sheet; the feature's other effects still apply.

Multiclass-ready shape (decided): `ch.class`/`ch.level` stay, and `featuresOf` reads them as `[{class, level}]`, so a later `ch.classes` list needs no data change.

### 4.2 What SRD 5.1 contains

12 classes with one subclass each (Berserker, Lore, Life, Land, Champion, Open Hand, Devotion, Hunter, Thief, Draconic Bloodline, Fiend, Evocation); 9 species with Hill Dwarf, High Elf, Lightfoot Halfling, Rock Gnome sub-races; 1 background (Acolyte); 1 feat (Grappler). Artificer is not SRD: `CLASS_RULES.Artificer` stays as write-in support, no features.

### 4.3 What the extraction script produces, and what is hand work

`scripts/packs/make-srd51-pack.py` gains:

| output | how | automatic? |
|---|---|---|
| class level tables (prof bonus, features per level, columns: Rages, Rage Damage, Martial Arts, Ki Points, Unarmored Movement, Sneak Attack, Sorcery Points, Spells Known, Cantrips Known, Invocations Known, slots) | parse "The X" table rows | yes, checked against the oracle |
| hit die, saves, armor/weapon/tool prof, skill pick list | "Hit Points" and "Proficiencies" blocks | yes, review |
| feature id, name, text, source level | headings inside each class and subclass | yes |
| species, sub-races, ASI, speed, size, traits text | species chapter | yes, review |
| Acolyte | background chapter | yes |
| **effects for every feature** | `packs/srd-5.1-effects.json`, keyed by feature id, merged at build | **hand-entered, owner-reviewed** |
| `choose` option lists | same effects file | hand-entered |
| magic item effects (+N, Ring/Cloak of Protection, Bracers of Defense, Stone of Good Luck, ability-setting items, Amulet of Health) | same file | hand-entered |

The build fails if a table names a feature with no text, if an effect has an unknown kind, gate or formula token, or if a class table disagrees with the oracle fixture. It prints the count of features with `review: "todo"` and with text only. The effects file is our own structured data about the rules; the pack's existing CC-BY attribution covers the SRD text it travels with.

**Licensing (unchanged rule):** only SRD 5.1 ships built in, with the attribution already in the pack header and Packs panel. A user pack can carry the same v2 sections for their own books, marked non-redistributable, and is never bundled.

---

## 5. Slice plan

Sizes: S about half a day of agent work, M one to two days, L three or more. Each slice ends with its own tests (`@quick` model tests) and one recorded replay scenario (`scripts/replay.mjs`, `tests/replay-scenarios.spec.mjs`) for owner review.

| # | slice | files | tests | replay scenario | size |
|---|---|---|---|---|---|
| 1 | **Effects core.** `src/effects.js`: schema validator, formula evaluator, `effectsOf`; port the 5 traits to features with identical behaviour; `resolveRoll` takes effects and returns `consumed`; `parts` on sheet rows; Jack of All Trades moves into the sheet number | effects.js (new), traits.js, characters.js, main.js (consumed clearing) | each kind and gate; formula fuzz (rejects junk); old trait outputs unchanged (golden of today's notes) | Pip (halfling rogue) and a bard: Lucky reroll, JoAT shown in the number and the roll agree | M |
| 2 | **Dice engine gaps.** signed dice terms (`-1d4`), per-term `src` labels in the detail, `min` per die, damage-die reroll `r<=2`; check the parser in `main.js:253` first | main.js parse/eval, traits.js `applyRule` | notation round-trip; `1d20min10` never below 10; `2d6r<=2` | Reliable Talent and GWF by hand-typed notation | S |
| 3 | **Switches that change rolls.** toggle/offer/one-shot scopes; universal Bless, Bane, Guidance, Bardic Inspiration held; Rage (costs a use, damage bonus, resist prompt), Reckless Attack, Mage Armor, Hunter's Mark, Hex, Concentrating; crit arming and doubling; Sneak Attack one-shot on finesse/ranged damage | effects.js, traits.js, charui.js (switch strip, result chip for held dice), main.js | adv/dis cancel with every source mix; scope clearing; crit doubling incl. Sneak Attack; cost refusal | Barbarian 5: Rage on, Str check (adv, note), greataxe damage +2, crit on attack then doubled damage; cleric casts Bless, ally attacks +1d4 | M |
| 4 | **Armor-driven AC and armor effects.** `ref`/`bonus` on items, `acOf`, AC parts, typed AC override, stealth dis, Str speed, non-proficient armor dis | characters.js, effects.js, charui.js, economy store adds `ref` | AC golden table (armor x shield x Dex x unarmored features x Mage Armor); old typed AC kept | Fighter buys chain mail and shield in the store, equips, AC 18 with parts; Stealth row shows disadvantage | M |
| 5 | **Weapon proficiency and ability.** class/species weapon prof, finesse choice, versatile row, unarmed strike, off-hand, +N weapons, fighting styles | characters.js `refRows`, effects.js | attack-bonus golden table (weapon x prof x Str/Dex x style) | Ranger with longbow (Archery +2) and Wizard with a longsword (not proficient) | M |
| 6 | **Pack v2 extraction.** classes, subclasses, species, Acolyte, feature text, columns; derive `CLASS_RULES`, slots, speeds from the pack | make-srd51-pack.py, build-pack-module.mjs, packs.js loader, characters.js | rules oracle (6) passes; v1 packs still load | none (data); Packs panel shows the new sections | L |
| 7 | **Effects data for all features** (12 classes L1 to 20, 12 subclasses, species, Acolyte, Grappler), `choose`, "Choices to make" box; species traits replace `SPECIES_TRAITS`; offers (Dwarven Resilience, Brave, Fey Ancestry, Gnome Cunning, Danger Sense) | packs/srd-5.1-effects.json, charui.js | oracle feature lists; per-class effect smoke at 1/5/11/20 | one character per class at level 5, every row tapped once (the per-class audit) | L, owner review |
| 8 | **Class resources.** pools (Rage, Ki, Sorcery Points, Channel Divinity, Wild Shape, Bardic Inspiration as the bard's pool, Second Wind, Action Surge, Lay on Hands as an HP pool, Arcane Recovery, Indomitable), counters on the sheet, recharge through the existing `rest` op, `row` effects (Second Wind heal, Breath Weapon, Divine Intervention) | effects.js, charui.js `rest`, characters.js | maxima from the oracle; rest restores per recharge; spend/Undo | Fighter: Second Wind, Action Surge, short rest restores both; Monk spends Ki | M |
| 9 | **Spellcasting details.** known/prepared counts from `casting` (warn on over-count, no block), concentration set automatically when casting a "Concentration" spell (ends the previous one, note), Con save row offered when damage is taken while concentrating (DC max(10, half)), cantrip scaling at 5/11/17, upcast damage from slot level, healing rows (Cure Wounds + mod; Disciple of Life +2+level), Empowered Evocation, Sorcery Point to slot conversion | characters.js `refRows`, charui.js, effects.js | spell rows for 20 sample spells at levels 1/5/11/17; DC and attack already exist (keep their tests) | Cleric 5 casts Bless (concentration on), takes 14 damage, Con save DC 10 offered; upcast Cure Wounds | M |
| 10 | **Magic items with roll effects** and attunement (3), item `effects` from the effects file | effects.js, charui.js items | per item effect; attunement cap | Paladin with +1 longsword and Cloak of Protection | S |

Order rationale: 1 to 5 change rolls for every existing character with no new data; 6 and 7 are the big data job and can run in parallel with 4 and 5 once 1 is in; 8 and 9 build on the feature table.

---

## 6. Rules-oracle test strategy

- **Independent fixture.** `tests/fixtures/srd51-oracle.json` is hand-typed from the SRD class tables, not generated by the script, and owner-spot-checked. For each of the 12 classes at levels 1, 5, 11, 20: proficiency bonus, hit die, saves, slots per level, cantrips and spells known (or the prepared formula), every class-table column (rages, rage damage, ki, martial arts die, sneak attack, sorcery points, invocations), feature id list to that level (class plus SRD subclass), resource maxima for a fixed ability array.
- **Two checks.** The pack build compares extracted tables to the fixture (fails the build). A `@quick` spec builds a character per class per level through `featuresOf`/`effectsOf` and asserts the same numbers through the public functions (`profOf`, `slotMax`, pool maxima, `sheetRolls` save rows).
- **Golden tables.** AC (13 armors and none x shield x Dex -1/+2/+4 x Unarmored Defense x Mage Armor), attack and damage (each SRD weapon x proficient or not x Str/Dex x fighting style), Stealth disadvantage rows.
- **resolveRoll properties.** adv and dis from any sources cancel; no source gives 3d20; rerolls never stack; `consumed` contains exactly the one-shots that matched; the same input gives the same output (pure); crit doubles every dice term once.
- **Replay scenarios.** One per slice (table above), plus "one character per class at level 5" as the standing regression set run at batch checkpoints.

---

## 7. Decisions I made (clear winners)

- Effects are data in a closed vocabulary; no per-feature code. One evaluator, one validator.
- Static effects live in the sheet number, dynamic ones in `resolveRoll`, so the sheet and the roll always agree.
- `resolveRoll` stays pure and reports `consumed`; the caller clears switches.
- Situational advantages the app cannot know are one-tap offers, not automatic.
- Bardic Inspiration is added after the d20 is seen (SRD rule), from a chip on the result.
- A natural 20 arms a crit for the matching damage row; the player can switch it off.
- Resistance is a one-tap Halve on the damage input, no damage typing.
- Typed AC and typed speed still win, labelled "set by hand".
- Over-preparing spells warns, never blocks.
- Effects data is a separate hand-reviewed file merged at build; text comes from the SRD extraction.
- Shape is multiclass-ready; UI stays single class.

## 8. Judgement calls for the owner (true 50/50s)

1. **SRD 5.1 (2014) or SRD 5.2 (2024) for v5.0.** 5.2 is what new players learn (weapon mastery, backgrounds give ability scores); 5.1 matches everything already built (spells, monsters, conditions, slot tables). **Recommend 5.1 for v5.0**, with the schema able to hold a 5.2 pack as a second ruleset later; mixing them in one sheet would be wrong.
2. **Frightened applied automatically.** It only applies while the source is in sight. Today it is automatic and the player cancels it with the Advantage toggle (which also cancels real disadvantage). **Recommend: keep it automatic, and let the note on the roll switch say "Frightened: not in sight this roll" as a one-shot that removes just that source.**
3. **Exhaustion levels.** SRD 5.1 has six levels; today "Exhausted" means level 1 only. Tracking a level (0 to 6) makes attacks and saves at disadvantage from 3, speed halved at 2, HP max halved at 4, and a long rest with food lowers it by one. **Recommend: track the level** (one number on the chip), because levels 2 to 4 change rolls and speed.
4. **Alert is not SRD 5.1** (only Grappler is). The existing hand-coded `alert` trait would no longer ship built in. **Recommend: keep it as a "house feature" any character can add**, labelled not SRD; drop it only if you want the built-in set to be strictly SRD.
5. **Multiclassing in v5.0.** The roadmap puts it out. The data shape is ready; the cost is mostly the builder and slot-combining rules. **Recommend: keep it out of v5.0**, add in v5.1.
6. **Reckless Attack's scope.** Per the rules it lasts the turn; the sheet has no turn unless the tracker is running. **Recommend: `turn` scope cleared by the tracker or an "End turn" tap**, rather than clearing after one attack (which breaks Extra Attack).
