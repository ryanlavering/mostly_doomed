---
id: MD-163
title: Goblins slip away, orcs charge, sharks smell blood
status: Done
assignee: []
created_date: '2026-12-29T20:00:00Z'
labels:
  - monsters
  - rules
dependencies: []
priority: medium
ordinal: 163000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Family 4 of docs/design/monster-abilities.md: bonus actions and edges for the monsters the game plays.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Goblin (Nimble Escape): with two foes or more at its side it strikes, then slips away with the rest of its walk, and nobody gets a free attack. Badly hurt, it slips away and still runs at full speed.
- Orc (Aggressive): it runs up as a bonus action and still strikes. Spy (Cunning Action): both of these.
- Spy and assassin: Sneak Attack once a turn, by the rules a rogue has.
- Sahuagin, sharks and quippers (Blood Frenzy): advantage in melee against a hero or ally who misses hit points.
- Owls and flying snakes (Flyby): no opportunity attack when they fly off.
- Not done: Rampage, Reckless, hiding as a bonus action, an assassin's first turn, Evasion. Second edition: nothing yet.

Tests: tests/table-knacks.spec.mjs.
<!-- SECTION:NOTES:END -->
