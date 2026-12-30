---
id: MD-224
title: 'Whoever reads stays where they are until the words are gone'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 224000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "With dialog boxes, I'm still seeing players moved away before the dialog shows. The player that initiated the dialog must stay in place until the triggered dialog disappears. Other players may move if we're allowing parallel movement."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Two causes: between the look and the plaque a bot's next move could already be let go, and a plaque with only a description held nobody, its reader included. Now one stays from the look until the words (and the coin) are gone; the others may walk, and the party does not leave the place meanwhile. In a fight the turn of the one who reads waits.
Tests: `tests/table-moments.spec.mjs`, `tests/room-features.spec.mjs` (the first fails without the change; the second watches a real party look about).
<!-- SECTION:NOTES:END -->
