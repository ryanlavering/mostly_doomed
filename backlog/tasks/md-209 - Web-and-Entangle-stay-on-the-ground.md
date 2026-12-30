---
id: MD-209
title: Web and Entangle stay on the ground
status: Done
assignee: []
created_date: '2026-12-30T00:00:00Z'
labels:
  - rules
dependencies: []
priority: medium
ordinal: 209000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Left over from MD-206 and MD-207: the squares of Web and Entangle are difficult ground for as long as the caster concentrates, and Web catches whoever walks into it or begins a turn there (SRD 5.1).
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
src/table/mire.js. The area is part of the public map (`g.map.mire`), so everything that prices a step knows of it. Webs stop a walk at their first square, the save is made, and whoever makes it goes on with the feet left (a bot thinks its turn through again). Once a turn; spiders, ettercaps and driders are never caught. Moved out of the webs, one is free. A person's caster keeps the spell though it holds nobody; a bot's lets it go once no foe that could be caught stands in it, so that it can concentrate on something else.
A bot spends no slot on spiders (found while watching four fights). Not done: webs burn, block sight a little and need something to hang from; a spider still pays double for the squares.
Test: `tests/table-mire.spec.mjs`.
<!-- SECTION:NOTES:END -->
