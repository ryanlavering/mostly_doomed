---
id: MD-198
title: 'Ranged attacks fly across the map'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 198000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: simple animations for ranged weapons, with distinct looks for the kinds of ranged weapon (bow, crossbow, thrown knife, attack spell, confusion spell and so on), about 4 to 6 looks.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Six looks in src/map/shots.js: arrow (bows, spears, javelins, spikes), bolt (crossbows, blowguns), a spinning blade (thrown knives, axes, hammers, Spiritual Weapon), stone (rocks, slings, spit), ray (attack spells, coloured by damage type) and hex (spells that bind or cloud the mind). A small ring flashes where it lands; a miss flies wide; the damage badge waits for the hit.
`g/strike` and `g/tpl` carry only a known look and tint. A spell from a monster nobody sees sends nothing. With reduced motion nothing flies.
Tests: `tests/table-shots.spec.mjs`. Look and feel is for the owner to judge in play.
<!-- SECTION:NOTES:END -->
