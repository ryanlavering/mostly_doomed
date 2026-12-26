---
id: MD-98
title: 'Memory on phones and in very long games'
status: Done
assignee: []
created_date: '2026-12-26T08:00:00Z'
labels:
  - playtest
dependencies: []
ordinal: 98000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-25: "In general, we should check out memory usage esp. on mobile and make sure that we're being efficient and will remain so even with really long runs."
<!-- SECTION:DESCRIPTION:END -->

## Notes

<!-- SECTION:NOTES:BEGIN -->
Measure first: the long games (~/playtests/pd-348/soak/zz-long.spec.mjs) note heap after a collection, page nodes, listeners, ops kept and bytes stored at every scene. Then mend what grows. See MD-21 (log growth).

Found 2026-12-25 at b5face6d: a leak. Easy 71 and medium 74, 6 minutes at the fastest speed: heap 15 to 350 MB, page nodes 50 thousand to 7 million, listeners 3 thousand to 333 thousand. Stored data is level but for the characters (3 to 99 KB). The world map (200 places, 60 pictures), the op log (cut at 1200) and the snapshots (12) have their limits.

Tested: tests/table-memory.spec.mjs (82750 nodes left behind before, none now). Cause: the pointermove listener of the board (mappane.js) without its signal. Long games again after the fix (22eb5bfd, six games, up to 6 minutes at the fastest speed): heap 13 to 21 MB and level from the second minute on, page nodes 7 to 25 thousand. Stored data 0.24 to 0.47 MB; the characters' logs grow to 138 KB and have their limits.
<!-- SECTION:NOTES:END -->
