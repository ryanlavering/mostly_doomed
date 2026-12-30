---
id: MD-217
title: Mages throw up a Shield
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - rules
dependencies: []
priority: medium
ordinal: 217000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Part of MD-147. A Mage, Lich, Gynosphinx or Couatl has the Shield spell and never used it.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
A hit that 5 more armour turns into a miss is met with a Shield: the monster's reaction and its lowest slot (three times a day for the Couatl). The +5 AC stands until its next turn begins, against everybody. Not against a natural 20 or a hit it would not stop, nor when stunned. The spell is told; the slots stay with the DM. Not against Magic Missile yet.
Divine Eminence was tried first and left out: no bot would use it (docs/design/monster-abilities.md).
Test: `tests/table-offturn.spec.mjs`.
<!-- SECTION:NOTES:END -->
