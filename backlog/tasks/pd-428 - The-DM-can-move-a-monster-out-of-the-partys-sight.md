---
id: PD-428
title: 'The DM can move a monster out of the party''s sight'
status: Review Complete
assignee: []
created_date: '2026-12-23T00:05:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 729000
---

## Description

Owner, 2026-12-22: "I can't move a monster out of line of sight of characters in the map." The way was searched on the players' map, where a dark square does not exist, so the DM was told "That square is still dark on the players' map."

- Tap the monster, tap a dark square, tap it again. The way is found on the DM's own map; closed doors and walls still stop it.
- In a fight the table sees it walk to the last lit square, then "Orc 1 is out of sight." It keeps its place in the order. If that walk provokes an opportunity attack, it stops at that square first.
- Where it stands is never sent to the players. It shows again when they see it.
- On autopilot its turn then ends, or it would walk straight back.

Known gap: when only the very step into the dark leaves somebody's reach, the DM's preview says so, but no opportunity attack is offered to the player.

Test: tests/table-lurk.spec.mjs.

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-lurk.
