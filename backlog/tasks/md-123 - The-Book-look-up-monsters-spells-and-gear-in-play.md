---
id: MD-123
title: 'The Book: look up monsters, spells and gear in play'
status: Done
assignee: []
created_date: '2026-12-27T02:30:00Z'
labels:
  - ui
dependencies: []
ordinal: 123000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "We also need 'monster manuals' and other lookup tools for the DM and players. I should be able to click a zombie and be able to read their stat block and descriptive text in-game."
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
Tap a monster, then "Read" (also on your own turn); "The Book" in the menu and on the start screen; "Stat block" on the DM's card of a foe. Seven kinds: monsters, spells, conditions, weapons, armour, gear, magic items; one search over all. `src/game/book.js`, `src/lore.js` (the game's own words, one entry a creature or family), `src/monster-text.js` (traits, actions and the rest from the SRD 5.1, by `scripts/packs/srd51-monster-text.py`; loaded when the first monster is opened).

Players at somebody else's table read the description and no numbers; house rule "What players read about a monster": a description, the whole stat block, or nothing. Tests: tests/book.spec.mjs.

The game does not act on every trait it shows (Undead Fortitude, for one); the page says so.
<!-- SECTION:NOTES:END -->
