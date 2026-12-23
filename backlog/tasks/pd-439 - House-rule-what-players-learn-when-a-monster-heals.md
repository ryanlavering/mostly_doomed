---
id: PD-439
title: 'House rule: what players learn when a monster heals'
status: Review Complete
assignee: []
created_date: '2026-12-23T06:10:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 741000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-22: "Players should not see how much zombie heals", then "The could get an anonymous plus sign heal to indicate some healing. This should be a modifiable house rule."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

- Map tools > Advanced table rules > "When a monster heals, players see": a plus sign, no number (default) | the number | nothing.
- With the plus sign, the event line says "Zombie 1 looks better". The number is not sent to the players' devices unless the rule is "the number".
- Damage to monsters is told with its number, as before. The rule is about monsters only: characters and allies show their healing.
- `HEALS` and `healRule()` in `src/table/allow.js`; `publicPop()` in `src/table/pops.js`; `changeHp()` in `src/table/hppane.js`. Test: `tests/table-pops.spec.mjs`.

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-pops.
