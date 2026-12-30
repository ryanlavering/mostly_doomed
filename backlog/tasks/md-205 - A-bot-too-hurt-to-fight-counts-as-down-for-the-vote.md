---
id: MD-205
title: 'A bot too hurt to fight counts as down for the vote'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bots
dependencies: []
priority: high
ordinal: 205000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: bots who run from a fight because they are injured, and cannot be healed, leave their companions to die. They should count as "down" for taking the fight or flee vote, and if the vote is to fight they should go back in.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
"Spent": at a quarter of its hit points or less, with no healing left in the party that could reach it: no spell slot of a healer on their feet, no potion, no Second Wind, Lay on Hands or the like (`spentNow`, src/table/botrun.js). The bot says so as its turn comes (`g/spent`, src/table/flight.js); if that makes half the party, the vote opens before it moves.
It still votes, and is still carried along on the run like anybody on their feet. After a vote to stand, with no way out known, or under the order to stand, a spent bot no longer holds back. Where the house rule asks nobody, it goes back in once half are out. With less than half out it holds back as before. Healed above a quarter, it counts as up again.
A hero played by a person is never counted as spent.
Test: `tests/table-flight.spec.mjs`.
<!-- SECTION:NOTES:END -->
