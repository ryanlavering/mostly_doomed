---
id: PD-420
title: Monster attacks use their reach, extra damage and saves
status: In Progress
assignee: []
created_date: '2026-12-22T12:25:00Z'
labels:
  - v5.1
dependencies: []
priority: medium
ordinal: 721000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Playtest 14, actions 021 and 022: a Giant Poisonous Snake could not bite at 10 ft, and nothing mentioned its venom. scripts/packs/add-attack-details.py reads reach, range, extra damage, the text after the damage and its save from the SRD PDF text into the pack (461 of 470 attacks). At the table a save becomes a card on the target with its damage, "knocked prone" works, and the text is in the event list.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Attacks use the reach and range of the stat block
- [x] #2 Extra damage of another type is rolled and applied
- [x] #3 A save that comes with a hit is a card on the target, and a failed save knocks prone where the text says so
- [ ] #4 Traits that add to an attack (Trampling Charge, Pounce, Pack Tactics) are used or told
- [ ] #5 Grapples and other conditions from a hit are set at the table
<!-- AC:END -->
