---
id: PD-252
title: >-
  Follow-up: analyse and debug dice that fail to settle (physics); leaning on a
  side is acceptable
status: To Do
assignee: []
created_date: '2026-12-08T06:20:00Z'
labels:
  - physics
  - v4.4
  - whenever
dependencies: []
priority: high
ordinal: 458000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner (2026-12-08): wants further analysis and debugging of leaning/held dice after engine e7. Acceptance rule: a die resting leaning against the wall or another die is fine (it is flagged and can be re-rolled); a die that FAILS TO SETTLE in the physics (still moving or held unstable until the cap, long tails, hops, or an unflagged cocked/propped die that is scored) is not. State after e7 (single dice, 100 rolls each): leans d8 3, d10 5, d12 6, d14 5, d16 7, d20 3; mean settle ~3-4 s, max 5.6 s; seeded physics.spec cases still lean (d14 roll 2, d16 roll 0; physics.spec now allows 1 flagged lean per single die). Owner playtest: 20d12 rolls sometimes score a die ~5 degrees cocked that settles afterwards, or one propped on another die. Ideas not yet tried: fast-forward the long tail below an energy threshold, a real scoring gate that waits for all dice to be at rest and checks every die against isLean after the last wake-up, measuring in the harness with correct lean flags (the sim harness lean flags were empty in my 20d12 check, so that measurement was invalid). See docs and checkpoints 20261207-1533-wall-realtop-fix.md for the mechanism findings and dead ends.
<!-- SECTION:DESCRIPTION:END -->
