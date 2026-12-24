---
id: MD-38
title: 'A fallen foe leaves the map at once'
status: In Progress
assignee: []
created_date: '2026-12-24T11:30:00Z'
labels:
  - table
dependencies: []
ordinal: 38000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner, 2026-12-23: "Sometimes downed enemies don't disappear right away."

Only the last foe of a fight lost its token when it fell; the others stayed on the map, and in the way, until the fight was over. Now each one goes when it falls and only the mark of its body stays (src/table/encounter.js, g/down). Test: table-encounter.spec.mjs.
<!-- SECTION:DESCRIPTION:END -->
