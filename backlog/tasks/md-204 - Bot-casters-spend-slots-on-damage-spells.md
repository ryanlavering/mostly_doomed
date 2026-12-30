---
id: MD-204
title: 'Bot casters spend slots on damage spells'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bots
dependencies: []
priority: medium
ordinal: 204000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Bot wizards, sorcerers and other casters of the 5e rules used cantrips and weapons only: their slots for damage spells were never spent.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
`heroHarm` (src/table/castplan.js) lists the damage spells of a sheet, `bestSpell`, the planner monsters use, picks one. A slot has a price in points of damage, so a cantrip or the weapon wins where it does nearly as well. No slot for a last foe at about a third of its hit points or less; clerics, druids and bards keep two slots for healing; no area over a friend. Spells that need concentration are left out.
With their levels bots learn Shatter (wizard, sorcerer, warlock, bard) and Fireball (wizard, sorcerer, warlock). Burning Hands and Thunderwave moved up the lists of wizards and druids, so they are ready at level 1.
Found by the test on real sheets: a spell that rolls to hit had no dice in the sheet's spell list.
Left: monsters were not made tougher for it; Thunderwave does not push; bots cast no spells that hinder (Sleep, Entangle, Faerie Fire).
Test: `tests/table-hero-harm.spec.mjs`.
<!-- SECTION:NOTES:END -->
