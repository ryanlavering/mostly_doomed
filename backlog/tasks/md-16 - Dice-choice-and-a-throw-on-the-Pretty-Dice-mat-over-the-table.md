---
id: MD-16
title: Dice choice, and a throw on the Pretty Dice mat over the table
status: Done
assignee: []
created_date: '2026-12-24T07:00:00Z'
updated_date: '2026-12-25T18:17:00Z'
labels:
  - dice
dependencies: []
ordinal: 16000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Was PD-477.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built to docs/design/dice-mat.md. Menu > Dice: Rolled for you (default) or I throw mine. A person's own attack, damage, save, check, death save and concentration save open the Pretty Dice mat (index.html?throw=1, Pretty Dice branch throw-page, PD-479) over the lower half; only the faces come back and go into the existing roll. Rolled for you runs as before and loads nothing.

The game uses the newest Pretty Dice release when it has the throw page, else its main build (/pretty_dice/main/), where the page is live since 2026-12-25.

Still rolled in code: taps on the character sheet's rows; area spell damage; extra damage and rider dice (Bless, inspiration, smite-like extras, monster extras); lock picking and searching (the DM's device rolls); the Examine answer to a captive question; initiative; every bot and monster. Full auto (the default Just me) throws nothing; the Dice sheet says so and offers Ask me at big moments. Not built: Everyone on the mat, the Try a throw card.

Tests: tests/table-dicemat.spec.mjs (stand-in mat in tests/helpers/standmat, plus one test against the real page from ../pretty_dice-throw, skipped when that is not there, so skipped on GitHub). Not covered by a test: pause or the page put away mid-throw.

Full fast suite on md-16 before commit: 1319 passed, 1 failed (module boundary; fixed by moving owndice.js into src/table, then boundary, rule-sets and dicemat specs rerun: 22 passed).

Owner, 2026-12-31 (1.0 review): throwing is good, the time to read is right, and the dice still rolled in code are fine for 1.0.
<!-- SECTION:NOTES:END -->
