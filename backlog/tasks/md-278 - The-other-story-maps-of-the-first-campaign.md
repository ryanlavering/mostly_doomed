---
id: MD-278
title: 'The other story maps of the first campaign'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - story
dependencies: []
priority: high
ordinal: 278000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Four more story maps, and the steps they need: answers that wait for a fact, paying, a silent mark, an end, fights by party size and level, a campaign that begins on its own map.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Done 2027-01-01. Tests: tests/story-maps.spec.mjs (MD-278), with a made-up bank. All five maps of the campaign that ships were played through once by four bots at the level they open at, 43 to 56 s each at the fastest pace, without an error; every combination of answers and facts was walked through by logic alone (none stuck, each of the ends can be reached). Not yet: the whole campaign in one game, from the first place to the end.
<!-- SECTION:NOTES:END -->
