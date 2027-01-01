---
id: MD-268
title: 'Story depth tells milestones only'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - story
dependencies: []
priority: high
ordinal: 268000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-31: the Story view holds too many status lines (down and dying, awake); only major milestones like levels or full death belong there.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/table/account.js (fateOf, milestone). Story: places, story finds, levels, deaths, being left behind, returns to life, new heroes, campaign choices. Votes moved to Scenes, down/dying/awake to Turns. Lines taken back no longer show at Scenes. Tests: tests/chronicle.spec.mjs.
<!-- SECTION:NOTES:END -->
