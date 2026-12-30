---
id: MD-213
title: Spiritual Weapon over a reload and with higher slots
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - rules
dependencies: []
priority: low
ordinal: 213000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Left over from MD-197: a page reload forgot the Spiritual Weapon a bot cleric had in the air (and it paid for another), and a higher slot added no dice.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The weapon is kept on the DM's device for its room (`md.table.blade.<room>`, src/table/foecast.js) and is only taken up again in the same fight. 1d8 more for every two slot levels above the second (SRD 5.1), told in the log with the slot.
Test: `tests/table-foemend.spec.mjs`.
<!-- SECTION:NOTES:END -->
