---
id: MD-228
title: 'A game starts in a safe place with the first clue of a story'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - world
dependencies: []
priority: high
ordinal: 228000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "Starting the story: I would be nice if the party started out in a "safe" map like a tavern or a street market with no monsters. They should get one story clue in the first map (if they find it) to give them some type of "impetus" for setting out."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
A new game starts in a tavern or on a street market where nobody wants a fight, from "Get doomed already!" and from "Roll all" in a new game. Another place or trouble picked by hand stays as picked. The first clue of the story lies there; when nobody finds it, it is in the next place.
House rule "Taverns and markets, where nobody wants a fight": with "only when I pick one", "Roll all" rolls any place to begin with. "Get doomed already!" always offers a safe place.
Tests: `tests/doom.spec.mjs`.
<!-- SECTION:NOTES:END -->
