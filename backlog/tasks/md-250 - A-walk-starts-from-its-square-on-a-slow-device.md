---
id: MD-250
title: 'A walk starts from its square on a slow device'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bug
dependencies: []
priority: high
ordinal: 250000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31 (1.0 review): Walking improved but could be better. Start of player movement animation still jumps on slow devices.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
A walk was timed from the moment the move was known; the device then worked on the screen, and the first picture had the token far along. src/map/motion.js heldClock: what is seen has its own clock, which goes on by 34 ms at most for the first picture and 100 ms for each later one, and may fall behind by 0.9 s per walk at most (less at the quick speeds). Badges, sounds and speech wait by the same clock (after). Measured with the browser slowed 8 times, over 55 s: largest step of a walk 0.84 of a square before, 0.20 after. Tests: tests/walk.spec.mjs (MD-250, two).
<!-- SECTION:NOTES:END -->
