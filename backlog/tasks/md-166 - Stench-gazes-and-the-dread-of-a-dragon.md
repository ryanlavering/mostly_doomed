---
id: MD-166
title: Stench, gazes and the dread of a dragon
status: Done
assignee: []
created_date: '2026-12-29T23:00:00Z'
labels:
  - monsters
  - rules
dependencies: []
priority: medium
ordinal: 166000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Fifth family of docs/design/monster-abilities.md: what a creature does to those who come near it, without an action.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- `auras` in src/rulesets/5e/threat.js: Ghast and Hezrou (Stench), Sea Hag (Horrific Appearance), Pit Fiend (Fear Aura), Basilisk and Medusa (Petrifying Gaze), and Frightful Presence of the adult and ancient dragons and the Tarrasque.
- src/table/aura.js lays the save as the hero's turn begins (a dragon's as its own turn begins). It resolves itself like the save against a bite. Who has withstood one is spared for the rest of the fight, where the book says so.
- Conditions can now last until the start of the next turn, and turn into a worse one with the second failed save (restrained, then petrified).
- Only creatures the players can see ask for a save. Stone lasts as long as the fight, as every condition of the table does.
- Left out: averting one's eyes, a medusa's mirror, the mask of the Chain Devil, the gibbering of the mouther, the balor's Fire Aura, other monsters caught in a stench, disadvantage on later saves while the hag is in sight.

Tests: tests/table-auras.spec.mjs.
<!-- SECTION:NOTES:END -->
