---
id: PD-443
title: 'Skull and class icons in front of character names'
status: Review Complete
assignee: []
created_date: '2026-12-23T06:45:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 745000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-22: "Put a little skull icon in front of dead characters, and (if we can) a class-associated icon in front of the others. Emoji are okay to use."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

- Shown in The party, Add from my bag (with offers and Sharing) and the fight list. A class of the group's own making has no icon until the character dies.
- Not shown in event lines, the Now strip, or Bag > Characters outside the table.
- `src/table/classicon.js`. Test: `tests/table-dead-label.spec.mjs`.

Owner, 2026-12-23 (review page): bars and badges on the tokens: "Good".
