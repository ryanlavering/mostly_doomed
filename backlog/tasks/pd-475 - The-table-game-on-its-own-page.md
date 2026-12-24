---
id: PD-475
title: 'The table game on its own page (play.html), without the 3D code'
status: Needs Review
assignee: []
created_date: '2026-12-23T23:30:00Z'
labels:
  - v5.1
dependencies: []
parent_task_id: PD-474
priority: high
ordinal: 777000
---

## Description

Step 1 of PD-474. Design: `docs/design/own-game-split.md`. Pretty Dice keeps its Table button.

## Acceptance Criteria

- [ ] A solo adventure can be played from start to end on play.html at 390 px, reload included
- [ ] three.js, cannon-es and src/main.js are never requested by play.html
- [ ] play.html provides every member in HOST_MEMBERS
- [ ] A phone on play.html and one in Pretty Dice play at the same table
- [ ] A character changed on one page shows on the other; designs and sets survive a session on play.html
- [ ] Code shared by both pages is moved out of src/main.js, not copied; existing tests pass unchanged
- [ ] The published preview serves play.html with the same saved bag as index.html
