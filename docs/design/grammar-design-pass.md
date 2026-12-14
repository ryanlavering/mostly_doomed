# Grammar design pass (setup)

Status: setup, 2026-12-10. Owner request: "do a design pass on the grammar again; sort and incorporate new ideas, and consider whether our current ideas could be refined." Nothing here is decided. This file is the brief for the pass: ground rules, what exists, every open idea in one place, the tensions to resolve, a worked-example set to test any syntax against, and the rounds.

## 1. Ground rules (owner, 2026-12-10)

1. **Clean slate.** No legacy grammar requirement holds for this pass. Anything may change. Old notations (saved bags, URLs, tests, Help) get a one-time migration at the end, not a design constraint.
2. **Simple stays simple.** `2d6+3`, `d20+5 adv`, `4d6dl`, `5d12{noto#1}`-class one-liners must stay short and readable.
3. **Two tiers.** Common patterns keep **shortcuts**; every shortcut has a more expressive **full form** that says the same thing explicitly. A shortcut is defined by its expansion (a table), so the two cannot drift.

## 2. Source material

- Today's behaviour: `src/help.js` (GRAMMAR, EXAMPLES), the parser (`parseNotation`, `fmtNotation` in `src/main.js`), `docs/design/custom-set-grammar.md` (face blocks, packs, seeds), `docs/design/roll-triggers.md` (pipeline phases, `r`, triggers, chains, traits), `docs/design/designs-sets-model.md`, `docs/design/dice-bag-design.md`, `docs/design/game-script-language.md` (vocabulary catalog, script sketch).
- Cards: PD-251 (grammar overhaul), PD-258 (per-instance overrides, per-face settings), PD-226/227/228 (choices), PD-142.42 and .2/.3/.4/.5 (triggers, chains, traits, variables), PD-223 (`rr`), PD-127 and PD-161 (custom faces and controls), PD-209 (shape variants through the grammar), PD-249 (dreidel sides), PD-224 ((i) primer), PD-229 (specialty dice), PD-253/254/255/256 (game scripts, tabletop items, world dice, pig dice).

## 3. What the grammar covers today

| Concept | Today's spelling |
|---|---|
| Dice, sides | `NdS`, `d%`, S from 2 to 120 |
| Arithmetic | `+ - n`, mixed dice |
| Keep / drop | `kh kl dh dl` with optional count |
| Advantage | `adv`, `dis` (also as a spaced word) |
| Reroll | `r1`, `r<=2`, `r<N`, `r>N`, `r>=N`; before keep/drop |
| Repeat | `3x ...` |
| Shape variant | `d7~long`, `d48~round=90` |
| Design | `d20@name` |
| Face block | `5d12{noto#1}`, `{memes}`, `#seed`, `!ordered`, `!same`, limits |
| Triggers, chains, traits, variables, choices | designed (roll-triggers.md, PD-226..228), not all built |

Observation: roughly nine sigils or suffix styles (`x ~ @ { } # ! : $`), each added for one need. The pass should ask what the nouns are and give each noun one form, not add a tenth style.

## 4. The ideas to place (grouped)

**A. Dice and shapes.** Variants as parameters (`shape=d12rhombus`, `spike`, PD-209); roundness and other shape numbers; dreidel sides by name (PD-249); d1 and non-polyhedral bodies (PD-211, gomboc work); table tray shape is a play option, not a die property.

**B. Faces.** One consolidated face spec: packs, seeds, ordering, sameness, limits, per-glyph value override, void faces (PD-251, custom-set-grammar.md); custom faces (PD-127) and their controls (PD-161); specialty non-numeric sets (PD-229).

**C. Per-instance overrides (new, PD-258).** Any style property overridden for one die term or one die, distinct from `@design` (which sets the whole style), and the same at the face level. Owner's example: "this die is green, face 6 is extra large, use a pip for face 1." Resolution order to settle: base design, set, die override, face override.

**D. Roll rules.** keep/drop, adv/dis, reroll `r` and repeating reroll `rr` (PD-223), exploding dice, triggers and the phase pipeline, chained rolls (hit then damage), traits (named clause bundles), variables (`$name`), choices from a set (PD-226..228), result tables.

**E. Looks, sets, designs.** What `@` names (a design), how sets and designs link (PD-202, PD-214), "use design for this set", saved bag shape.

**F. Beyond dice.** Game turns and scoring as script (PD-253), tabletop items (PD-254), world and historical dice (PD-255), pig dice (PD-256). The question for this pass is only the boundary: what dice notation must leave room for, not designing those languages.

