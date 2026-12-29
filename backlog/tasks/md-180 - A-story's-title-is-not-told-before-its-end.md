---
id: MD-180
title: "A story's title is not told before its end"
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - story
dependencies: []
priority: high
ordinal: 180000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-29: "'Someone sold the moon': Story title shouldn't show or should be much less spoiling of the story."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The log says "Part 1 of 3 of a story is in the journal" and the journal's heading is "A story" until the story has ended; then the title comes with the end. It is not sent to the players' devices before that either. A story that was dropped never tells its title. Games already going: the title in their record is not shown. The DM's fold "What is still to come (only you)" still names it.
Tests: `tests/stories.spec.mjs` (MD-180, and the whole story).
<!-- SECTION:NOTES:END -->
