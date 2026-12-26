---
id: MD-86
title: 'Multiattack and Extra Attack: more than one attack a turn'
status: To Do
assignee: []
created_date: '2026-12-26T06:00:00Z'
labels:
  - rules
dependencies: []
ordinal: 86000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A beast (Wild Shape included) and a monster made on the device attack once a turn, also when their stat block says Multiattack.
<!-- SECTION:DESCRIPTION:END -->

## Notes

It was every monster, and characters too: nobody had Multiattack or Extra Attack.

- Data: `multi` in the pack for 132 monsters, read from the SRD 5.1 text (`scripts/packs/add-multiattack.py`): ways to combine attacks by name.
- Rule: `blows` and `extraAttacks` in `src/rulesets/5e/turn.js`. Not for spells; a crossbow shoots once an action.
- Table: `g/eact` with `more`, then `next`; bots go on by themselves (step `more` in botrun.js), to the next foe when the first falls, with what is left of their walk. A person gets "Attack again".
- Wild Shape forms and monsters of one's own have it too ("Attacks a turn" on the form).
- Also: the Water Elemental's Slam stood with the Fire Elemental.
- Not exact: the grick's beak comes without a hit first; a violet fungus always strikes twice (1d4 in the book); the tyrannosaurus, the roper and the use of breath instead of a bite are left out.

Test: `tests/table-multi.spec.mjs`.
