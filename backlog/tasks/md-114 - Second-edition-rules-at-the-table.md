---
id: MD-114
title: 'Second-edition rules at the table (Pathfinder, step 1)'
status: Done
assignee: []
created_date: '2026-12-26T21:00:00Z'
labels:
  - feature
dependencies:
  - MD-76
ordinal: 114000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "I'd like to try pathfinder rules if we can." Second edition (the Remaster), whose rules text is under the ORC License.
<!-- SECTION:DESCRIPTION:END -->

## Built (2026-12-26)

- `src/rulesets/pf2/`: `check` (four degrees, a critical doubles all damage), `turn` (three actions, 0/-5/-10 on further Strikes, agile 0/-4/-8), `down` (recovery checks, dying 1 to 4), `conditions` (names, no values), `distance` (every second diagonal 10 ft).
- The table now asks the rules, where it assumed 5e: what a Strike after others loses, whether another action is another Strike, whether a critical comes from the margin, whether help is a second die or a number, the words of the roll at 0 HP.
- Bots play it: two Strides and a Strike, a Stride and two Strikes, or three Strikes.
- The recorded 5e fights are unchanged.

Not to be seen in the game yet: no screen can start such a table. The next steps are in `docs/design/second-edition.md`.

Test: `tests/pf2-rules.spec.mjs`.
