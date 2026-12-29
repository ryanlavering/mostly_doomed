---
id: MD-156
title: 'The party walked to and fro between two rooms for ever, and did not follow an order to leave'
status: Done
assignee: []
created_date: '2026-12-29T01:30:00Z'
labels:
  - bug
  - travel
dependencies: []
priority: high
ordinal: 156000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-28: "I had control of one player after an encounter and I tried to go to exit from room and added orders but no one followed. Then I handled survivors question. Bots started moving and got into an infinite "party moves on" to "same scene we just left" infinite loop."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Three causes:

- An order to leave waited, without a word, for the XP of the last fight; with a hero in hand the XP waits for a tap. Now the order gives the XP and they go (after 4 seconds also when a foe's XP is not known).
- The walk of the hero in hand stood first in the queue, waiting for "Next move", and held up everybody behind it. A party told to leave walks out together.
- With every way they know walked, or not to be reached, the party took any way out, came to a room it knew, and there the same again. Now it sets out for somewhere else ("on a long road"): a new place that no way leads to. The same when they have come back to one place twice with no new place and no fight between. Ways the player names are always taken.

Tests: tests/table-journey.spec.mjs and tests/table-orders.spec.mjs (MD-156).
<!-- SECTION:NOTES:END -->
