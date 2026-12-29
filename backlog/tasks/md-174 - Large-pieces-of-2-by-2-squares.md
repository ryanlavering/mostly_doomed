---
id: MD-174
title: 'Large pieces of 2 by 2 squares: fountains, statues, trees'
status: To Do
assignee: []
created_date: '2026-12-29T00:00:00Z'
labels:
  - map
dependencies: []
priority: medium
ordinal: 174000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "We can consider adding some 2x2 larger tiles like fountains, statues, etc."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
- Shown to the owner as a mock-up, waiting for a yes. Art: Dungeon Crawl (CC0), 32 dots, so 16 to a square like Tiny Dungeon: fountains, statues, broken columns, sarcophagi, trees.
- To solve: the map keeps one kind for each square, so where a piece stands must be kept with the map (generator, saved maps, turned maps) and sent to players only once all its squares are seen; until then ordinary cover. The part in front of a token as in `liftCover`.
- Suggested rules: fountains and sarcophagi half cover, statues and trees three quarters; one or two to a map, never in a way out.
<!-- SECTION:NOTES:END -->
