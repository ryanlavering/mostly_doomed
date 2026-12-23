---
id: PD-429
title: 'Hit points show as a bar behind each row of the fight list'
status: Review Complete
assignee: []
created_date: '2026-12-23T00:20:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 730000
---

## Description

Owner, 2026-12-22, with a screenshot of the Round list on a desktop: "HP during a round needs to have more clear graph, maybe even whole background of character line."

Proposal:
- The row's whole background is the bar: filled from the left to current / maximum, the rest darker. Green above half, amber at half or less, red at a quarter or less; at 0 empty. The number stays on its button, so colour is never the only sign.
- The one whose turn it is now has a yellow tint (`.prow.act`, tablepane.js CSS); with the bar behind, use an accent edge on the left and a bold name instead.
- Players see a bar only where they see the number today (`hpOf` returns null for a monster on their phone): no new leak.
- Where: rows in src/table/encpane.js:188 (`$('div', { class: 'prow fight' ...`), numbers from `hpOf` in src/table/hppane.js:12.
- Seen in the same screenshot: the "Monster autopilot" tick box stands alone on a line above its text (encpane.js:198, a label.row that wraps); keep them on one line.

Tests: a pure one for fraction to width and colour; UI: the DM's row for a hurt monster has the bar, the player's has none.

### 2026-12-22: done
Each row of the round list is filled to current/max HP: green above half, amber at half or less, red at a quarter or less. The active row has a yellow edge and a bold name. No bar where the person may not see the numbers. Autopilot tick box and text stay together. Tests: tests/table-hp.spec.mjs.

Owner, 2026-12-23 (review page): the new table panel: "Good", and the small Pause icon is fine.
