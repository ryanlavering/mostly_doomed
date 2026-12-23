---
id: PD-470
title: An open drop-down stays open while bots move
status: Needs Review
assignee: []
created_date: '2026-12-23T17:30:00Z'
labels:
  - v5.1
dependencies: []
priority: high
ordinal: 772000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-23: "Dropdown like bot speed reset when bots move. Controls should not be affected by movements if possible."

Every bot step rebuilds the panel, and the rebuild replaced the drop-down being used, which shut its list. Fixed in the shared panel code (lib/game_table/src/ui.js) for every drop-down: while its list is open the panel waits to redraw, until a choice, a press or key elsewhere, or 15 seconds. The game itself goes on. A drop-down also keeps the keyboard focus through a redraw.

Check: open Bot speed while bots are moving, wait a few moves, then choose. The list stays open and the choice sticks.

Test: tests/scene-roll.spec.mjs.
<!-- SECTION:DESCRIPTION:END -->
