---
id: MD-194
title: 'Bots pull a friend out of a gelatinous cube'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bots
dependencies: []
priority: medium
ordinal: 194000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
People could pull somebody out of a cube (MD-187); bots left them in there.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
A bot hero who can get next to the cube this turn pulls out a friend who is down or at three quarters of their hit points or less, the ones who are down first: a Strength check for the action, and the acid burns the helper whether it works or not. Not when the helper is badly hurt, or has no more hit points than the acid does on average. `stuckFriends` in src/table/gullet.js, the step `pull` in src/table/bots.js and botrun.js. Test: `tests/table-swallow.spec.mjs`.
<!-- SECTION:NOTES:END -->
