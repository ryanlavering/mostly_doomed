---
id: PD-432
title: 'Damage and healing pop over the token as a badge that drifts away'
status: Review Complete
assignee: []
created_date: '2026-12-23T01:10:00Z'
labels:
  - v5.1
dependencies: []
ordinal: 733000
---

## Description

Owner, 2026-12-22: "During combat, I want to see tokens take damage (-4) or heal (+2) with a typical gaming \"badge that appears briefly, then drifts up into smoke\" mechanic."

The DM's device compares each token's HP and tells the table the difference (g/pop), so every source shows: attacks, spells, potions, hand edits. Players see it on squares they can see, never the totals. No badge when that square is scrolled out of view. src/table/pops.js, tests/table-pops.spec.mjs.

2026-12-23, closed by automated review (owner: keep reviews for decisions and look and feel): table-pops; owner: "look good on map".
