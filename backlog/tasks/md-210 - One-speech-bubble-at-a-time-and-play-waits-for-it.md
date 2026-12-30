---
id: MD-210
title: One speech bubble at a time, and play waits for it
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - ui
dependencies: []
priority: high
ordinal: 210000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-30: "Speech bubbles overlap one another all at once. It would be better if each bubble paused further action for a timeout or click-to-dismiss."
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/table/moments.js keeps the bubbles in a line (six at most) and shows one at a time. While one is up, or on its way, `talking()` is true, and `waits()` in decide.js, the one gate every automatic step asks, holds bots, monsters and moving on. The bubble goes after the time it takes to read it (2.6 s and 55 ms a letter; three dots 1.8 s), or at a tap on it. A trader's word for a new deal takes the place of the last one. Where the map is not to be seen, nothing is shown and nothing waits.
Test: `tests/table-moments.spec.mjs`.
<!-- SECTION:NOTES:END -->
