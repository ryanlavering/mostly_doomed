---
id: MD-19
title: 'Several players on one device, each with their own character'
status: Done
assignee: []
created_date: '2026-12-24T07:00:00Z'
labels:
  - network
dependencies: []
ordinal: 19000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Was PD-343.
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
Built on branch md-19 as docs/design/one-phone-two-players.md says.
Tests: tests/table-owners.spec.mjs (ownership, the reducers on `also:` entries, no comparison by hand), tests/table-phone.spec.mjs (a DM and a phone with two characters: add, remove, undo, tile switch, the cover against the accessibility tree and keyboard, reload, turns, a save, a vote, leave and come back, 390 and 320 px).
Look and wording of the cover and of "Bryn's view" are on the review list (MD-17). An undo by a further character is restored by its own phone (tests/table-snapshot.spec.mjs).
<!-- SECTION:NOTES:END -->
