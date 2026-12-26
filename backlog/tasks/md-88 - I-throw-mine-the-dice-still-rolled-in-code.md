---
id: MD-88
title: 'I throw mine: the dice still rolled in code'
status: Done
assignee: []
created_date: '2026-12-26T06:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 88000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
With I throw mine (MD-16) these are still rolled by the game: area spell damage, lock picking, searching, and taps on the character sheet's rows. See docs/design/dice-mat.md.
<!-- SECTION:DESCRIPTION:END -->

## Built (2026-12-26)

Spell damage, healing spells, lock picking and rows on the sheet go on the mat; searching for secret doors stays with the game on purpose (docs/design/dice-mat.md, "Second round", which also lists what is still rolled in code). Tests: `tests/table-dicemat.spec.mjs`, `tests/table-locks.spec.mjs` ("MD-88").