**G. Usability.** (i) primer on formula fields (PD-224), set-editor shorthand for choices (PD-227), Help generated from one grammar table so docs cannot drift.

## 5. Candidate principles to test (proposals, not decisions)

1. **Levels.** A formula has levels: roll, pool (a group of dice), die term, face. Each level has the same override mechanism, so "set a property here" is one form everywhere (this is the generalisation PD-258 asks for).
2. **One concept, one form, one place.** Every concept gets a single spelling and sits at a single level; flags and suffixes are sugar for it, listed in an expansion table.
3. **Names resolve one way.** Designs, sets, packs, traits and variables are looked up in a stated order (instance, bag, built-in) with a clear error for an unknown name.
4. **Order by phase, not position.** Keep what roll-triggers.md already does: meaning does not depend on where the text sits.
5. **Canonical form.** Every notation normalises to one canonical string; parse then format is stable; sugar expands to canonical and may be re-shortened for display.
6. **Sigils are a budget.** Reserve each punctuation mark for one role; prefer `key=value` inside one bracket kind over new sigils.
7. **Grammar as data.** One table drives the parser, the formatter, Help and the (i) primer.

## 6. Tensions to resolve

- `{...}` is the face block today; per-instance overrides want a bracket too. One bracket with typed contents, or two kinds?
  - Face block syntax decided 2026-12-13 (owner): `;` clauses, `,` list items, bare name = set, quoted = label, `#seed`, `[n]` index, `*count`, `=value`, `;same`; `!` flags dropped. See the Revision section of `custom-set-grammar.md`. The question of one bracket for overrides stays open.
- `@` (whole design) next to `key=value` overrides: is `@name` just sugar for a bundle of overrides on a base?
- `:` means triggers; choices use `:choices(set)`. Same clause family, or a separate word?
- `~` variants versus shape parameters (`shape=`, `round=`): one mechanism?
- Face selection: by index, by label, by predicate ("every face above 4"); what does "face 6" mean on a die whose face 6 moves with the seed or shuffles?
- Where `$` variables and traits live (roll level or character level), and whether a table or script can call them.
- How much of games/script (category 4 to 11 in game-script-language.md) the dice grammar should leave room for.

## 7. Worked examples (every candidate syntax must write these)

1. Three plain rolls: `2d6+3`, `d20+5` with advantage, `4d6` drop lowest, `3x 4d6dl`.
2. Reroll ones once; reroll ones until none (`rr`).
3. A d7 long variant; a d48 at 90% roundness; a d12 as a rhombic shape.
4. Five story dice from pack "noto", seed 3, all different.
5. A set with two designs and one shared deal of faces.
6. The owner's override example: a green d6 where face 6 is extra large and face 1 shows a pip.
7. A d20 on design "dragon" with only the font changed.
8. A d12 mapped to a table of animals; an even-split table on a d20 (3 choices) and a d6 table with gaps.
9. Halfling: reroll a natural 1 on any d20 attack (trait applied to a roll).
10. Attack roll that on a hit rolls damage (chained), with `$prof` and `$str` variables.
11. A dreidel with a custom letter on one side.
12. A percentile roll; a dice pool with success counting (count faces at or above 5).
13. A Yacht hand (five d6, hold two, roll again) written as a roll, to see where dice notation stops.
14. A coin d2 with faces "heads/tails" and a different design.

## 8. Rounds

1. **Vocabulary (small, mostly Sonnet).** Settle the nouns, the levels and the override model; fold the open cards into section 4 and fix the tension list. Output: a one-page vocabulary and the owner's answers to section 9.
2. **Candidate syntaxes (design work, best done in one Opus session).** Three genuinely different candidates, each writing all section 7 examples plus its expansion table of shortcuts and its worst case. Output: `docs/design/grammar-candidates.md`.
3. **Pick and stress-test.** Owner picks or mixes; edge cases (names, errors, round trip, Help text, accessibility of typing on a phone keyboard). Output: the chosen grammar spec.
4. **Plan the build.** One migration (saved bags, URLs, tests, Help), parser and formatter slices, cards re-cut, release target (4.4).

## 9. Questions for the owner to start

1. Is a roll a flat string only, or may the full form be structured (for example JSON in a saved set) with the string as its shorthand?
2. Should a die's override live inside its term (`d6[...]`) or be a separate clause of the roll that points at dice (`d6 ... with green`)?
3. Phone typing matters: which characters are painful on a mobile keyboard and should be avoided as primary syntax?
4. Do characters (traits, variables) belong in the roll string at all, or only as named things the string refers to?
5. How far should dice notation anticipate game scripts, or should the two languages share only names?
