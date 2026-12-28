---
id: MD-152
title: 'Rogues get their Sneak Attack at the table, in both rule sets'
status: Done
assignee: []
created_date: '2026-12-29T00:00:00Z'
labels:
  - rules
dependencies: []
priority: high
ordinal: 152000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Step 6c of docs/design/second-edition.md; while building it, it turned out that a 5e rogue had it only when it was switched on on the sheet before the roll, so a bot never did.

5e: once a turn, with advantage or a friend beside the foe, no disadvantage, finesse or ranged weapon; 1d6 for every two levels. Second edition: 1d6 on every hit against an off-guard foe with an agile, finesse or ranged weapon; flanking makes a foe off-guard for everybody, always (in 5e it stays a house rule). The log names it. Switched on on the sheet it is not added twice. With "I throw mine" the extra dice are rolled by the game. Tests: tests/table-sneak.spec.mjs.
<!-- SECTION:DESCRIPTION:END -->
