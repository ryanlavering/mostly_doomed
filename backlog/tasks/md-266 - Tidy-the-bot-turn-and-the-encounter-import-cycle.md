---
id: MD-266
title: 'Tidy the bot turn and the encounter import cycle'
status: In Progress
assignee: []
created_date: '2026-12-31T00:00:00Z'
labels:
  - refactor
dependencies: []
priority: medium
ordinal: 266000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Structure only, no change in behaviour: turnSteps in src/table/botrun.js had grown to 211 dense lines, and encounter.js sat in an import cycle of nine modules.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
1. turnSteps walks through the steps; each kind of step is a function of its own in src/table/botsteps.js. What turns and ticks share is in src/table/botbits.js. botrun.js still exports everything it did.
2. The ring of nine is gone: whose turn it is and who is out are in src/table/turns.js, the BOONS table in src/table/boonlist.js (both leaves; encounter.js and boons.js still export them), and pd-game.js hands mayReact to reduceBoons. tests/import-cycles.spec.mjs keeps it so.
<!-- SECTION:NOTES:END -->
