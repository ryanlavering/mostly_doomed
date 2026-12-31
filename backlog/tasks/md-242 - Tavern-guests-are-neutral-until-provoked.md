---
id: MD-242
title: 'Tavern guests are neutral until provoked'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - map
dependencies: []
priority: high
ordinal: 242000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: "In a tavern, my party met a band of nobles and others. It turned into a brawl immediately. Let us let most tavern scenes be populated with monsters that are neutral until provoked (some more prickly than others). These neutrals get no red outline or health bar until initiative. Players may talk to them ... if they dare. Some do not want you close. This is where player alignment can be a great mechanic."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Guests are people of the place (features with `who` and `kind`) until somebody provokes them; then the whole crew stands up as monsters. See docs/design/room-features.md, "Guests who may turn nasty". Two buttons on a phone: Talk, Start a fight. House rule "Rough company in taverns". Bots talk to one guest of each kind at most, more likely the better their alignments fit, and leave alone whoever has warned somebody. They sit still; they do not wander.
Fixed on the way: a low-level party could find a room empty when every creature it had not met lately was too strong for it (map/scene.js); "The DM opens a chest, and it bites" named the DM instead of the hero.
Tests: tests/table-patrons.spec.mjs, tests/table-chests.spec.mjs.
<!-- SECTION:NOTES:END -->
