---
id: MD-109
title: 'Emoji on the tokens'
status: Done
assignee: []
created_date: '2026-12-26T18:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 109000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-26: "How far can we go with standard emoji for player and monster tokens? I'd like to see that, with an option to turn it off (how we do it now)."
<!-- SECTION:DESCRIPTION:END -->

## Notes

- All 318 built-in monsters have a fitting picture (`src/map/emoji.js`, by words in the name, so own monsters often match too). Not every one has its own: all grown dragons share one, so do hobgoblins, orcs and giants. A name with no match keeps its letters.
- Monsters: a pale disc in the red ring, their number top left. Characters: the closest face on their own colour (owner: "automatic emoji based on their closest match class/species/orientation/etc."): elves, dwarves, dragonborn, tieflings and orcs by species, the others by class (🧙 wizard, 🥷 rogue, 🧑‍🎤 bard ...); two alike in a party get different faces. With it initials top left, class badge as before. An uploaded picture still comes first; a druid in a form shows the beast.
- Menu > Tokens: emoji or letters. This device's choice, emoji at first. A phone that lacks a newer emoji shows letters for it.
- Not used: gender (the sheet has no such field, and a name does not tell) and alignment (it is not on the card the others see). A pick by hand could cover both.
- To look at: are they readable on a real phone, and are the initials on characters needed?

Test: `tests/map-emoji.spec.mjs`.

Owner, 2026-12-26: "Can the emoji overlap in front of the red ring?" Done: drawn after the ring and larger, but not so large that a small foe loses its red.

Owner, 2026-12-31 (1.0 review): new players see simple pictures first, as now; the initials on heroes stay.
