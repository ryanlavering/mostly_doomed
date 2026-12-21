---
id: PD-355
title: >-
  Design question: separate the D&D layer from Pretty Dice and use the dice as a
  rolling library (boundary first)
status: To Do
assignee: []
created_date: '2026-12-21T18:55:00Z'
labels:
  - v5.2
dependencies: []
ordinal: 681000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Owner (2026-12-21): "should we split dnd from pretty dice and use [PD] as a rolling mechanic/library within the larger game?" Recommendation: do not split repos now; first draw the boundary in code. The table and map code reach the dice app through about 15 calls on window.__pd (bag, save, rollAttack, rollSave, renderLog, character create/random, monsterInfo/Pool, heal, savedMaps). Step 1 (small, Sonnet): inventory that surface and add an import-boundary spec so src/table, src/map and the characters module may only use a named rolling/storage interface. Step 2: decide on a physical split after v5.1 ships and when there is a second consumer of the dice.
<!-- SECTION:DESCRIPTION:END -->
