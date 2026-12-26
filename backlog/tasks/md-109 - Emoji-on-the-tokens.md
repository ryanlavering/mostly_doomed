---
id: MD-109
title: 'Emoji on the tokens'
status: Needs Review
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
- Monsters: a pale disc in the red ring, their number top left. Characters: a face by species on their own colour, initials top left, class badge as before. An uploaded picture still comes first; a druid in a form shows the beast.
- Menu > Tokens: emoji or letters. This device's choice, emoji at first. A phone that lacks a newer emoji shows letters for it.
- To look at: are they readable on a real phone, and are the initials on characters needed?

Test: `tests/map-emoji.spec.mjs`.
