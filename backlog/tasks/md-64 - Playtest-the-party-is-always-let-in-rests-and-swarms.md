---
id: MD-64
title: 'Playtest: the party always gets in; fewer long rests; swarms thin out'
status: Done
assignee: []
created_date: '2026-12-25T11:20:00Z'
updated_date: '2026-12-25T12:00:00Z'
labels:
  - bug
dependencies: []
ordinal: 64000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by letting Full auto play by itself. After a flight a scene stood still with nobody on the map: a square that was taken left its character out for good, and with nobody in no scene began. An empty Lay on Hands pool sent the party to bed after nearly every fight. A swarm at half its hit points still bit with all its dice.
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
tests/table-journey.spec.mjs: 'monsters left at the way in do not keep the party out'; tests/table-onward.spec.mjs: 'a short rest on the way…'; tests/table-monster-riders.spec.mjs: 'a swarm at half its hit points…'. What refused the squares in the playtest was not seen; the test forces it.
<!-- SECTION:NOTES:END -->
