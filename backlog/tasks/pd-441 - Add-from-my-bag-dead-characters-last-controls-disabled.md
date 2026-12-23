---
id: PD-441
title: 'Add from my bag: dead characters last, controls disabled'
status: Review Complete
assignee: []
created_date: '2026-12-23T06:30:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 743000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-22: "Add from my bag should list dead characters last with a disabled controls."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

- Dead means dead at this table, or three failed death saves on the sheet. Both now carry the "(dead)" label in this list.
- Add, Play and the Sharing "offer" box are disabled. An offer that is already on can still be switched off. Characters offered by players follow the same rule.
- The number beside the heading counts only characters who can be added.
- "Bring back to life" in the Dying card also works for a character who has left the party, and names them (it said "?").
- Test: `tests/table-bag-list.spec.mjs`.

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-bag-list.
