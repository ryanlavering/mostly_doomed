---
id: MD-248
title: 'What a hero puts on lost its first number in the log'
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - bug
dependencies: []
priority: high
ordinal: 248000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found in long unattended games: "Merrick puts on +2 Shield ( to 18)." The log strips "AC 16" from every line so that a monster's armor class never gets out, and a hero's own went with it.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The line now says "(armor class 16 to 18)". Monsters' AC is still stripped. Tests: tests/table-gear.spec.mjs.
<!-- SECTION:NOTES:END -->
