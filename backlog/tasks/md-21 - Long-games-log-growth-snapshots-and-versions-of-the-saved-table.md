---
id: MD-21
title: 'Long games: log growth, snapshots and versions of the saved table'
status: Needs Review
assignee: []
created_date: '2026-12-24T07:00:00Z'
updated_date: '2026-12-25T12:41:00Z'
labels:
  - network
dependencies: []
ordinal: 21000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Was PD-267.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Built as docs/design/long-games.md now says. Only new ops are folded; the host cuts the log at 1200 ops (keeps 400); protocol 2; saved table v2; full device makes room, then says so once; fight lines on a character bounded to 200.
Ten-minute soak (Full auto, 4 bots, seed 33): at most 535 KB in localStorage, fold 0.1-0.5 ms per op throughout. Before: 417 KB after 4 min and growing, fold 10 ms rising to 135 ms.
Tests: tests/table-long.spec.mjs (library scenarios in lib/game_table/test/cut.test.mjs, real game through JSON and frozen, two phones over cuts, full device), tests/table-net.spec.mjs, lib/game_table/test/reducer.test.mjs.
Seen in the soak, not changed: a fight can run for 90+ rounds against hidden foes that never notice the party.
<!-- SECTION:NOTES:END -->
