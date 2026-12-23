---
id: PD-468
title: Roll all again shows the new scene in the drop-downs
status: Review Complete
assignee: []
created_date: '2026-12-23T17:30:00Z'
labels:
  - v5.1
dependencies: []
priority: high
ordinal: 770000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-23: "Roll all again on scene doesn't change drop downs."

The scene was rolled again and the words below changed, but the redraw put the old choice back in each drop-down. The dice button on a single row had the same fault. Fixed in the shared panel code (lib/game_table/src/ui.js): a control keeps what the person chose or typed only while the game's own value for it is unchanged.

Check: Roll the scene, then Roll all again, then one row's dice button. The drop-downs and the words agree each time.

Test: tests/scene-roll.spec.mjs.
<!-- SECTION:DESCRIPTION:END -->

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): scene-roll.
