# Traits model (PD-142.14.52): design note

Status: proposal, owner reads confirmed 2026-12-11; two questions open (end of this note). Nothing is built.

## Today
- `src/traits.js` `TRAITS` is a fixed table (halfling-lucky, feral-instinct, alert, jack-of-all-trades). Each has `tags` (which rolls it touches), an optional `rule` (a dice rewrite such as `d20 -> d20r1`) or `bonus`, a `summary` and a `note`.
- A character holds trait ids in `c.traits` (max `LIMITS.traits` = 20). The Edit form shows every trait as a toggle chip (`src/charui.js` Traits row), whether or not it applies to the character.
- `resolveRoll` applies a trait only when its tags match the roll, so a trait is always "on" once chosen.
- Advantage and disadvantage exist only as roll notation (`d20 adv`), not as sheet state.

## Owner's model (artifact thread b6ad8282)
1. **Advantage and disadvantage are universal, permanent traits for every character**, always on the sheet as toggles (not something you add in Edit).
2. **Character traits** (Halfling Lucky, Rage, Feral Instinct...) are **chosen in Edit from a list**, each removable with an x.
3. The list is **filtered by applicability** (species, class, level) when the standard rules are on; with "Standard rules" off, the whole list is offered.
4. **Rage-like traits are also toggled by situation** (on while raging, off after). Confirmed.

## Proposed shape
- `c.traits`: the chosen trait ids (unchanged format, so no migration).
- `c.active`: set of ids currently switched on among toggleable traits, plus the universal `adv` and `dis`. Persisted with the character, but cleared at the end of a roll for `adv`/`dis` (see question 1).
- `TRAITS[id].toggle: true` marks a situational trait (Rage). Always-on traits (Lucky, Alert) have no toggle.
- `TRAITS[id].requires`: `{ species?, class?, level? }` for the applicability filter.
- Sheet: a small "Situation" strip above the rolls with Adv, Dis (mutually exclusive: both on cancels to a straight roll, as in 5e) and one chip per toggleable trait the character has.
- `resolveRoll(roll, character, tags)` reads `c.active`: `adv` and `dis` rewrite a lone d20 to `d20adv` / `d20dis` (existing rule), toggled traits apply only when active. The log note names every trait applied, as today.
- Edit: the chip row becomes a list of chosen traits with x, plus an "Add trait" picker showing applicable ones.

## Tests when built
Pure: requires-filter, adv + dis cancel, toggle off means no effect. UI: toggle survives reload, picker filter changes with Standard rules.

## Open questions (on the board)
1. Does Adv/Dis clear after one roll? Lean **yes** (matches how it is used at the table; a sticky toggle is easy to forget). A pin option could be added later.
2. Does Rage share the permanent list with a toggle, or sit apart? Lean **same list**, toggle shown only for traits flagged `toggle`.
