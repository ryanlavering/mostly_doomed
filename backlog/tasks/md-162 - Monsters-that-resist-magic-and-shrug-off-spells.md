---
id: MD-162
title: 'Monsters that resist magic, are brave, or shrug off a spell'
status: Done
assignee: []
created_date: '2026-12-29T19:00:00Z'
labels:
  - monsters
  - rules
dependencies: []
priority: medium
ordinal: 162000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Family 3 of docs/design/monster-abilities.md: what helps a monster with its saves.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Magic Resistance (32 monsters): advantage on saves against spells of heroes, allies and the DM's own hand; not against a breath, a hit or a death burst.
- Advantage against single conditions, poison or being turned: cultists, knights, gladiators, drow, driders, duergar, ettins, hydras, deep gnomes, ghasts, liches. Those who do not frighten easily also hold better when their leader falls.
- Legendary Resistance (23 monsters): three failed saves are passed ones. Used against a condition always, against damage only when that spares it an eighth of its hit points or its life. The log says "fails the save, and shrugs it off"; how many are left is known on the DM's device only.
- Not done: a ghast helping the ghouls near it, a rakshasa untouched by lesser spells, a hydra losing heads. Second edition: nothing yet.

Tests: tests/table-wards.spec.mjs.
<!-- SECTION:NOTES:END -->
