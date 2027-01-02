---
id: MD-258
title: 'A lent character brings its progress home'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - feature
dependencies: []
priority: high
ordinal: 258000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: that character's progress during a guest game to optionally come back to the lending player's bag once the lended character finishes playing on another table. Some mechanism for diffing the stats from when they joined the table to when they left, so we can apply that diff. Consider collisions if the character was lent to two tables at once.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Proposal, not built. (1) On joining, the table plays a copy; the lender's device keeps the sheet as it was (the base), under a loan id for that table. (2) On leaving, the copy is compared with the base: XP and coins as amounts gained or lost; items as added, used up, gone; levels and choices as steps; notes and log lines added. HP, slots and conditions are not brought home unless asked: a rest is assumed. (3) A card shows the list, all ticked, each can be left out; Bring home, or Leave it there. (4) It is applied to the character as it is now, not to the base, so two loans add up: amounts are summed, items added (one used up at both tables is taken away once, and said so), XP summed and the level worked out from it once. What cannot be summed is asked: two different choices for the same level, an item changed in two ways, death at one of the tables (never by itself: asked, with keep alive as the default). (5) Each loan id is applied once. (6) The device was away when the game ended: the table keeps the result and hands it over at the next visit, or as a file. To check first: how much a guest's own character already changes in its own bag while it plays (guestpane.js), since that would then have to stop.

Checked 2027-01-01 (read in guestpane.js, not played): a guest's own character plays straight from its own bag, so what happens at the table already comes home, with no choice. Only a hero borrowed from the table visits as a copy. Still to build: the copy, the list of changes, two tables at once. Owner, 2027-01-01: yes. Design with 33 scenarios: docs/design/lent-characters.md. It replaces the proposal above where they differ. Owner, 2027-01-01: own games keep playing from the bag; who dies there brings nothing home ("Death is a dream, its reward just as ephemeral"); a hero can be left with the party. Step 1 done: src/stays.js, tests/stays.spec.mjs. Step 2 done: a guest's own hero plays as a copy at a table that runs itself (src/staying.js), the card and the dream on the start screen (src/game/homecoming.js), tests/lent.spec.mjs. Two stays add up already. Still to do: the mark on a hero in Characters, leaving a hero with the party, the file.
<!-- SECTION:NOTES:END -->

Step 5 (2027-01-01): a hero left with a party goes home as a file. Test: tests/lent.spec.mjs.
