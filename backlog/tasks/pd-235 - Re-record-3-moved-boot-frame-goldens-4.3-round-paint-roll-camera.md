---
id: PD-235
title: Re-record 3 moved boot-frame goldens (4.3 round paint / roll camera)
status: Done
assignee: []
created_date: '2026-12-05T04:23:00Z'
labels:
  - v4.3
dependencies: []
ordinal: 441000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Fresh boot seed 1, seed 9 shape=d20, seed 17 shape=set7 moved after round paint at radius .04 and the roll camera change. Docker baselines were never run for 4.3: run npm run test:docker, inspect the three frames, re-record in a separate commit. Owner deferred this at the 4.3 release (2026-12-04). Also the d6 pips frames (pip radius 21 -> 17, 2026-12-04). The 4.3 full run also moved: golden model "atlas: number and pip atlases hash the same" (pip radius), and the Play/Design/Bag/Games screen goldens at 390x740 and 1280x800.
<!-- SECTION:DESCRIPTION:END -->

<!-- verified 2026-12-17 (4.x close-out): done: goldens re-recorded and green in the full 4.5.1 run; Docker baselines are PD-20.2 (whenever) -->
