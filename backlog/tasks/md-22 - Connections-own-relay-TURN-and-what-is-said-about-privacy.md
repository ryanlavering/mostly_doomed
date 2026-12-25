---
id: MD-22
title: 'Connections: own relay, TURN and what is said about privacy'
status: To Do
assignee: []
created_date: '2026-12-24T07:00:00Z'
updated_date: '2026-12-25T14:16:00Z'
labels:
  - network
dependencies: []
ordinal: 22000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Was PD-268.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Done (with MD-23, 2026-12-25): the wording. 'Your devices talk to each other directly' with 'What others can see' in New game, With friends, and in Join (src/table/connsay.js), checked against the vendored Trystero; tests/first-table.spec.mjs keeps the named address servers and 'no TURN' true. Left: an own meeting point and a TURN server (need the owner's server); then the words change. Also noted: a Just me table is opened with table.start, so it still contacts the public meeting points, and the page loads a font from Google (src/game/boot.js).
<!-- SECTION:NOTES:END -->
